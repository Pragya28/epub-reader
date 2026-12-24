import { useCallback } from "react";
import { notify } from "@/components/toast/toast";
import { BackupFormatError } from "@/services/backup/backup-types";
import type { BackupData } from "@/services/backup/backup-types";
import { WrongKeyError } from "@/services/backup/backup-encryption";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  isPassphraseEncrypted,
} from "@/services/backup/passphrase-encryption";
import { downloadBlob } from "@/utils/download-blob";
import { timestampedFilename } from "@/utils/timestamped-filename";
import { logger as rootLogger } from "@/shared/logger/logger";
import { loadLibrary } from "@/features/library/actions/load-library";
import { exportLibrary } from "../actions/export-library";
import {
  applyBackup,
  readBackup,
  type ApplyBackupSummary,
  type ConflictResolution,
} from "../actions/import-backup";
import { backupStore } from "../store/backup-store";

const logger = rootLogger.child("use-backup");

async function bytesOf(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await blob.arrayBuffer());
}

async function encryptBackup(backup: Blob, passphrase: string): Promise<Blob> {
  const encrypted = await encryptWithPassphrase(
    await bytesOf(backup),
    passphrase,
  );
  return new Blob([encrypted], {
    type: "application/octet-stream",
  });
}

function summarize(s: ApplyBackupSummary): string {
  const parts = [`${s.restored} added`];
  if (s.conflictsResolved) parts.push(`${s.conflictsResolved} updated`);
  if (s.skipped) parts.push(`${s.skipped} already present`);
  if (s.failed) parts.push(`${s.failed} skipped`);
  return `Backup restored — ${parts.join(", ")}`;
}

// The backup being imported, while its conflicts wait for an answer.
let pending: BackupData | null = null;
// The encrypted backup being imported, while it waits for its passphrase.
let locked: File | null = null;

function failImport(error: unknown) {
  if (error instanceof BackupFormatError) {
    notify.error(error.message);
  } else {
    logger.error("import failed", error);
    notify.error("Couldn't read that backup file.");
  }
  locked = null;
  backupStore.setState({ needsPassphrase: false, importing: false });
}

export function useBackup() {
  const { exporting, importing, needsPassphrase, conflicts } = backupStore();

  const exportNow = useCallback(async (passphrase?: string) => {
    backupStore.setState({ exporting: true });
    try {
      const backup = await exportLibrary();
      downloadBlob(
        passphrase ? await encryptBackup(backup, passphrase) : backup,
        timestampedFilename("librune-backup", passphrase ? "librune" : "zip"),
      );
      notify.success("Backup saved");
      return true;
    } catch (error) {
      logger.error("export failed", error);
      notify.error("Couldn't create the backup. Try again.");
      return false;
    } finally {
      backupStore.setState({ exporting: false });
    }
  }, []);

  const finish = useCallback(
    async (data: BackupData, resolutions: Map<string, ConflictResolution>) => {
      try {
        const summary = await applyBackup(data, resolutions);
        await loadLibrary();
        notify.success(summarize(summary));
      } catch (error) {
        logger.error("applyBackup failed", error);
        notify.error("Something went wrong restoring the backup.");
      } finally {
        backupStore.setState({ importing: false });
      }
    },
    [],
  );

  const restore = useCallback(
    async (backup: Blob) => {
      try {
        const { data, conflicts: found } = await readBackup(backup);
        if (found.length > 0) {
          pending = data;
          backupStore.setState({ conflicts: found });
          return; // wait for resolveConflicts / cancelImport
        }
        await finish(data, new Map());
      } catch (error) {
        failImport(error);
      }
    },
    [finish],
  );

  const importFile = useCallback(
    async (file: File) => {
      backupStore.setState({ importing: true });
      try {
        // The marker is at the start, so the rest isn't read yet.
        if (isPassphraseEncrypted(await bytesOf(file.slice(0, 16)))) {
          locked = file;
          backupStore.setState({ needsPassphrase: true });
          return; // wait for unlock / cancelImport
        }
        await restore(file);
      } catch (error) {
        failImport(error);
      }
    },
    [restore],
  );

  // Resolves to false when the passphrase is wrong, and keeps waiting.
  const unlock = useCallback(
    async (passphrase: string) => {
      const file = locked;
      if (!file) return true;
      let plain: Uint8Array<ArrayBuffer>;
      try {
        plain = await decryptWithPassphrase(await bytesOf(file), passphrase);
      } catch (error) {
        if (locked !== file) return true; // cancelled meanwhile
        if (error instanceof WrongKeyError) return false;
        failImport(error);
        return true;
      }
      if (locked !== file) return true; // cancelled meanwhile
      locked = null;
      backupStore.setState({ needsPassphrase: false });
      await restore(new Blob([plain]));
      return true;
    },
    [restore],
  );

  const resolveConflicts = useCallback(
    async (resolutions: Map<string, ConflictResolution>) => {
      const data = pending;
      pending = null;
      backupStore.setState({ conflicts: null });
      if (!data) {
        backupStore.setState({ importing: false });
        return;
      }
      await finish(data, resolutions);
    },
    [finish],
  );

  const cancelImport = useCallback(() => {
    pending = null;
    locked = null;
    backupStore.setState({
      needsPassphrase: false,
      conflicts: null,
      importing: false,
    });
  }, []);

  return {
    exporting,
    importing,
    needsPassphrase,
    conflicts,
    exportNow,
    importFile,
    unlock,
    resolveConflicts,
    cancelImport,
  };
}
