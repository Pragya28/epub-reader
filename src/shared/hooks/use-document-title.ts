import { useEffect } from "react";

const APP_NAME = "Librune";

// Names the screen in the browser tab, history and for screen readers. Pass
// nothing while the name is still loading.
export function useDocumentTitle(title?: string | null): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}
