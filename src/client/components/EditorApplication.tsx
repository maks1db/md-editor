import { useCallback, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "motion/react";
import { createApi } from "../api";
import type { EditorConfig, FileNode } from "../../shared/types.js";
import { isDirty } from "../editor-types";
import { useCloseWarning } from "../hooks/useCloseWarning";
import { useEditorPreferences } from "../hooks/useEditorPreferences";
import { useEditorTabs } from "../hooks/useEditorTabs";
import { useFileEvents } from "../hooks/useFileEvents";
import { useToasts } from "../hooks/useToasts";
import { AppHeader } from "./AppHeader";
import { EditorDialogs, type DialogState } from "./EditorDialogs";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";
import { Tabs } from "./Tabs";
import { Toasts } from "./Toasts";
import { Workspace } from "./Workspace";

export function EditorApplication({ config }: { config: EditorConfig }) {
  const api = useMemo(() => createApi(config.token), [config.token]);
  const [tree, setTree] = useState<FileNode[]>([]);
  const [dialog, setDialog] = useState<DialogState>();
  const { toasts, notify, dismiss } = useToasts();
  const {
    sidebarVisible,
    setSidebarVisible,
    theme,
    setTheme,
    autoSave,
    setAutoSave,
    layout,
    setLayout,
    ratio,
    setRatio,
  } = useEditorPreferences();
  const {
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
  } = useEditorTabs({ api, rootPath: config.rootPath, autoSave, notify });
  useCloseWarning({ hasDirty, notify });

  const refreshTree = useCallback(async () => {
    try {
      setTree(await api.tree());
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : "Не удалось загрузить дерево", "error");
    }
  }, [api, notify]);
  const refreshFiles = useCallback(() => {
    void refreshTree();
  }, [refreshTree]);

  useEffect(() => {
    let active = true;
    api
      .tree()
      .then((nodes) => {
        if (active) setTree(nodes);
      })
      .catch((reason: unknown) => {
        if (active) {
          notify(reason instanceof Error ? reason.message : "Не удалось загрузить дерево", "error");
        }
      });
    return () => {
      active = false;
    };
  }, [api, notify]);
  useFileEvents({ api, onRefresh: refreshFiles, onFileEvent: handleFileEvent });

  const requestClose = useCallback(
    (path: string) => {
      const tab = tabsRef.current.find((item) => item.path === path);
      if (tab && isDirty(tab)) setDialog({ kind: "close", path });
      else closeNow(path);
    },
    [closeNow, tabsRef],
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
    const directory = dialog.node.type === "directory";
    const renamed = await api.rename(oldPath, newName);
    renameTabs(oldPath, renamed.path, directory);
    setDialog(undefined);
    await refreshTree();
    notify("Имя изменено");
  };

  const deleteNode = async () => {
    if (dialog?.kind !== "delete") return;
    const path = dialog.node.path;
    await api.remove(path);
    closeTabsWithin(path);
    setDialog(undefined);
    await refreshTree();
    notify("Перемещено в системную корзину");
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <AppHeader
          rootName={config.rootName}
          rootPath={config.rootPath}
          sidebarVisible={sidebarVisible}
          autoSave={autoSave}
          theme={theme}
          onToggleSidebar={() => setSidebarVisible((value) => !value)}
          onSearch={() => setDialog({ kind: "search" })}
          onToggleAutoSave={() => setAutoSave((value) => !value)}
          onToggleTheme={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
        />
        <div className={`app-body ${sidebarVisible ? "" : "sidebar-hidden"}`}>
          <Sidebar
            nodes={tree}
            activePath={activePath}
            onOpen={openFile}
            onCreate={(parent, nodeType) => setDialog({ kind: "create", parent, nodeType })}
            onRename={(node) => setDialog({ kind: "rename", node })}
            onDelete={(node) => setDialog({ kind: "delete", node })}
            onRefresh={refreshFiles}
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
              onContentChange={(content) => updateContent(activePath, content)}
              onOpenFile={openFile}
              onCreateFile={() => setDialog({ kind: "create", parent: "", nodeType: "file" })}
              onResolveConflict={(choice) => resolveConflict(activePath, choice)}
            />
          </section>
        </div>
        <StatusBar activeTab={activeTab} rootPath={config.rootPath} version={config.version} />
        <EditorDialogs
          dialog={dialog}
          api={api}
          onClose={() => setDialog(undefined)}
          onCreate={createNode}
          onRename={renameNode}
          onDelete={deleteNode}
          onCloseTab={closeNow}
          onOpenFile={openFile}
        />
        <Toasts messages={toasts} onDismiss={dismiss} />
      </div>
    </MotionConfig>
  );
}
