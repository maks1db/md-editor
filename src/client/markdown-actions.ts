import { EditorView } from "@codemirror/view";

export type MarkdownAction =
  | "bold"
  | "italic"
  | "strikethrough"
  | "inlineCode"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "quote"
  | "codeBlock"
  | "link"
  | "image"
  | "table"
  | "horizontalRule";

const inlineActions = {
  bold: { marker: "**", placeholder: "жирный текст" },
  italic: { marker: "*", placeholder: "курсив" },
  strikethrough: { marker: "~~", placeholder: "зачёркнутый текст" },
  inlineCode: { marker: "`", placeholder: "код" },
} as const;

function focus(view: EditorView): boolean {
  view.focus();
  return true;
}

function toggleInline(view: EditorView, action: keyof typeof inlineActions): boolean {
  const range = view.state.selection.main;
  const { marker, placeholder } = inlineActions[action];
  const selected = view.state.sliceDoc(range.from, range.to);
  const markerLength = marker.length;

  if (
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    selected.length >= markerLength * 2
  ) {
    const content = selected.slice(markerLength, -markerLength);
    view.dispatch({
      changes: { from: range.from, to: range.to, insert: content },
      selection: { anchor: range.from, head: range.from + content.length },
    });
    return focus(view);
  }

  const before = view.state.sliceDoc(Math.max(0, range.from - markerLength), range.from);
  const after = view.state.sliceDoc(range.to, range.to + markerLength);
  if (before === marker && after === marker) {
    view.dispatch({
      changes: { from: range.from - markerLength, to: range.to + markerLength, insert: selected },
      selection: { anchor: range.from - markerLength, head: range.to - markerLength },
    });
    return focus(view);
  }

  const content = selected || placeholder;
  const insert = `${marker}${content}${marker}`;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: {
      anchor: range.from + markerLength,
      head: range.from + markerLength + content.length,
    },
  });
  return focus(view);
}

function transformLines(view: EditorView, action: MarkdownAction): boolean {
  const range = view.state.selection.main;
  const firstLine = view.state.doc.lineAt(range.from);
  const lastLine = view.state.doc.lineAt(range.to);
  const lines = [];
  for (let number = firstLine.number; number <= lastLine.number; number += 1) {
    lines.push(view.state.doc.line(number));
  }

  const headingPrefix =
    action === "heading1"
      ? "# "
      : action === "heading2"
        ? "## "
        : action === "heading3"
          ? "### "
          : "";
  const isHeading = Boolean(headingPrefix);
  const target = (text: string): boolean => {
    if (isHeading) return text.startsWith(headingPrefix);
    if (action === "bulletList") return /^[-*+]\s+(?!\[[ xX]\])/.test(text);
    if (action === "orderedList") return /^\d+\.\s+/.test(text);
    if (action === "taskList") return /^[-*+]\s+\[[ xX]\]\s+/.test(text);
    return /^>\s?/.test(text);
  };
  const removeTarget = allTarget(
    lines.map((line) => line.text),
    target,
  );
  const newLines = lines.map((line, index) => {
    const text = line.text;
    if (removeTarget) {
      if (isHeading) return text.slice(headingPrefix.length);
      if (action === "quote") return text.replace(/^>\s?/, "");
      return text.replace(/^(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, "");
    }
    if (isHeading) return `${headingPrefix}${text.replace(/^#{1,6}\s+/, "")}`;
    if (action === "quote") return `> ${text.replace(/^>\s?/, "")}`;
    const content = text.replace(/^(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, "");
    if (action === "bulletList") return `- ${content}`;
    if (action === "orderedList") return `${index + 1}. ${content}`;
    return `- [ ] ${content}`;
  });
  const insert = newLines.join("\n");
  view.dispatch({
    changes: { from: firstLine.from, to: lastLine.to, insert },
    selection: { anchor: firstLine.from, head: firstLine.from + insert.length },
  });
  return focus(view);
}

function allTarget(lines: string[], target: (text: string) => boolean): boolean {
  return (
    lines.some((line) => line.trim().length > 0) &&
    lines.every((line) => !line.trim() || target(line))
  );
}

function transformCodeBlock(view: EditorView): boolean {
  const range = view.state.selection.main;
  const selected = view.state.sliceDoc(range.from, range.to);
  const content = selected || "код";
  const insert = `\`\`\`\n${content}\n\`\`\``;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: { anchor: range.from + 4, head: range.from + 4 + content.length },
  });
  return focus(view);
}

function transformLink(view: EditorView): boolean {
  const range = view.state.selection.main;
  const selected = view.state.sliceDoc(range.from, range.to);
  const content = selected || "текст ссылки";
  const url = "https://example.com";
  const insert = `[${content}](${url})`;
  const urlStart = range.from + content.length + 3;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: { anchor: urlStart, head: urlStart + url.length },
  });
  return focus(view);
}

function insertSnippet(view: EditorView, action: "image" | "table" | "horizontalRule"): boolean {
  const position = view.state.selection.main.to;
  let insert = "\n\n---\n\n";
  let anchor = position + insert.length;
  let head = anchor;
  if (action === "image") {
    const path = "images/image.png";
    insert = `![описание](${path})`;
    anchor = position + 12;
    head = anchor + path.length;
  } else if (action === "table") {
    insert = "\n\n| Заголовок 1 | Заголовок 2 |\n| --- | --- |\n| Ячейка 1 | Ячейка 2 |\n";
    anchor = position + 4;
    head = anchor + "Заголовок 1".length;
  }
  view.dispatch({
    changes: { from: position, to: position, insert },
    selection: { anchor, head },
    effects: EditorView.scrollIntoView(position + insert.length, { y: "center" }),
  });
  return focus(view);
}

export function runMarkdownAction(view: EditorView, action: MarkdownAction): boolean {
  if (action in inlineActions) return toggleInline(view, action as keyof typeof inlineActions);
  if (
    ["heading1", "heading2", "heading3", "bulletList", "orderedList", "taskList", "quote"].includes(
      action,
    )
  ) {
    return transformLines(view, action);
  }
  if (action === "codeBlock") return transformCodeBlock(view);
  if (action === "link") return transformLink(view);
  if (action === "image" || action === "table" || action === "horizontalRule") {
    return insertSnippet(view, action);
  }
  return false;
}
