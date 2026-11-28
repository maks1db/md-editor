import type { ReactNode, RefObject } from "react";
import {
  Bold,
  Code,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Image,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Table,
} from "lucide-react";
import type { EditorView } from "@codemirror/view";
import { runMarkdownAction, type MarkdownAction } from "../markdown-actions";
import { IconButton } from "./IconButton";

interface MarkdownToolbarProps {
  editorRef: RefObject<EditorView | null>;
  disabled: boolean;
}

export function MarkdownToolbar({ editorRef, disabled }: MarkdownToolbarProps) {
  const button = (action: MarkdownAction, label: string, icon: ReactNode) => (
    <IconButton
      className="markdown-tool"
      label={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        const view = editorRef.current;
        if (view) runMarkdownAction(view, action);
      }}
    >
      {icon}
    </IconButton>
  );

  return (
    <div className="markdown-tools" role="toolbar" aria-label="Форматирование Markdown">
      <div className="markdown-tool-group">
        {button("bold", "Жирный: **текст** (Ctrl/Cmd+B)", <Bold size={16} />)}
        {button("italic", "Курсив: *текст* (Ctrl/Cmd+I)", <Italic size={16} />)}
        {button("strikethrough", "Зачёркнутый: ~~текст~~", <Strikethrough size={16} />)}
        {button("inlineCode", "Строчный код: `код`", <Code size={16} />)}
      </div>
      <div className="markdown-tool-group">
        {button("heading1", "Заголовок 1: # Заголовок", <Heading1 size={16} />)}
        {button("heading2", "Заголовок 2: ## Заголовок", <Heading2 size={16} />)}
        {button("heading3", "Заголовок 3: ### Заголовок", <Heading3 size={16} />)}
      </div>
      <div className="markdown-tool-group">
        {button("bulletList", "Маркированный список: - пункт", <List size={16} />)}
        {button("orderedList", "Нумерованный список: 1. пункт", <ListOrdered size={16} />)}
        {button("taskList", "Список задач: - [ ] задача", <ListChecks size={16} />)}
        {button("quote", "Цитата: > текст", <Quote size={16} />)}
      </div>
      <div className="markdown-tool-group">
        {button("codeBlock", "Блок кода: ```", <FileCode2 size={16} />)}
        {button("link", "Ссылка: [текст](адрес)", <Link size={16} />)}
        {button("image", "Изображение: ![описание](путь)", <Image size={16} />)}
        {button("table", "Вставить таблицу", <Table size={16} />)}
        {button("horizontalRule", "Горизонтальная линия: ---", <Minus size={16} />)}
      </div>
    </div>
  );
}
