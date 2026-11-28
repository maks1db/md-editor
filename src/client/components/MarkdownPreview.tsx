import type { RefObject } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import type { ApiClient } from "../api";

interface MarkdownPreviewProps {
  content: string;
  filePath: string;
  api: ApiClient;
  previewRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onOpenFile: (path: string) => void;
}

function resolveLocalPath(source: string, filePath: string): string | null {
  if (!source || source.startsWith("#") || /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(source)) return null;
  const directory = filePath.split("/").slice(0, -1).join("/");
  const base = `http://local/${directory ? `${directory}/` : ""}`;
  try {
    return decodeURIComponent(new URL(source, base).pathname.slice(1));
  } catch {
    return null;
  }
}

export function MarkdownPreview({
  content,
  filePath,
  api,
  previewRef,
  onScroll,
  onOpenFile,
}: MarkdownPreviewProps) {
  return (
    <div className="preview-pane" ref={previewRef} onScroll={onScroll}>
      <article className="markdown-body">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[[rehypeHighlight, { detect: false }]]}
          components={{
            img: ({ src, alt }) => {
              if (typeof src !== "string") return null;
              const localPath = resolveLocalPath(src, filePath);
              const url = localPath === null ? src : api.asset(localPath);
              return <img src={url} alt={alt ?? ""} loading="lazy" />;
            },
            a: ({ href, children, ...props }) => {
              const localPath = href ? resolveLocalPath(href, filePath) : null;
              const isMarkdown = localPath && /\.(md|markdown)(#.*)?$/i.test(href ?? "");
              return (
                <a
                  href={href}
                  {...props}
                  target={localPath === null ? "_blank" : undefined}
                  rel={localPath === null ? "noreferrer" : undefined}
                  onClick={(event) => {
                    if (isMarkdown && localPath) {
                      event.preventDefault();
                      onOpenFile(localPath);
                    }
                  }}
                >
                  {children}
                </a>
              );
            },
          }}
        >
          {content}
        </ReactMarkdown>
      </article>
    </div>
  );
}
