import { Check, FolderOpen, Moon, PanelLeft, PanelLeftClose, Search, Sun } from "lucide-react";
import type { Theme } from "../editor-types";
import { IconButton } from "./IconButton";

interface AppHeaderProps {
  rootName: string;
  rootPath: string;
  sidebarVisible: boolean;
  autoSave: boolean;
  theme: Theme;
  onToggleSidebar: () => void;
  onSearch: () => void;
  onToggleAutoSave: () => void;
  onToggleTheme: () => void;
}

export function AppHeader({
  rootName,
  rootPath,
  sidebarVisible,
  autoSave,
  theme,
  onToggleSidebar,
  onSearch,
  onToggleAutoSave,
  onToggleTheme,
}: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="brand-block">
        <IconButton
          label={sidebarVisible ? "Скрыть панель" : "Показать панель"}
          onClick={onToggleSidebar}
        >
          {sidebarVisible ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />}
        </IconButton>
        <div className="brand-mark">M↓</div>
        <div className="project-name" title={rootPath}>
          <FolderOpen size={15} />
          <span>{rootName}</span>
        </div>
      </div>
      <div className="header-actions">
        <button type="button" className="search-trigger" onClick={onSearch}>
          <Search size={16} />
          <span>Поиск</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button
          type="button"
          className={`autosave-toggle ${autoSave ? "is-active" : ""}`}
          role="switch"
          aria-checked={autoSave}
          onClick={onToggleAutoSave}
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
          onClick={onToggleTheme}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </IconButton>
      </div>
    </header>
  );
}
