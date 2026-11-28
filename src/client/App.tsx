import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Check, FolderOpen, Moon, PanelLeft, PanelLeftClose, Search, Sun } from "lucide-react";
import { ApiError, createApi, loadConfig } from "./api";
import { getFileType } from "../shared/file-types.js";
import type { EditorConfig, FileEvent, FileNode } from "../shared/types.js";
import type { EditorTab, LayoutMode, TextTab, Theme } from "./editor-types";
import { isDirty } from "./editor-types";
import { Sidebar } from "./components/Sidebar";
import { Tabs } from "./components/Tabs";
import { Workspace } from "./components/Workspace";
import { ConfirmDialog, InputDialog } from "./components/Modal";
import { SearchDialog } from "./components/SearchDialog";
import { Toasts, type ToastMessage } from "./components/Toasts";
import { IconButton } from "./components/IconButton";

type DialogState =
  | { kind: "create"; parent: string; nodeType: "file" | "directory" }
  | { kind: "rename"; node: FileNode }
  | { kind: "delete"; node: FileNode }
  | { kind: "close"; path: string }
  | { kind: "search" };

function storedBoolean(key: string, fallback: boolean): boolean {
  const value = localStorage.getItem(key);
  return value === null ? fallback : value === "true";
}

function EditorApplication({ config }: { config: EditorConfig }) {
  const api = useMemo(() => createApi(config.token), [config.token]);
  const [tree, setTree] = useState<FileNode[]>([]);
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activePath, setActivePath] = useState<string>();
  const [dialog, setDialog] = useState<DialogState>();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem("md-editor:theme") === "light" ? "light" : "dark",
  );
  const [autoSave, setAutoSave] = useState(() => storedBoolean("md-editor:auto-save", true));
  const [layout, setLayout] = useState<LayoutMode>(() => {
    const value = localStorage.getItem("md-editor:layout");
    return value === "editor" || value === "preview" ? value : "split";
  });
  const [ratio, setRatio] = useState(() => Number(localStorage.getItem("md-editor:ratio")) || 50);
  const tabsRef = useRef<EditorTab[]>([]);
  const loadingPaths = useRef(new Set<string>());
  const savingPaths = useRef(new Set<string>());
  const toastId = useRef(0);
  tabsRef.current = tabs;

  const activeTab = tabs.find((tab) => tab.path === activePath);
  const hasDirty = tabs.some(isDirty);

  const notify = useCallback((text: string, type: "info" | "error" = "info") => {
    const id = ++toastId.current;
    setToasts((current) => [...current, { id, text, type }]);
    window.setTimeout(
      () => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      },
      type === "error" ? 7000 : 3500,
    );
  }, []);

  const refreshTree = useCallback(async () => {
    try {
      setTree(await api.tree());
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : "Не удалось загрузить дерево", "error");
    }
  }, [api, notify]);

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
        const tab: TextTab = {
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
        setTabs((current) => [...current.filter((item) => item.path !== path), tab]);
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
      const key = `md-editor:session:${config.rootPath}`;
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
          const file = await api.read(path);
          restored.push({
            kind: "text",
            path: file.path,
            name: file.name,
            fileType: file.fileType,
            content: file.content,
            savedContent: file.content,
            modifiedAt: file.modifiedAt,
            saveState: "idle",
            missing: false,
          });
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
    void Promise.all([refreshTree(), restore()]);
    return () => {
      active = false;
    };
  }, [api, config.rootPath, refreshTree]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("md-editor:theme", theme);
  }, [theme]);
  useEffect(() => {
    localStorage.setItem("md-editor:auto-save", String(autoSave));
  }, [autoSave]);
  useEffect(() => {
    localStorage.setItem("md-editor:layout", layout);
  }, [layout]);
  useEffect(() => {
    localStorage.setItem("md-editor:ratio", String(ratio));
  }, [ratio]);
  useEffect(() => {
    localStorage.setItem(
      `md-editor:session:${config.rootPath}`,
      JSON.stringify({ tabs: tabs.map((tab) => tab.path), activePath }),
    );
  }, [activePath, config.rootPath, tabs]);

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

  const requestClose = useCallback(
    (path: string) => {
      const tab = tabsRef.current.find((item) => item.path === path);
      if (tab && isDirty(tab)) setDialog({ kind: "close", path });
      else closeNow(path);
    },
    [closeNow],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (activePath) void saveFile(activePath);
      }
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDialog({ kind: "search" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePath, saveFile]);

  useEffect(() => {
    const events = api.events();
    let refreshTimer: number | undefined;
    events.onmessage = (message) => {
      const event = JSON.parse(message.data as string) as FileEvent;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => void refreshTree(), 120);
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
    };
    return () => {
      window.clearTimeout(refreshTimer);
      events.close();
    };
  }, [api, closeNow, refreshTree]);

  const updateContent = (content: string) => {
    if (!activePath) return;
    setTabs((current) =>
      current.map((tab) =>
        tab.path === activePath && tab.kind === "text"
          ? { ...tab, content, saveState: "idle", error: undefined }
          : tab,
      ),
    );
  };

  const resolveConflict = (choice: "disk" | "local") => {
    setTabs((current) =>
      current.map((tab) => {
        if (tab.path !== activePath || tab.kind !== "text" || !tab.conflict) return tab;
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
  };

  const createNode = async (name: string) => {
    if (dialog?.kind !== "create") return;
    const path = dialog.parent ? `${dialog.parent}/${name}` : name;
    const node = await api.create(path, dialog.nodeType);
    setDialog(undefined);
    await refreshTree();
    if (node.type === "file") await openFile(node.path);
    notify(node.type === "file" ? "Файл создан" : "Папка создана");
  };

  const renameNode = async (newName: string) => {
    if (dialog?.kind !== "rename") return;
    const oldPath = dialog.node.path;
    const renamed = await api.rename(oldPath, newName);
    const replacePath = (path: string) => {
      if (path === oldPath) return renamed.path;
      if (dialog.node.type === "directory" && path.startsWith(`${oldPath}/`)) {
        return `${renamed.path}${path.slice(oldPath.length)}`;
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
        return {
          ...tab,
          path,
          name,
          fileType: fileType === "markdown" ? "markdown" : "text",
        };
      }),
    );
    setActivePath((current) => (current ? replacePath(current) : current));
    setDialog(undefined);
    await refreshTree();
    notify("Имя изменено");
  };

  const deleteNode = async () => {
    if (dialog?.kind !== "delete") return;
    const path = dialog.node.path;
    await api.remove(path);
    for (const tab of [...tabsRef.current]) {
      if (tab.path === path || tab.path.startsWith(`${path}/`)) closeNow(tab.path);
    }
    setDialog(undefined);
    await refreshTree();
    notify("Перемещено в системную корзину");
  };

  const status = !activeTab
    ? "Готов к работе"
    : activeTab.kind === "image"
      ? "Изображение"
      : activeTab.conflict
        ? "Конфликт версий"
        : activeTab.saveState === "saving"
          ? "Сохраняем…"
          : activeTab.saveState === "error"
            ? (activeTab.error ?? "Ошибка сохранения")
            : isDirty(activeTab)
              ? "Есть несохранённые изменения"
              : "Сохранено";

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <header className="app-header">
          <div className="brand-block">
            <IconButton
              label={sidebarVisible ? "Скрыть панель" : "Показать панель"}
              onClick={() => setSidebarVisible((value) => !value)}
            >
              {sidebarVisible ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />}
            </IconButton>
            <div className="brand-mark">M↓</div>
            <div className="project-name" title={config.rootPath}>
              <FolderOpen size={15} />
              <span>{config.rootName}</span>
            </div>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="search-trigger"
              onClick={() => setDialog({ kind: "search" })}
            >
              <Search size={16} />
              <span>Поиск</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              type="button"
              className={`autosave-toggle ${autoSave ? "is-active" : ""}`}
              role="switch"
              aria-checked={autoSave}
              onClick={() => setAutoSave((value) => !value)}
              title="Автосохранение через 800 мс после изменений"
            >
              <span className="toggle-track">
                <span />
              </span>
              <span>Автосохранение</span>
              {autoSave && <Check size={14} />}
            </button>
            <IconButton
              label={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
              onClick={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </IconButton>
          </div>
        </header>
        <div className={`app-body ${sidebarVisible ? "" : "sidebar-hidden"}`}>
          <Sidebar
            nodes={tree}
            activePath={activePath}
            onOpen={openFile}
            onCreate={(parent, nodeType) => setDialog({ kind: "create", parent, nodeType })}
            onRename={(node) => setDialog({ kind: "rename", node })}
            onDelete={(node) => setDialog({ kind: "delete", node })}
            onRefresh={() => void refreshTree()}
          />
          <section className="editor-area">
            <Tabs
              tabs={tabs}
              activePath={activePath}
              onActivate={setActivePath}
              onClose={requestClose}
            />
            <Workspace
              tab={activeTab}
              api={api}
              dark={theme === "dark"}
              layout={layout}
              ratio={ratio}
              onLayoutChange={setLayout}
              onRatioChange={setRatio}
              onContentChange={updateContent}
              onOpenFile={openFile}
              onCreateFile={() => setDialog({ kind: "create", parent: "", nodeType: "file" })}
              onResolveConflict={resolveConflict}
            />
          </section>
        </div>
        <footer className="status-bar">
          <span
            className={
              activeTab?.kind === "text" && activeTab.saveState === "error" ? "status-error" : ""
            }
          >
            {status}
          </span>
          <span className="status-path">{activeTab?.path ?? config.rootPath}</span>
          {activeTab?.kind === "text" && (
            <span>
              {activeTab.content.split("\n").length} строк · {activeTab.content.length} символов
            </span>
          )}
          <span>v{config.version}</span>
        </footer>
        <AnimatePresence>
          {dialog?.kind === "create" && (
            <InputDialog
              title={dialog.nodeType === "file" ? "Новый файл" : "Новая папка"}
              label={
                dialog.parent ? `Родительская папка: ${dialog.parent}` : "В корне открытой папки"
              }
              initialValue={dialog.nodeType === "file" ? "untitled.md" : "Новая папка"}
              submitLabel="Создать"
              onSubmit={createNode}
              onClose={() => setDialog(undefined)}
            />
          )}
          {dialog?.kind === "rename" && (
            <InputDialog
              title="Переименование"
              label={dialog.node.path}
              initialValue={dialog.node.name}
              submitLabel="Переименовать"
              onSubmit={renameNode}
              onClose={() => setDialog(undefined)}
            />
          )}
          {dialog?.kind === "delete" && (
            <ConfirmDialog
              title="Удаление в корзину"
              message={`Переместить ${dialog.node.type === "directory" ? "папку" : "файл"} «${dialog.node.name}» в системную корзину? Открытые вкладки из удаляемого пути будут закрыты.`}
              confirmLabel="В корзину"
              onConfirm={deleteNode}
              onClose={() => setDialog(undefined)}
            />
          )}
          {dialog?.kind === "close" && (
            <ConfirmDialog
              title="Несохранённые изменения"
              message="Закрыть вкладку и отменить несохранённые изменения? Содержимое файла на диске не изменится."
              confirmLabel="Закрыть без сохранения"
              busyLabel="Закрываем…"
              onConfirm={async () => {
                closeNow(dialog.path);
                setDialog(undefined);
              }}
              onClose={() => setDialog(undefined)}
            />
          )}
          {dialog?.kind === "search" && (
            <SearchDialog api={api} onOpen={openFile} onClose={() => setDialog(undefined)} />
          )}
        </AnimatePresence>
        <Toasts
          messages={toasts}
          onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))}
        />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  const [config, setConfig] = useState<EditorConfig>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadConfig()
      .then((value) => {
        if (active) setConfig(value);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Ошибка подключения");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <div className="boot-screen">
        <h1>Не удалось запустить редактор</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!config) {
    return (
      <div className="boot-screen">
        <motion.div
          className="boot-logo"
          animate={{ opacity: [0.45, 1, 0.45] }}
          transition={{ repeat: Infinity, duration: 1.6 }}
        >
          M↓
        </motion.div>
        <p>Открываем локальный редактор…</p>
      </div>
    );
  }
  return <EditorApplication config={config} />;
}
