import { AnimatePresence, motion } from "motion/react";
import { FileCode2, FileText, Image, X } from "lucide-react";
import type { EditorTab } from "../editor-types";
import { isDirty } from "../editor-types";

interface TabsProps {
  tabs: EditorTab[];
  activePath?: string;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}

export function Tabs({ tabs, activePath, onActivate, onClose }: TabsProps) {
  return (
    <div className="tabs" role="tablist" aria-label="Открытые файлы">
      <AnimatePresence initial={false}>
        {tabs.map((tab) => (
          <motion.div
            key={tab.path}
            className={`tab ${tab.path === activePath ? "is-active" : ""}`}
            role="tab"
            aria-selected={tab.path === activePath}
            tabIndex={0}
            onClick={() => onActivate(tab.path)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") onActivate(tab.path);
            }}
            onAuxClick={(event) => {
              if (event.button === 1) onClose(tab.path);
            }}
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: "auto" }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.16 }}
            layout
            title={tab.path}
          >
            {tab.fileType === "markdown" ? (
              <FileCode2 size={15} />
            ) : tab.fileType === "image" ? (
              <Image size={15} />
            ) : (
              <FileText size={15} />
            )}
            <span className="tab-name">{tab.name}</span>
            {tab.kind === "text" && isDirty(tab) && (
              <span className="dirty-dot" aria-label="Изменён" />
            )}
            <button
              type="button"
              className="tab-close"
              aria-label={`Закрыть ${tab.name}`}
              onClick={(event) => {
                event.stopPropagation();
                onClose(tab.path);
              }}
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
