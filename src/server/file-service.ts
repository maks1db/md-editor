import { isUtf8 } from "node:buffer";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import trash from "trash";
import { getFileType, getImageMimeType } from "../shared/file-types.js";
import type { FileContent, FileNode, SearchResult } from "../shared/types.js";

const maxFileSize = 10 * 1024 * 1024;
const maxSearchFileSize = 2 * 1024 * 1024;
const ignoredDirectories = new Set([".git", "node_modules"]);

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly file?: FileContent,
  ) {
    super(message);
  }
}

function relativePath(value: string): string {
  if (
    !value ||
    value.includes("\0") ||
    path.posix.isAbsolute(value) ||
    path.win32.isAbsolute(value)
  ) {
    throw new HttpError(400, "Некорректный относительный путь");
  }
  const normalized = path.posix.normalize(value.replaceAll("\\", "/"));
  if (normalized === ".." || normalized.startsWith("../")) {
    throw new HttpError(400, "Выход за пределы открытой папки запрещён");
  }
  return normalized.replace(/^\.\//, "");
}

export class FileService {
  private constructor(public readonly root: string) {}

  static async create(root: string): Promise<FileService> {
    return new FileService(await fs.realpath(root));
  }

  private absolute(value: string): string {
    const relative = relativePath(value);
    const absolute = path.resolve(this.root, ...relative.split("/"));
    if (absolute !== this.root && !absolute.startsWith(`${this.root}${path.sep}`)) {
      throw new HttpError(400, "Выход за пределы открытой папки запрещён");
    }
    return absolute;
  }

  private async existing(value: string): Promise<string> {
    const absolute = this.absolute(value);
    const real = await fs.realpath(absolute);
    if (real !== this.root && !real.startsWith(`${this.root}${path.sep}`)) {
      throw new HttpError(400, "Символическая ссылка ведёт за пределы открытой папки");
    }
    return absolute;
  }

  private async creationTarget(value: string): Promise<string> {
    const absolute = this.absolute(value);
    const parent = await fs.realpath(path.dirname(absolute));
    if (parent !== this.root && !parent.startsWith(`${this.root}${path.sep}`)) {
      throw new HttpError(400, "Родительская папка находится за пределами проекта");
    }
    return absolute;
  }

  async tree(): Promise<FileNode[]> {
    const walk = async (relative: string): Promise<FileNode[]> => {
      const entries = await fs.readdir(this.absolute(relative || "."), { withFileTypes: true });
      const nodes: FileNode[] = [];
      for (const entry of entries) {
        if (entry.isSymbolicLink() || ignoredDirectories.has(entry.name)) continue;
        const itemPath = relative ? `${relative}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          nodes.push({
            name: entry.name,
            path: itemPath,
            type: "directory",
            children: await walk(itemPath),
          });
          continue;
        }
        if (!entry.isFile()) continue;
        const fileType = getFileType(entry.name);
        if (fileType) nodes.push({ name: entry.name, path: itemPath, type: "file", fileType });
      }
      return nodes.sort((left, right) => {
        if (left.type !== right.type) return left.type === "directory" ? -1 : 1;
        return left.name.localeCompare(right.name, "ru", { numeric: true });
      });
    };
    return walk("");
  }

  async read(value: string): Promise<FileContent> {
    const absolute = await this.existing(value);
    const relative = relativePath(value);
    const stat = await fs.stat(absolute);
    if (!stat.isFile()) throw new HttpError(400, "Путь не является файлом");
    const fileType = getFileType(absolute);
    if (fileType === "image") throw new HttpError(400, "Изображение нельзя открыть как текст");
    if (!fileType) throw new HttpError(415, "Этот тип файла не поддерживается");
    if (stat.size > maxFileSize) throw new HttpError(413, "Файл больше 10 МБ");
    const buffer = await fs.readFile(absolute);
    if (!isUtf8(buffer) || buffer.includes(0)) {
      throw new HttpError(415, "Поддерживаются только текстовые файлы в кодировке UTF-8");
    }
    return {
      path: relative,
      name: path.basename(absolute),
      fileType,
      content: buffer.toString("utf8"),
      modifiedAt: stat.mtimeMs,
      size: stat.size,
    };
  }

  async write(value: string, content: string, expectedModifiedAt?: number): Promise<FileContent> {
    const relative = relativePath(value);
    if (Buffer.byteLength(content, "utf8") > maxFileSize) {
      throw new HttpError(413, "Файл больше 10 МБ");
    }
    let absolute: string;
    let mode: number | undefined;
    try {
      absolute = await this.existing(relative);
      const stat = await fs.stat(absolute);
      mode = stat.mode;
      if (expectedModifiedAt !== undefined && stat.mtimeMs !== expectedModifiedAt) {
        throw new HttpError(409, "Файл изменился на диске", await this.read(relative));
      }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      absolute = await this.creationTarget(relative);
    }
    const temporary = `${absolute}.md-editor-${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, content, { encoding: "utf8", flag: "wx" });
      if (mode !== undefined) await fs.chmod(temporary, mode);
      await fs.rename(temporary, absolute);
    } finally {
      await fs.rm(temporary, { force: true });
    }
    return this.read(relative);
  }

  async create(value: string, type: "file" | "directory"): Promise<FileNode> {
    const relative = relativePath(value);
    if (relative === ".") throw new HttpError(400, "Некорректное имя");
    const fileType = type === "file" ? getFileType(relative) : "text";
    if (type === "file" && (!fileType || fileType === "image")) {
      throw new HttpError(415, "Выберите текстовое расширение файла");
    }
    const absolute = await this.creationTarget(relative);
    if (type === "directory") await fs.mkdir(absolute);
    else await fs.writeFile(absolute, "", { flag: "wx" });
    return {
      name: path.basename(absolute),
      path: relative,
      type,
      ...(type === "directory" ? { children: [] } : { fileType: fileType ?? "text" }),
    };
  }

  async rename(value: string, newName: string): Promise<FileNode> {
    const relative = relativePath(value);
    if (!newName || newName === "." || newName === ".." || /[/\\\0]/.test(newName)) {
      throw new HttpError(400, "Некорректное имя");
    }
    const source = await this.existing(relative);
    if (source === this.root) throw new HttpError(400, "Нельзя переименовать корневую папку");
    const target = await this.creationTarget(
      path.posix.join(path.posix.dirname(relative), newName),
    );
    await fs.rename(source, target);
    const stat = await fs.stat(target);
    return {
      name: newName,
      path: path.posix.join(path.posix.dirname(relative), newName),
      type: stat.isDirectory() ? "directory" : "file",
      ...(stat.isDirectory() ? { children: [] } : { fileType: getFileType(newName) ?? undefined }),
    };
  }

  async remove(value: string): Promise<void> {
    const relative = relativePath(value);
    const absolute = await this.existing(relative);
    if (absolute === this.root) throw new HttpError(400, "Нельзя удалить корневую папку");
    await trash(absolute);
  }

  async image(value: string): Promise<{ absolute: string; mimeType: string }> {
    const absolute = await this.existing(value);
    if (getFileType(absolute) !== "image") throw new HttpError(415, "Это не изображение");
    return { absolute, mimeType: getImageMimeType(absolute) };
  }

  async search(query: string): Promise<SearchResult[]> {
    const needle = query.toLocaleLowerCase("ru");
    if (!needle) return [];
    const files: string[] = [];
    const collect = (nodes: FileNode[]) => {
      for (const node of nodes) {
        if (node.type === "directory") collect(node.children ?? []);
        else if (node.fileType !== "image") files.push(node.path);
      }
    };
    collect(await this.tree());
    const results: SearchResult[] = [];
    for (const file of files) {
      try {
        const stat = await fs.stat(await this.existing(file));
        if (stat.size > maxSearchFileSize) continue;
        const document = await this.read(file);
        const lines = document.content.split("\n");
        for (let index = 0; index < lines.length; index += 1) {
          const column = lines[index].toLocaleLowerCase("ru").indexOf(needle);
          if (column < 0) continue;
          const start = Math.max(0, column - 60);
          const end = Math.min(lines[index].length, column + query.length + 120);
          results.push({
            path: file,
            line: index + 1,
            column: column + 1,
            preview: `${start > 0 ? "…" : ""}${lines[index].slice(start, end)}${end < lines[index].length ? "…" : ""}`,
          });
          if (results.length >= 200) return results;
        }
      } catch {
        continue;
      }
    }
    return results;
  }
}
