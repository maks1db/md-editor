import { isDirty, type EditorTab } from "../editor-types";

interface StatusBarProps {
  activeTab?: EditorTab;
  rootPath: string;
  version: string;
}

export function StatusBar({ activeTab, rootPath, version }: StatusBarProps) {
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
    <footer className="status-bar">
      <span
        className={
          activeTab?.kind === "text" && activeTab.saveState === "error" ? "status-error" : ""
        }
      >
        {status}
      </span>
      <span className="status-path">{activeTab?.path ?? rootPath}</span>
      {activeTab?.kind === "text" && (
        <span>
          {activeTab.content.split("\n").length} строк · {activeTab.content.length} символов
        </span>
      )}
      <span>v{version}</span>
    </footer>
  );
}
