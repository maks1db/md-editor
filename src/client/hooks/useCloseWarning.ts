import { useEffect } from "react";
import type { Notify } from "./useToasts";

interface CloseWarningOptions {
  hasDirty: boolean;
  notify: Notify;
}

export function useCloseWarning({ hasDirty, notify }: CloseWarningOptions) {
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
      notify(
        hasDirty
          ? "Есть несохранённые изменения. Подтвердите закрытие или перезагрузку в диалоге браузера."
          : "Подтвердите закрытие или перезагрузку редактора в диалоге браузера.",
      );
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [hasDirty, notify]);
}
