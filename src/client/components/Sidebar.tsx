import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Image,
  Pencil,
  Trash2,
} from "lucide-react";
import type { FileNode } from "../../shared/types.js";
import { IconButton } from "./IconButton";

interface SidebarProps {
  nodes: FileNode[];
  activePath?: string;
  onOpen: (path: string) => void;
  onCreate: (parent: string, type: "file" | "directory") => void;
  onRename: (node: FileNode) => void;
  onDelete: (node: FileNode) => void;
  onRefresh: () => void;
}

interface TreeProps extends Omit<SidebarProps, "onRefresh"> {
  depth?: number;
}

function FileTree({
  nodes,
  activePath,
  onOpen,
  onCreate,
  onRename,
  onDelete,
  depth = 0,
}: TreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (path: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div className="tree-level">
      <AnimatePresence initial={false}>
        {nodes.map((node) => {
          const isCollapsed = collapsed.has(node.path);
          return (
            <motion.div
              key={node.path}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.14 }}
            >
              <div
                className={`tree-row ${activePath === node.path ? "is-active" : ""}`}
                style={{ paddingLeft: `${8 + depth * 14}px` }}
              >
                <button
                  type="button"
                  className="tree-main"
                  onClick={() =>
                    node.type === "directory" ? toggle(node.path) : onOpen(node.path)
                  }
                  title={node.path}
                >
                  {node.type === "directory" ? (
                    <>
                      {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                      {isCollapsed ? <Folder size={16} /> : <FolderOpen size={16} />}
                    </>
                  ) : (
                    <>
                      <span className="tree-spacer" />
                      {node.fileType === "markdown" ? (
                        <FileCode2 size={16} />
                      ) : node.fileType === "image" ? (
                        <Image size={16} />
                      ) : (
                        <FileText size={16} />
                      )}
                    </>
                  )}
                  <span className="tree-name">{node.name}</span>
                </button>
                <div className="tree-actions">
                  {node.type === "directory" && (
                    <>
                      <IconButton label="Новый файл" onClick={() => onCreate(node.path, "file")}>
                        <FilePlus2 size={13} />
                      </IconButton>
                      <IconButton
                        label="Новая папка"
                        onClick={() => onCreate(node.path, "directory")}
                      >
                        <FolderPlus size={13} />
                      </IconButton>
                    </>
                  )}
                  <IconButton label="Переименовать" onClick={() => onRename(node)}>
                    <Pencil size={13} />
                  </IconButton>
                  <IconButton label="Удалить в корзину" onClick={() => onDelete(node)}>
                    <Trash2 size={13} />
                  </IconButton>
                </div>
              </div>
              {node.type === "directory" && !isCollapsed && (
                <FileTree
                  nodes={node.children ?? []}
                  activePath={activePath}
                  onOpen={onOpen}
                  onCreate={onCreate}
                  onRename={onRename}
                  onDelete={onDelete}
                  depth={depth + 1}
                />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function Sidebar({ onRefresh, ...props }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span>Файлы</span>
        <div className="sidebar-tools">
          <IconButton label="Новый файл в корне" onClick={() => props.onCreate("", "file")}>
            <FilePlus2 size={16} />
          </IconButton>
          <IconButton label="Новая папка в корне" onClick={() => props.onCreate("", "directory")}>
            <FolderPlus size={16} />
          </IconButton>
        </div>
      </div>
      <div className="tree-scroll">
        {props.nodes.length ? (
          <FileTree {...props} />
        ) : (
          <div className="empty-tree">
            <p>Поддерживаемых файлов пока нет.</p>
            <button
              type="button"
              className="text-button"
              onClick={() => props.onCreate("", "file")}
            >
              Создать Markdown-файл
            </button>
          </div>
        )}
      </div>
      <button type="button" className="sidebar-refresh" onClick={onRefresh}>
        Обновить дерево
      </button>
    </aside>
  );
}
