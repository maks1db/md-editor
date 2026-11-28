import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type ApiClient } from "../api";
import { getFileType } from "../../shared/file-types.js";
import type { FileContent, FileEvent } from "../../shared/types.js";
import { isDirty, type EditorTab, type TextTab } from "../editor-types";
import type { Notify } from "./useToasts";

interface EditorTabsOptions {
  api: ApiClient;
  rootPath: string;
  autoSave: boolean;
  notify: Notify;
}

function textTab(file: FileContent, line?: number): TextTab {
  return {
    kind: "text",
    path: file.path,
    name: file.name,
    fileType: file.fileType,
    content: file.content,
    savedContent: file.content,
    modifiedAt: file.modifiedAt,
    saveState: "idle",
    missing: false,
    ...(line ? { selection: { line, nonce: Date.now() } } : {}),
  };
}

export function useEditorTabs({ api, rootPath, autoSave, notify }: EditorTabsOptions) {
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activePath, setActivePath] = useState<string>();
  const tabsRef = useRef<EditorTab[]>([]);
  const loadingPaths = useRef(new Set<string>());
  const savingPaths = useRef(new Set<string>());
  tabsRef.current = tabs;

  const activeTab = tabs.find((tab) => tab.path === activePath);
  const hasDirty = tabs.some(isDirty);

  const openFile = useCallback(
    async (path: string, line?: number) => {
      const existing = tabsRef.current.find((tab) => tab.path === path);
      if (existing) {
        if (line && existing.kind === "text") {
          setTabs((current) =>
            current.map((tab) =>
              tab.path === path && tab.kind === "text"
                ? { ...tab, selection: { line, nonce: Date.now() } }
                : tab,
            ),
          );
        }
        setActivePath(path);
        return;
      }
      if (loadingPaths.current.has(path)) return;
      const fileType = getFileType(path);
      if (!fileType) {
        notify("Этот тип файла не поддерживается", "error");
        return;
      }
      if (fileType === "image") {
        const name = path.split("/").pop() ?? path;
        setTabs((current) => [...current, { kind: "image", path, name, fileType }]);
        setActivePath(path);
        return;
      }
      loadingPaths.current.add(path);
      try {
        const file = await api.read(path);
        setTabs((current) => [
          ...current.filter((item) => item.path !== path),
          textTab(file, line),
        ]);
        setActivePath(path);
      } catch (reason) {
        notify(reason instanceof Error ? reason.message : "Не удалось открыть файл", "error");
      } finally {
        loadingPaths.current.delete(path);
      }
    },
    [api, notify],
  );

  useEffect(() => {
    let active = true;
    const restore = async () => {
      const key = `md-editor:session:${rootPath}`;
      let saved: { tabs?: string[]; activePath?: string } = {};
      try {
        saved = JSON.parse(localStorage.getItem(key) ?? "{}") as typeof saved;
      } catch {
        localStorage.removeItem(key);
      }
      const restored: EditorTab[] = [];
      for (const path of (saved.tabs ?? []).slice(0, 30)) {
        try {
          const fileType = getFileType(path);
          if (!fileType) continue;
          if (fileType === "image") {
            restored.push({ kind: "image", path, name: path.split("/").pop() ?? path, fileType });
            continue;
          }
          restored.push(textTab(await api.read(path)));
        } catch {
          continue;
        }
      }
      if (!active) return;
      setTabs(restored);
      if (saved.activePath && restored.some((tab) => tab.path === saved.activePath)) {
        setActivePath(saved.activePath);
      }
    };
    void restore();
    return () => {
      active = false;
    };
  }, [api, rootPath]);

  useEffect(() => {
    localStorage.setItem(
      `md-editor:session:${rootPath}`,
      JSON.stringify({ tabs: tabs.map((tab) => tab.path), activePath }),
    );
  }, [activePath, rootPath, tabs]);

  const saveFile = useCallback(
    async (path: string) => {
      const snapshot = tabsRef.current.find((tab) => tab.path === path);
      if (!snapshot || snapshot.kind !== "text" || !isDirty(snapshot)) return;
      if (snapshot.conflict || savingPaths.current.has(path)) return;
      savingPaths.current.add(path);
      setTabs((current) =>
        current.map((tab) =>
          tab.path === path && tab.kind === "text"
            ? { ...tab, saveState: "saving", error: undefined }
            : tab,
        ),
      );
      try {
        const file = await api.save(path, snapshot.content, snapshot.modifiedAt);
        setTabs((current) =>
          current.map((tab) =>
            tab.path === path && tab.kind === "text"
              ? {
                  ...tab,
                  savedContent: file.content,
                  modifiedAt: file.modifiedAt,
                  saveState: "idle",
                  missing: false,
                  conflict: undefined,
                }
              : tab,
          ),
        );
      } catch (reason) {
        setTabs((current) =>
          current.map((tab) => {
            if (tab.path !== path || tab.kind !== "text") return tab;
            if (reason instanceof ApiError && reason.status === 409 && reason.file) {
              return { ...tab, conflict: reason.file, saveState: "idle" };
            }
            return {
              ...tab,
              saveState: "error",
              error: reason instanceof Error ? reason.message : "Ошибка сохранения",
            };
          }),
        );
      } finally {
        savingPaths.current.delete(path);
      }
    },
    [api],
  );

  useEffect(() => {
    if (!autoSave) return;
    const pending = tabs.filter(
      (tab): tab is TextTab =>
        tab.kind === "text" && isDirty(tab) && !tab.conflict && tab.saveState !== "saving",
    );
    if (!pending.length) return;
    const timer = window.setTimeout(() => {
      for (const tab of pending) void saveFile(tab.path);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [autoSave, saveFile, tabs]);

  useEffect(() => {
    void api.setDirty(hasDirty).catch(() => undefined);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (hasDirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [api, hasDirty]);

  const closeNow = useCallback((path: string) => {
    const index = tabsRef.current.findIndex((tab) => tab.path === path);
    const remaining = tabsRef.current.filter((tab) => tab.path !== path);
    setTabs(remaining);
    setActivePath((current) => {
      if (current !== path) return current;
      return remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.path;
    });
  }, []);

  const closeTabsWithin = useCallback(
    (path: string) => {
      for (const tab of [...tabsRef.current]) {
        if (tab.path === path || tab.path.startsWith(`${path}/`)) closeNow(tab.path);
      }
    },
    [closeNow],
  );

  const renameTabs = useCallback((oldPath: string, newPath: string, directory: boolean) => {
    const replacePath = (path: string) => {
      if (path === oldPath) return newPath;
      if (directory && path.startsWith(`${oldPath}/`)) {
        return `${newPath}${path.slice(oldPath.length)}`;
      }
      return path;
    };
    setTabs((current) =>
      current.map((tab) => {
        const path = replacePath(tab.path);
        if (path === tab.path) return tab;
        const fileType = getFileType(path);
        const name = path.split("/").pop() ?? path;
        if (tab.kind === "image") return { ...tab, path, name, fileType: "image" };
        return { ...tab, path, name, fileType: fileType === "markdown" ? "markdown" : "text" };
      }),
    );
    setActivePath((current) => (current ? replacePath(current) : current));
  }, []);

  const updateContent = useCallback((path: string | undefined, content: string) => {
    if (!path) return;
    setTabs((current) =>
      current.map((tab) =>
        tab.path === path && tab.kind === "text"
          ? { ...tab, content, saveState: "idle", error: undefined }
          : tab,
      ),
    );
  }, []);

  const resolveConflict = useCallback((path: string | undefined, choice: "disk" | "local") => {
    setTabs((current) =>
      current.map((tab) => {
        if (tab.path !== path || tab.kind !== "text" || !tab.conflict) return tab;
        if (choice === "disk") {
          return {
            ...tab,
            content: tab.conflict.content,
            savedContent: tab.conflict.content,
            modifiedAt: tab.conflict.modifiedAt,
            conflict: undefined,
            saveState: "idle",
          };
        }
        return { ...tab, modifiedAt: tab.conflict.modifiedAt, conflict: undefined };
      }),
    );
  }, []);

  const handleFileEvent = useCallback(
    (event: FileEvent) => {
      const current = tabsRef.current.find((tab) => tab.path === event.path);
      if (!current) return;
      if (event.type === "unlink") {
        if (current.kind === "text") {
          setTabs((items) =>
            items.map((tab) =>
              tab.path === event.path && tab.kind === "text" ? { ...tab, missing: true } : tab,
            ),
          );
        } else closeNow(event.path);
      }
      if (event.type === "change" || event.type === "add") {
        if (current.kind !== "text") return;
        void api
          .read(event.path)
          .then((disk) => {
            const latest = tabsRef.current.find((tab) => tab.path === event.path);
            if (!latest || latest.kind !== "text") return;
            setTabs((items) =>
              items.map((tab) => {
                if (tab.path !== event.path || tab.kind !== "text") return tab;
                if (disk.content === tab.savedContent) {
                  return { ...tab, modifiedAt: disk.modifiedAt, missing: false };
                }
                if (!isDirty(tab)) {
                  return {
                    ...tab,
                    content: disk.content,
                    savedContent: disk.content,
                    modifiedAt: disk.modifiedAt,
                    saveState: "idle",
                    missing: false,
                  };
                }
                return { ...tab, conflict: disk, missing: false };
              }),
            );
          })
          .catch(() => undefined);
      }
    },
    [api, closeNow],
  );

  return {
    tabs,
    tabsRef,
    activePath,
    activeTab,
    hasDirty,
    setActivePath,
    openFile,
    saveFile,
    closeNow,
    closeTabsWithin,
    renameTabs,
    updateContent,
    resolveConflict,
    handleFileEvent,
  };
}
