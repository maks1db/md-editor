import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastMessage } from "../components/Toasts";

export type Notify = (text: string, type?: "info" | "error") => void;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) window.clearTimeout(timer);
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback<Notify>(
    (text, type = "info") => {
      const id = ++nextId.current;
      setToasts((current) => [...current, { id, text, type }]);
      const timer = window.setTimeout(
        () => {
          dismiss(id);
          timers.current.delete(timer);
        },
        type === "error" ? 7000 : 3500,
      );
      timers.current.add(timer);
    },
    [dismiss],
  );

  return { toasts, notify, dismiss };
}
