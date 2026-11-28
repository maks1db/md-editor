import type { FileContent, FileType } from "../shared/types.js";

export interface TextTab {
  kind: "text";
  path: string;
  name: string;
  fileType: Exclude<FileType, "image">;
  content: string;
  savedContent: string;
  modifiedAt: number;
  saveState: "idle" | "saving" | "error";
  error?: string;
  conflict?: FileContent;
  missing: boolean;
  selection?: { line: number; nonce: number };
}

export interface ImageTab {
  kind: "image";
  path: string;
  name: string;
  fileType: "image";
}

export type EditorTab = TextTab | ImageTab;
export type LayoutMode = "editor" | "split" | "preview";
export type Theme = "light" | "dark";

export function isDirty(tab: EditorTab): boolean {
  return tab.kind === "text" && tab.content !== tab.savedContent;
}
