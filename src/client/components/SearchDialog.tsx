import { useEffect, useState } from "react";
import { FileCode2, FileText, LoaderCircle, Search } from "lucide-react";
import type { ApiClient } from "../api";
import type { SearchResult } from "../../shared/types.js";
import { Modal } from "./Modal";

interface SearchDialogProps {
  api: ApiClient;
  onOpen: (path: string, line: number) => void;
  onClose: () => void;
}

export function SearchDialog({ api, onOpen, onClose }: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (query.trim().length < 2) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const matches = await api.search(query.trim());
        if (!active) return;
        setResults(matches);
        setError("");
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Ошибка поиска");
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, query]);

  return (
    <Modal title="Поиск по содержимому" onClose={onClose} wide>
      <label className="search-field">
        <Search size={18} />
        <input
          value={query}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            setError("");
            if (value.trim().length >= 2) setLoading(true);
            else {
              setResults([]);
              setLoading(false);
            }
          }}
          placeholder="Не менее двух символов…"
          autoFocus
        />
        {loading && <LoaderCircle className="spin" size={17} />}
      </label>
      <div className="search-results">
        {error && <p className="form-error">{error}</p>}
        {!loading && query.trim().length >= 2 && results.length === 0 && !error && (
          <p className="search-empty">Совпадений не найдено</p>
        )}
        {results.map((result, index) => (
          <button
            type="button"
            className="search-result"
            key={`${result.path}:${result.line}:${result.column}:${index}`}
            onClick={() => {
              onOpen(result.path, result.line);
              onClose();
            }}
          >
            {result.path.endsWith(".md") || result.path.endsWith(".markdown") ? (
              <FileCode2 size={17} />
            ) : (
              <FileText size={17} />
            )}
            <span className="search-result-content">
              <span className="search-result-path">
                {result.path}:{result.line}
              </span>
              <span className="search-result-preview">{result.preview}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
