export type FileType = "markdown" | "text" | "image";
export type NodeType = "file" | "directory";

export interface FileNode {
  name: string;
  path: string;
  type: NodeType;
  fileType?: FileType;
  children?: FileNode[];
}

export interface FileContent {
  path: string;
  name: string;
  fileType: Exclude<FileType, "image">;
  content: string;
  modifiedAt: number;
  size: number;
}

export interface EditorConfig {
  rootName: string;
  rootPath: string;
  token: string;
  version: string;
}

export interface SearchResult {
  path: string;
  line: number;
  column: number;
  preview: string;
}

export interface FileEvent {
  type: "add" | "change" | "unlink" | "addDir" | "unlinkDir";
  path: string;
}

export interface ApiErrorPayload {
  error: string;
  file?: FileContent;
}
