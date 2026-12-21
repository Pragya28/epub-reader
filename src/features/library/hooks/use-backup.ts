import { useCallback } from "react";
import { notify } from "@/components/toast/toast";
import { BackupFormatError } from "@/services/backup/backup-types";
import type { BackupData } from "@/services/backup/backup-types";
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

function backupFilename(): string {
  return timestampedFilename("librune-backup", "zip");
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

export function useBackup() {
  const { exporting, importing, conflicts } = backupStore();

  const exportNow = useCallback(async () => {
    backupStore.setState({ exporting: true });
    try {
      downloadBlob(await exportLibrary(), backupFilename());
      notify.success("Backup saved");
    } catch (error) {
      logger.error("export failed", error);
      notify.error("Couldn't create the backup. Try again.");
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

  const importFile = useCallback(
    async (file: File) => {
      backupStore.setState({ importing: true });
      try {
        const { data, conflicts: found } = await readBackup(file);
        if (found.length > 0) {
          pending = data;
          backupStore.setState({ conflicts: found });
          return; // wait for resolveConflicts / cancelImport
        }
        await finish(data, new Map());
      } catch (error) {
        if (error instanceof BackupFormatError) {
          notify.error(error.message);
        } else {
          logger.error("import failed", error);
          notify.error("Couldn't read that backup file.");
        }
        backupStore.setState({ importing: false });
      }
    },
    [finish],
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
    backupStore.setState({ conflicts: null, importing: false });
  }, []);

  return {
    exporting,
    importing,
    conflicts,
    exportNow,
    importFile,
    resolveConflicts,
    cancelImport,
  };
}
