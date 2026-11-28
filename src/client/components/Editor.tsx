import { useEffect, useMemo, type RefObject } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { EditorView, keymap } from "@codemirror/view";
import { oneDark } from "@codemirror/theme-one-dark";
import type { TextTab } from "../editor-types";
import { runMarkdownAction } from "../markdown-actions";

interface EditorProps {
  tab: TextTab;
  dark: boolean;
  editorRef: RefObject<EditorView | null>;
  onChange: (content: string) => void;
  onScroll: (view: EditorView) => void;
}

export function Editor({ tab, dark, editorRef, onChange, onScroll }: EditorProps) {
  const extensions = useMemo(
    () => [
      ...(tab.fileType === "markdown"
        ? [
            markdown({ codeLanguages: languages }),
            keymap.of([
              { key: "Mod-b", run: (view) => runMarkdownAction(view, "bold") },
              { key: "Mod-i", run: (view) => runMarkdownAction(view, "italic") },
              { key: "Mod-Shift-x", run: (view) => runMarkdownAction(view, "strikethrough") },
            ]),
          ]
        : []),
      EditorView.lineWrapping,
      EditorView.domEventHandlers({
        scroll: (_event, view) => onScroll(view),
      }),
    ],
    [onScroll, tab.fileType],
  );

  useEffect(() => {
    const view = editorRef.current;
    const selection = tab.selection;
    if (!view || !selection) return;
    const lineNumber = Math.min(Math.max(selection.line, 1), view.state.doc.lines);
    const line = view.state.doc.line(lineNumber);
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: "center" }),
    });
    view.focus();
  }, [editorRef, tab.selection]);

  return (
    <div className="editor-pane">
      <CodeMirror
        value={tab.content}
        onChange={onChange}
        onCreateEditor={(view) => {
          editorRef.current = view;
        }}
        extensions={extensions}
        theme={dark ? oneDark : "light"}
        height="100%"
        basicSetup={{
          lineNumbers: true,
          foldGutter: true,
          highlightActiveLine: true,
          highlightSelectionMatches: true,
        }}
      />
    </div>
  );
}
