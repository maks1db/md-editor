import { AnimatePresence } from "motion/react";
import type { ApiClient } from "../api";
import type { FileNode } from "../../shared/types.js";
import { ConfirmDialog, InputDialog } from "./Modal";
import { SearchDialog } from "./SearchDialog";

export type DialogState =
  | { kind: "create"; parent: string; nodeType: "file" | "directory" }
  | { kind: "rename"; node: FileNode }
  | { kind: "delete"; node: FileNode }
  | { kind: "close"; path: string }
  | { kind: "search" };

interface EditorDialogsProps {
  dialog?: DialogState;
  api: ApiClient;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
  onRename: (name: string) => Promise<void>;
  onDelete: () => Promise<void>;
  onCloseTab: (path: string) => void;
  onOpenFile: (path: string, line?: number) => void;
}

export function EditorDialogs({
  dialog,
  api,
  onClose,
  onCreate,
  onRename,
  onDelete,
  onCloseTab,
  onOpenFile,
}: EditorDialogsProps) {
  return (
    <AnimatePresence>
      {dialog?.kind === "create" && (
        <InputDialog
          title={dialog.nodeType === "file" ? "Новый файл" : "Новая папка"}
          label={dialog.parent ? `Родительская папка: ${dialog.parent}` : "В корне открытой папки"}
          initialValue={dialog.nodeType === "file" ? "untitled.md" : "Новая папка"}
          submitLabel="Создать"
          onSubmit={onCreate}
          onClose={onClose}
        />
      )}
      {dialog?.kind === "rename" && (
        <InputDialog
          title="Переименование"
          label={dialog.node.path}
          initialValue={dialog.node.name}
          submitLabel="Переименовать"
          onSubmit={onRename}
          onClose={onClose}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title="Удаление в корзину"
          message={`Переместить ${dialog.node.type === "directory" ? "папку" : "файл"} «${dialog.node.name}» в системную корзину? Открытые вкладки из удаляемого пути будут закрыты.`}
          confirmLabel="В корзину"
          onConfirm={onDelete}
          onClose={onClose}
        />
      )}
      {dialog?.kind === "close" && (
        <ConfirmDialog
          title="Несохранённые изменения"
          message="Закрыть вкладку и отменить несохранённые изменения? Содержимое файла на диске не изменится."
          confirmLabel="Закрыть без сохранения"
          busyLabel="Закрываем…"
          onConfirm={async () => {
            onCloseTab(dialog.path);
            onClose();
          }}
          onClose={onClose}
        />
      )}
      {dialog?.kind === "search" && (
        <SearchDialog api={api} onOpen={onOpenFile} onClose={onClose} />
      )}
    </AnimatePresence>
  );
}
