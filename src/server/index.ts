import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import chokidar, { type FSWatcher } from "chokidar";
import express, { type NextFunction, type Request, type Response } from "express";
import { FileService, HttpError } from "./file-service.js";
import type { ApiErrorPayload, FileEvent } from "../shared/types.js";

interface ServerOptions {
  root: string;
  version: string;
  clientPath: string;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function createEditorServer({ root, version, clientPath }: ServerOptions) {
  const files = await FileService.create(root);
  const token = randomBytes(32).toString("hex");
  const app = express();
  const clients = new Set<Response>();
  let dirty = false;

  app.disable("x-powered-by");
  app.use(express.json({ limit: "15mb" }));
  app.use("/api", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });
  app.get("/api/config", (_request, response) => {
    response.json({
      rootName: path.basename(files.root) || path.parse(files.root).root,
      rootPath: files.root,
      token,
      version,
    });
  });
  app.use("/api", (request, response, next) => {
    const provided = request.header("x-md-editor-token") ?? request.query.token;
    if (provided !== token) {
      response.status(401).json({ error: "Недействительный токен сессии" });
      return;
    }
    next();
  });

  app.get("/api/files", async (_request, response) => {
    response.json(await files.tree());
  });
  app.get("/api/file", async (request, response) => {
    response.json(await files.read(stringValue(request.query.path)));
  });
  app.put("/api/file", async (request, response) => {
    const modifiedAt = request.body?.expectedModifiedAt;
    response.json(
      await files.write(
        stringValue(request.body?.path),
        stringValue(request.body?.content),
        typeof modifiedAt === "number" ? modifiedAt : undefined,
      ),
    );
  });
  app.post("/api/files", async (request, response) => {
    response
      .status(201)
      .json(
        await files.create(
          stringValue(request.body?.path),
          request.body?.type === "directory" ? "directory" : "file",
        ),
      );
  });
  app.patch("/api/files/rename", async (request, response) => {
    response.json(
      await files.rename(stringValue(request.body?.path), stringValue(request.body?.newName)),
    );
  });
  app.delete("/api/files", async (request, response) => {
    await files.remove(stringValue(request.body?.path));
    response.status(204).end();
  });
  app.get("/api/search", async (request, response) => {
    response.json(await files.search(stringValue(request.query.q)));
  });
  app.get("/api/asset", async (request, response) => {
    const asset = await files.image(stringValue(request.query.path));
    response.type(asset.mimeType);
    response.setHeader(
      "Content-Security-Policy",
      "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    );
    response.sendFile(asset.absolute, { dotfiles: "allow" });
  });
  app.post("/api/session", (request, response) => {
    dirty = Boolean(request.body?.dirty);
    response.status(204).end();
  });
  app.get("/api/events", (request, response) => {
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      Connection: "keep-alive",
      "Cache-Control": "no-cache",
    });
    response.write(": connected\n\n");
    clients.add(response);
    request.on("close", () => clients.delete(response));
  });

  const watcher: FSWatcher = chokidar.watch(files.root, {
    ignoreInitial: true,
    ignored: (watchedPath) => {
      if (watchedPath === files.root) return false;
      const relative = path.relative(files.root, watchedPath);
      return relative.split(path.sep).some((part) => part === ".git" || part === "node_modules");
    },
    awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 30 },
  });
  const send = (event: FileEvent) => {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of clients) client.write(payload);
  };
  for (const type of ["add", "change", "unlink", "addDir", "unlinkDir"] as const) {
    watcher.on(type, (absolute) => {
      const relative = path.relative(files.root, absolute).split(path.sep).join("/");
      if (relative) send({ type, path: relative });
    });
  }
  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(": heartbeat\n\n");
  }, 25_000);
  heartbeat.unref();

  app.get("/favicon.ico", (_request, response) => response.status(204).end());
  if (existsSync(path.join(clientPath, "index.html"))) {
    app.use(express.static(clientPath));
    app.use((request, response, next) => {
      if (request.method !== "GET" || request.path.startsWith("/api/")) {
        next();
        return;
      }
      response.sendFile(path.join(clientPath, "index.html"), { dotfiles: "allow" });
    });
  }

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "Метод API не найден" });
  });
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    void _next;
    const status = error instanceof HttpError ? error.status : 500;
    const code = (error as NodeJS.ErrnoException)?.code;
    const messages: Record<string, string> = {
      ENOENT: "Файл или папка не найдены",
      EEXIST: "Файл или папка с таким именем уже существуют",
      ENOTEMPTY: "Папка не пуста",
      EACCES: "Недостаточно прав для выполнения операции",
    };
    const payload: ApiErrorPayload = {
      error:
        error instanceof HttpError
          ? error.message
          : ((code ? messages[code] : undefined) ?? "Не удалось выполнить операцию"),
    };
    if (error instanceof HttpError && error.file) payload.file = error.file;
    if (!(error instanceof HttpError)) console.error(error);
    response.status(status).json(payload);
  });

  return {
    app,
    isDirty: () => dirty,
    close: async () => {
      clearInterval(heartbeat);
      await watcher.close();
      for (const client of clients) client.end();
      clients.clear();
    },
  };
}
