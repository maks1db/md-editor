#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import open from "open";
import { createEditorServer } from "./server/index.js";

interface Arguments {
  directory: string;
  port: number;
  shouldOpen: boolean;
  explicitPort: boolean;
}

const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

function clickableLink(url: string): string {
  if (!process.stdout.isTTY || process.env.TERM === "dumb") return url;
  const escape = String.fromCharCode(27);
  return `${escape}]8;;${url}${escape}\\${url}${escape}]8;;${escape}\\`;
}

function help(): void {
  console.log(`MD Editor ${packageJson.version}

Использование:
  md-editor [папка] [параметры]

Параметры:
  --port <номер>  Предпочтительный порт, по умолчанию 3000
  --no-open       Не открывать браузер автоматически
  -h, --help      Показать справку
  -v, --version   Показать версию`);
}

function parseArguments(values: string[]): Arguments | null {
  let directory = ".";
  let port = 3000;
  let shouldOpen = true;
  let explicitPort = false;
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--help" || value === "-h") {
      help();
      return null;
    }
    if (value === "--version" || value === "-v") {
      console.log(packageJson.version);
      return null;
    }
    if (value === "--no-open") {
      shouldOpen = false;
      continue;
    }
    if (value === "--port") {
      port = Number(values[++index]);
      explicitPort = true;
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw new Error("Порт должен быть целым числом от 0 до 65535");
      }
      continue;
    }
    if (value.startsWith("-")) throw new Error(`Неизвестный параметр: ${value}`);
    if (directory !== ".") throw new Error("Можно указать только одну папку");
    directory = value;
  }
  return { directory, port, shouldOpen, explicitPort };
}

async function listen(server: http.Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    server.once("error", onError);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", onError);
      resolve();
    });
  });
}

async function start() {
  const args = parseArguments(process.argv.slice(2));
  if (!args) return;
  const root = path.resolve(args.directory);
  const stat = await fs.stat(root);
  if (!stat.isDirectory()) throw new Error("Указанный путь не является папкой");
  const editor = await createEditorServer({
    root,
    version: packageJson.version,
    clientPath: fileURLToPath(new URL("./client", import.meta.url)),
  });
  const server = http.createServer(editor.app);
  let port = args.port;
  for (;;) {
    try {
      await listen(server, port);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE" || args.explicitPort) throw error;
      port += 1;
    }
  }
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Не удалось определить порт");
  const url = `http://127.0.0.1:${address.port}`;
  console.log(`\nMD Editor ${packageJson.version}`);
  console.log(`Папка: ${root}`);
  console.log(`Открыть редактор: ${clickableLink(url)}`);
  console.log("Для остановки нажмите Ctrl+C\n");
  if (args.shouldOpen) {
    try {
      await open(url);
    } catch {
      console.log("Не удалось открыть браузер автоматически. Откройте адрес вручную.");
    }
  }

  let warned = false;
  let warningTimer: NodeJS.Timeout | undefined;
  const shutdown = async (checkDirty: boolean) => {
    if (checkDirty && editor.isDirty() && !warned) {
      warned = true;
      console.log("Есть несохранённые изменения. Нажмите Ctrl+C ещё раз в течение 5 секунд.");
      warningTimer = setTimeout(() => {
        warned = false;
      }, 5000);
      warningTimer.unref();
      return;
    }
    if (warningTimer) clearTimeout(warningTimer);
    console.log("\nОстанавливаем MD Editor…");
    await editor.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  };
  process.on("SIGINT", () => void shutdown(true));
  process.on("SIGTERM", () => void shutdown(false));
}

start().catch((error: unknown) => {
  console.error(`Ошибка запуска: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
