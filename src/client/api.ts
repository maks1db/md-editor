import type {
  ApiErrorPayload,
  EditorConfig,
  FileContent,
  FileNode,
  SearchResult,
} from "../shared/types.js";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly file?: FileContent,
  ) {
    super(message);
  }
}

export async function loadConfig(): Promise<EditorConfig> {
  const response = await fetch("/api/config");
  if (!response.ok) throw new Error("Не удалось подключиться к локальному серверу");
  return response.json() as Promise<EditorConfig>;
}

export function createApi(token: string) {
  const request = async <T>(method: string, url: string, body?: unknown): Promise<T> => {
    const response = await fetch(url, {
      method,
      headers: {
        "x-md-editor-token": token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
      throw new ApiError(
        payload?.error ?? "Не удалось выполнить запрос",
        response.status,
        payload?.file,
      );
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  };

  return {
    tree: () => request<FileNode[]>("GET", "/api/files"),
    read: (path: string) =>
      request<FileContent>("GET", `/api/file?path=${encodeURIComponent(path)}`),
    save: (path: string, content: string, expectedModifiedAt: number) =>
      request<FileContent>("PUT", "/api/file", { path, content, expectedModifiedAt }),
    create: (path: string, type: "file" | "directory") =>
      request<FileNode>("POST", "/api/files", { path, type }),
    rename: (path: string, newName: string) =>
      request<FileNode>("PATCH", "/api/files/rename", { path, newName }),
    remove: (path: string) => request<void>("DELETE", "/api/files", { path }),
    search: (query: string) =>
      request<SearchResult[]>("GET", `/api/search?q=${encodeURIComponent(query)}`),
    setDirty: (dirty: boolean) => request<void>("POST", "/api/session", { dirty }),
    asset: (path: string) => `/api/asset?path=${encodeURIComponent(path)}&token=${token}`,
    events: () => new EventSource(`/api/events?token=${token}`),
  };
}

export type ApiClient = ReturnType<typeof createApi>;
