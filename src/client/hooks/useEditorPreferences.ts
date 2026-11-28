import { useEffect, useState } from "react";
import type { LayoutMode, Theme } from "../editor-types";

function storedBoolean(key: string, fallback: boolean): boolean {
  const value = localStorage.getItem(key);
  return value === null ? fallback : value === "true";
}

export function useEditorPreferences() {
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

  return {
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
  };
}
