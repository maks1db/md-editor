import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { loadConfig } from "./api";
import type { EditorConfig } from "../shared/types.js";
import { EditorApplication } from "./components/EditorApplication";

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
