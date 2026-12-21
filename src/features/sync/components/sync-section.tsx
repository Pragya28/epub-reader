import type { FC, ReactNode } from "react";
import {
  ArrowsClockwiseIcon,
  CopyIcon,
  SpinnerIcon,
} from "@phosphor-icons/react";

import { notify } from "@/components/toast/toast";
import { Button } from "@/components/ui/button";
import { BackupConflictDialog } from "@/features/library/components/backup-conflict-dialog";

import { answerConflicts, resync, syncNow } from "../actions/run-sync";
import { syncStore } from "../store/sync-store";
import { failureMessage } from "../utils/failure-message";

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

async function runSync(start: () => Promise<boolean>) {
  try {
    if (await start()) notify.success("Library synced");
  } catch (error) {
    const message = failureMessage(error);
    if (message) notify.error(message);
  }
}

async function copyUserId(userId: string) {
  try {
    await navigator.clipboard.writeText(userId);
    notify.success("User ID copied");
  } catch {
    notify.error("Couldn't copy the user ID.");
  }
}

export const SyncSection: FC = () => {
  const { status, userId, lastSyncedAt, deviceCount, inProgress, conflicts } =
    syncStore();

  const syncIcon = inProgress ? (
    <SpinnerIcon weight="light" className="size-4 motion-safe:animate-spin" />
  ) : (
    <ArrowsClockwiseIcon weight="light" className="size-4" />
  );

  return (
    <div className="flex flex-col divide-y divide-border rounded-sm border border-border bg-card">
      {status === "unregistered" && (
        <div className="flex flex-col gap-3 px-4 py-4">
          <span className="text-ui-sm text-muted-foreground">
            Keep your books, reading progress, and collections the same on every
            device. Your library is encrypted before it leaves this one.
          </span>
          <Button variant="outline" size="sm" disabled>
            Set up sync
          </Button>
          <Button variant="outline" size="sm" disabled>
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
              disabled={inProgress}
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
            <Button variant="outline" size="sm" disabled>
              Show encryption key
            </Button>
            <Button variant="outline" size="sm" disabled>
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
            disabled={inProgress}
            onClick={() => void runSync(resync)}
          >
            {syncIcon}
            Resync
          </Button>
        </Row>
      )}

      {conflicts && (
        <BackupConflictDialog
          conflicts={conflicts}
          onApply={answerConflicts}
          onCancel={() => answerConflicts(null)}
        />
      )}
    </div>
  );
};
