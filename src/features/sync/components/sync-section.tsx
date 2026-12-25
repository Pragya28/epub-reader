import { useEffect, useRef, useState, type FC, type ReactNode } from "react";
import {
  ArrowsClockwiseIcon,
  CopyIcon,
  SpinnerIcon,
} from "@phosphor-icons/react";

import { notify } from "@/components/toast/toast";
import { Button } from "@/components/ui/button";
import { BackupConflictDialog } from "@/features/library/components/backup-conflict-dialog";
import { readCredentials } from "@/services/sync/sync-credentials";
import { syncFailureOf } from "@/services/sync/sync-outcome";

import { createInvite, type Invite } from "../actions/create-invite";
import { setUpNewUser } from "../actions/join-sync";
import { answerConflicts, resync, syncNow } from "../actions/run-sync";
import { useSyncBlocked } from "../hooks/use-sync-blocked";
import { syncStore } from "../store/sync-store";
import { failureMessage } from "../utils/failure-message";
import { EncryptionKeyDialog } from "./encryption-key-dialog";
import { InviteDialog } from "./invite-dialog";
import { InviteForm, JoinForm } from "./sync-forms";

const Row: FC<{ title: string; detail: string; children: ReactNode }> = ({
  title,
  detail,
  children,
}) => (
  <div className="flex items-center justify-between gap-4 px-4 py-3">
    <div className="flex min-w-0 flex-col">
      <span className="text-ui font-semibold text-foreground">{title}</span>
      <span className="text-ui-sm wrap-anywhere text-muted-foreground">
        {detail}
      </span>
    </div>
    {children}
  </div>
);

function syncedDetail(
  lastSyncedAt: string | null,
  deviceCount: number | null,
): string {
  if (!lastSyncedAt) return "Not synced yet";
  const time = new Date(lastSyncedAt).toLocaleString();
  if (deviceCount === null) return `Last synced at ${time}`;
  const devices = deviceCount === 1 ? "1 device" : `${deviceCount} devices`;
  return `Last synced at ${time} across ${devices}`;
}

function reportFailure(error: unknown) {
  const message = failureMessage(error);
  if (message) notify.error(message);
}

async function copyUserId(userId: string) {
  try {
    await navigator.clipboard.writeText(userId);
    notify.success("User ID copied");
  } catch {
    notify.error("Couldn't copy the user ID.");
  }
}

// `inviteCode` comes from an invite link, and opens the setup form filled in.
export const SyncSection: FC<{ inviteCode?: string }> = ({ inviteCode }) => {
  const { status, userId, lastSyncedAt, deviceCount, inProgress, conflicts } =
    syncStore();
  const blocked = useSyncBlocked();
  const [form, setForm] = useState<"invite" | "join" | null>(
    inviteCode ? "invite" : null,
  );
  const [shownKey, setShownKey] = useState<{
    keyCode: string;
    mustSave: boolean;
  } | null>(null);
  const [invite, setInvite] = useState<Invite | null>(null);

  // Moving between these replaces the control that had focus. Without this the
  // keyboard position falls back to the top of the page.
  const sectionRef = useRef<HTMLDivElement>(null);
  const view = `${form} ${status} ${shownKey !== null}`;
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        sectionRef.current?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);
  const section = {
    ref: sectionRef,
    role: "group",
    "aria-label": "Sync",
    tabIndex: -1,
  };

  const handleFailure = (error: unknown) => {
    reportFailure(error);
    if (syncFailureOf(error) === "rejoin") setForm("join");
  };

  const runSync = async (start: () => Promise<boolean>) => {
    try {
      if (await start()) notify.success("Library synced");
    } catch (error) {
      handleFailure(error);
    }
  };

  const inviteSomeone = async () => {
    try {
      setInvite(await createInvite());
    } catch (error) {
      handleFailure(error);
    }
  };

  const showNewKey = (keyCode: string) => {
    setForm(null);
    setShownKey({ keyCode, mustSave: true });
  };

  const startSetup = async () => {
    try {
      const keyCode = await setUpNewUser();
      if (keyCode === null) setForm("invite");
      else showNewKey(keyCode);
    } catch (error) {
      reportFailure(error);
    }
  };

  const showStoredKey = () => {
    const credentials = readCredentials();
    if (credentials) {
      setShownKey({ keyCode: credentials.keyCode, mustSave: false });
    }
  };

  const closeKey = () => {
    setShownKey(null);
    // The first sync waits until the new key has been saved.
    if (shownKey?.mustSave) void runSync(syncNow);
  };

  const closeForm = () => setForm(null);

  if (form === "join" || (form === "invite" && status === "unregistered")) {
    return (
      <div
        {...section}
        className="rounded-sm border border-border bg-card outline-none"
      >
        {form === "join" ? (
          <JoinForm userId={userId} onJoined={closeForm} onCancel={closeForm} />
        ) : (
          <InviteForm
            inviteCode={inviteCode}
            onSetUp={showNewKey}
            onCancel={closeForm}
          />
        )}
      </div>
    );
  }

  const syncIcon = inProgress ? (
    <SpinnerIcon weight="light" className="size-4 motion-safe:animate-spin" />
  ) : (
    <ArrowsClockwiseIcon weight="light" className="size-4" />
  );

  return (
    <div
      {...section}
      className="flex flex-col divide-y divide-border rounded-sm border border-border bg-card outline-none"
    >
      {status === "unregistered" && (
        <div className="flex flex-col gap-3 px-4 py-4">
          <span className="text-ui-sm text-muted-foreground">
            Keep your books, reading progress, and collections the same on every
            device. Your library is encrypted before it leaves this one.
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={blocked}
            focusableWhenDisabled
            onClick={() => void startSetup()}
          >
            {inProgress && syncIcon}
            Set up sync
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="whitespace-normal"
            disabled={inProgress}
            onClick={() => setForm("join")}
          >
            I already use sync on another device
          </Button>
        </div>
      )}

      {status === "healthy" && (
        <>
          <Row
            title="Sync library"
            detail={syncedDetail(lastSyncedAt, deviceCount)}
          >
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              disabled={blocked}
              focusableWhenDisabled
              onClick={() => void runSync(syncNow)}
            >
              {syncIcon}
              Sync now
            </Button>
          </Row>
          {userId && (
            <Row title="User ID" detail={userId}>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                aria-label="Copy user ID"
                onClick={() => void copyUserId(userId)}
              >
                <CopyIcon weight="light" className="size-4" />
                Copy
              </Button>
            </Row>
          )}
          <div className="flex flex-wrap gap-2 px-4 py-3">
            <Button variant="outline" size="sm" onClick={showStoredKey}>
              Show encryption key
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={inProgress}
              focusableWhenDisabled
              onClick={() => void inviteSomeone()}
            >
              Invite someone
            </Button>
          </div>
        </>
      )}

      {status === "expired" && (
        <Row
          title="Sync has stopped"
          detail={
            lastSyncedAt
              ? `Sync hasn't worked since ${new Date(lastSyncedAt).toLocaleString()}.`
              : "This device needs to resync before it can sync again."
          }
        >
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={blocked}
            focusableWhenDisabled
            onClick={() => void runSync(resync)}
          >
            {syncIcon}
            Resync
          </Button>
        </Row>
      )}

      {shownKey && (
        <EncryptionKeyDialog
          {...shownKey}
          // Setting up replaced the button that led here.
          finalFocus={shownKey.mustSave ? sectionRef : undefined}
          onClose={closeKey}
        />
      )}

      {invite && (
        <InviteDialog invite={invite} onClose={() => setInvite(null)} />
      )}

      {conflicts && (
        <BackupConflictDialog
          conflicts={conflicts}
          takeLabel="Use the synced position"
          onApply={answerConflicts}
          onCancel={() => answerConflicts(null)}
        />
      )}
    </div>
  );
};
