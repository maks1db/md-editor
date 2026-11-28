import { useCallback, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Columns2, Eye, FilePlus2, PencilLine } from "lucide-react";
import type { EditorView } from "@codemirror/view";
import type { ApiClient } from "../api";
import type { EditorTab, LayoutMode } from "../editor-types";
import { Editor } from "./Editor";
import { MarkdownPreview } from "./MarkdownPreview";
import { IconButton } from "./IconButton";
import { MarkdownToolbar } from "./MarkdownToolbar";

interface WorkspaceProps {
  tab?: EditorTab;
  api: ApiClient;
  dark: boolean;
  layout: LayoutMode;
  ratio: number;
  onLayoutChange: (layout: LayoutMode) => void;
  onRatioChange: (ratio: number) => void;
  onContentChange: (content: string) => void;
  onOpenFile: (path: string) => void;
  onCreateFile: () => void;
  onResolveConflict: (choice: "disk" | "local") => void;
}

export function Workspace({
  tab,
  api,
  dark,
  layout,
  ratio,
  onLayoutChange,
  onRatioChange,
  onContentChange,
  onOpenFile,
  onCreateFile,
  onResolveConflict,
}: WorkspaceProps) {
  const editorRef = useRef<EditorView | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const scrollSource = useRef<"editor" | "preview" | null>(null);

  const syncScroll = useCallback((source: "editor" | "preview") => {
    if (scrollSource.current && scrollSource.current !== source) return;
    scrollSource.current = source;
    const editor = editorRef.current?.scrollDOM;
    const preview = previewRef.current;
    if (editor && preview) {
      const from = source === "editor" ? editor : preview;
      const to = source === "editor" ? preview : editor;
      const maxFrom = from.scrollHeight - from.clientHeight;
      const maxTo = to.scrollHeight - to.clientHeight;
      if (maxFrom > 0 && maxTo > 0) to.scrollTop = (from.scrollTop / maxFrom) * maxTo;
    }
    requestAnimationFrame(() => {
      scrollSource.current = null;
    });
  }, []);
  const textTab = tab?.kind === "text" ? tab : undefined;
  const isMarkdown = textTab?.fileType === "markdown";
  const mode = isMarkdown ? layout : "editor";
  const handleEditorScroll = useCallback(() => {
    if (mode === "split") syncScroll("editor");
  }, [mode, syncScroll]);

  if (!tab) {
    return (
      <main className="welcome">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="welcome-mark">M↓</div>
          <h1>Markdown без лишнего</h1>
          <p>Выберите файл слева или создайте новый документ.</p>
          <button type="button" className="button button-primary" onClick={onCreateFile}>
            <FilePlus2 size={17} /> Новый документ
          </button>
          <div className="welcome-shortcuts">
            <span>
              <kbd>Ctrl</kbd> + <kbd>S</kbd> — сохранить
            </span>
            <span>
              <kbd>Ctrl</kbd> + <kbd>K</kbd> — поиск
            </span>
          </div>
        </motion.div>
      </main>
    );
  }

  return (
    <main className="workspace">
      {isMarkdown && (
        <div className="markdown-toolbar">
          <MarkdownToolbar editorRef={editorRef} disabled={mode === "preview"} />
          <div className="workspace-toolbar">
            <div className="segmented-control" aria-label="Режим просмотра">
              <IconButton
                label="Только редактор"
                active={layout === "editor"}
                onClick={() => onLayoutChange("editor")}
              >
                <PencilLine size={16} />
              </IconButton>
              <IconButton
                label="Разделённый режим"
                active={layout === "split"}
                onClick={() => onLayoutChange("split")}
              >
                <Columns2 size={16} />
              </IconButton>
              <IconButton
                label="Только предпросмотр"
                active={layout === "preview"}
                onClick={() => onLayoutChange("preview")}
              >
                <Eye size={16} />
              </IconButton>
            </div>
          </div>
        </div>
      )}
      {textTab?.conflict && (
        <div className="document-banner banner-warning">
          <span>Файл изменился на диске. Выберите версию, которую нужно оставить.</span>
          <button type="button" onClick={() => onResolveConflict("disk")}>
            Загрузить с диска
          </button>
          <button type="button" onClick={() => onResolveConflict("local")}>
            Оставить мою версию
          </button>
        </div>
      )}
      {textTab?.missing && (
        <div className="document-banner banner-warning">
          Файл удалён на диске. Сохранение создаст его заново с текущим содержимым.
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          className={`workspace-document mode-${mode}`}
          key={tab.path}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          style={
            mode === "split" ? { gridTemplateColumns: `${ratio}% 6px ${100 - ratio}%` } : undefined
          }
        >
          {tab.kind === "image" ? (
            <div className="image-viewer">
              <img src={api.asset(tab.path)} alt={tab.name} />
              <span>{tab.path}</span>
            </div>
          ) : (
            <>
              {mode !== "preview" && (
                <Editor
                  tab={tab}
                  dark={dark}
                  editorRef={editorRef}
                  onChange={onContentChange}
                  onScroll={handleEditorScroll}
                />
              )}
              {mode === "split" && (
                <div
                  className="split-divider"
                  role="separator"
                  aria-label="Разделитель редактора и предпросмотра"
                  onPointerDown={(event) => {
                    event.preventDefault();
                    const container = event.currentTarget.parentElement;
                    if (!container) return;
                    const bounds = container.getBoundingClientRect();
                    const move = (pointer: PointerEvent) => {
                      const next = ((pointer.clientX - bounds.left) / bounds.width) * 100;
                      onRatioChange(Math.min(75, Math.max(25, next)));
                    };
                    const up = () => {
                      window.removeEventListener("pointermove", move);
                      window.removeEventListener("pointerup", up);
                    };
                    window.addEventListener("pointermove", move);
                    window.addEventListener("pointerup", up);
                  }}
                />
              )}
              {mode !== "editor" && isMarkdown && (
                <MarkdownPreview
                  content={tab.content}
                  filePath={tab.path}
                  api={api}
                  previewRef={previewRef}
                  onScroll={() => {
                    if (mode === "split") syncScroll("preview");
                  }}
                  onOpenFile={onOpenFile}
                />
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </main>
  );
}
