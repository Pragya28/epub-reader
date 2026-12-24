import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { ROUTES } from "@/utils/routes";

const UNLOCKED = "width=device-width, initial-scale=1.0";
const LOCKED = `${UNLOCKED}, maximum-scale=1.0, user-scalable=no`;

/**
 * Pinch-zoom is disabled on the library screens only, where it fights the
 * app's own gestures (the FAB's arc). Text there still follows the device's
 * text size setting. See the exception in ACCESSIBILITY.md.
 *
 * Toggled via the viewport meta tag's content, not CSS `touch-action` —
 * touch-action doesn't reliably suppress the browser's own page-level
 * pinch-zoom (notably on iOS Safari), while user-scalable does.
 */
export function useViewportZoomLock() {
  const { pathname } = useLocation();
  // Every library route (shelves, author, series, collection) is under this.
  const isLibrary = pathname.startsWith(ROUTES.LIBRARY);

  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    if (meta) meta.setAttribute("content", isLibrary ? LOCKED : UNLOCKED);
  }, [isLibrary]);
}
