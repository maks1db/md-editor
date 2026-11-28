import { useEffect } from "react";
import type { ApiClient } from "../api";
import type { FileEvent } from "../../shared/types.js";

interface FileEventsOptions {
  api: ApiClient;
  onRefresh: () => void;
  onFileEvent: (event: FileEvent) => void;
}

export function useFileEvents({ api, onRefresh, onFileEvent }: FileEventsOptions) {
  useEffect(() => {
    const events = api.events();
    let refreshTimer: number | undefined;
    events.onmessage = (message) => {
      const event = JSON.parse(message.data as string) as FileEvent;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(onRefresh, 120);
      onFileEvent(event);
    };
    return () => {
      window.clearTimeout(refreshTimer);
      events.close();
    };
  }, [api, onFileEvent, onRefresh]);
}
