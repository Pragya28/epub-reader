import { useEffect, useRef, type FC } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { notify } from "@/components/toast/toast";
import { syncStore } from "@/features/sync/store/sync-store";
import { ROUTES } from "@/utils/routes";

// Where an invite link lands. Moves the code out of the address and opens the
// setup form in Settings; setting up still takes a press there. Imported
// eagerly by the router, so the code is gone before the analytics script,
// which can report the page's address, has loaded.
export const InviteScreen: FC = () => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const inviteCode = new URLSearchParams(hash.slice(1)).get("invite");
    if (syncStore.getState().status !== "unregistered") {
      // The link is usually the first page loaded, and a toast sent before the
      // Toaster has mounted is lost.
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() =>
        notify.info("Sync is already set up on this device."),
      );
    }
    navigate(ROUTES.SETTINGS, { replace: true, state: { inviteCode } });
  }, [hash, navigate]);

  return null;
};
