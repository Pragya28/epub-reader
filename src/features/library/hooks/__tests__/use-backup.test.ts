import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { backupStore } from "../../store/backup-store";
import { useBackup } from "../use-backup";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
} from "@/services/backup/passphrase-encryption";

const exportLibrary = vi.hoisted(() => vi.fn());
const readBackup = vi.hoisted(() => vi.fn());
const applyBackup = vi.hoisted(() => vi.fn());
const loadLibrary = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const downloadBlob = vi.hoisted(() => vi.fn());
const notify = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("../../actions/export-library", () => ({ exportLibrary }));
vi.mock("../../actions/import-backup", () => ({ readBackup, applyBackup }));
vi.mock("@/features/library/actions/load-library", () => ({ loadLibrary }));
vi.mock("@/utils/download-blob", () => ({ downloadBlob }));
vi.mock("@/components/toast/toast", () => ({ notify }));

function fakeFile() {
  return new File(["zip"], "b.zip", { type: "application/zip" });
}

async function encryptedFile(end?: number) {
  const bytes = await encryptWithPassphrase(
    new TextEncoder().encode("zip"),
    "correct horse",
  );
  return new File([bytes.slice(0, end)], "b.librune");
}

const RESTORED = { restored: 1, skipped: 0, conflictsResolved: 0, failed: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  backupStore.setState(backupStore.getInitialState());
});

describe("useBackup", () => {
  it("exports and triggers a download", async () => {
    exportLibrary.mockResolvedValue(new Blob(["zip"]));
    const { result } = renderHook(() => useBackup());

    await act(() => result.current.exportNow());

    expect(downloadBlob).toHaveBeenCalledExactlyOnceWith(
      await exportLibrary.mock.results[0].value,
      expect.stringMatching(/\.zip$/),
    );
    expect(notify.success).toHaveBeenCalledWith("Backup saved");
  });

  it("encrypts the export when given a passphrase", async () => {
    exportLibrary.mockResolvedValue(new Blob(["zip"]));
    const { result } = renderHook(() => useBackup());

    const saved = await act(() => result.current.exportNow("correct horse"));

    expect(saved).toBe(true);
    const [blob, filename] = downloadBlob.mock.calls[0] as [Blob, string];
    expect(filename).toMatch(/\.librune$/);
    const plain = await decryptWithPassphrase(
      new Uint8Array(await blob.arrayBuffer()),
      "correct horse",
    );
    expect(new TextDecoder().decode(plain)).toBe("zip");
  });

  it("reports a failed export", async () => {
    exportLibrary.mockRejectedValue(new Error("no space"));
    const { result } = renderHook(() => useBackup());

    expect(await act(() => result.current.exportNow("x"))).toBe(false);
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalledOnce();
  });

  it("imports with no conflicts in one step", async () => {
    readBackup.mockResolvedValue({ data: { manifest: {} }, conflicts: [] });
    applyBackup.mockResolvedValue({
      restored: 2,
      skipped: 0,
      conflictsResolved: 0,
      failed: 0,
    });
    const { result } = renderHook(() => useBackup());

    await act(() => result.current.importFile(fakeFile()));

    expect(applyBackup).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Map),
    );
    expect(loadLibrary).toHaveBeenCalledOnce();
    expect(notify.success).toHaveBeenCalled();
  });

  it("pauses on conflicts and resumes with resolutions", async () => {
    const conflicts = [
      {
        localId: "l1",
        title: "T",
        localChapter: 0,
        localTotal: 10,
        backupChapter: 4,
        backupTotal: 10,
      },
    ];
    readBackup.mockResolvedValue({ data: { manifest: {} }, conflicts });
    applyBackup.mockResolvedValue({
      restored: 0,
      skipped: 0,
      conflictsResolved: 1,
      failed: 0,
    });
    const { result } = renderHook(() => useBackup());

    await act(() => result.current.importFile(fakeFile()));
    expect(result.current.conflicts).toEqual(conflicts);
    expect(applyBackup).not.toHaveBeenCalled();

    await act(() =>
      result.current.resolveConflicts(new Map([["l1", "take-backup"]])),
    );
    expect(applyBackup).toHaveBeenCalledWith(
      expect.anything(),
      new Map([["l1", "take-backup"]]),
    );
    await waitFor(() => expect(result.current.conflicts).toBeNull());
  });

  it("keeps an import going, conflicts included, when Settings is left", async () => {
    let finishReading!: (value: unknown) => void;
    readBackup.mockReturnValue(new Promise((r) => (finishReading = r)));
    applyBackup.mockResolvedValue({
      restored: 0,
      skipped: 0,
      conflictsResolved: 1,
      failed: 0,
    });
    const first = renderHook(() => useBackup());
    let importing!: Promise<void>;
    act(() => {
      importing = first.result.current.importFile(fakeFile());
    });
    first.unmount();

    const second = renderHook(() => useBackup());
    expect(second.result.current.importing).toBe(true);

    await act(async () => {
      finishReading({ data: { manifest: {} }, conflicts: [{ localId: "l1" }] });
      await importing;
    });
    expect(second.result.current.conflicts).toHaveLength(1);

    await act(() => second.result.current.resolveConflicts(new Map()));
    expect(applyBackup).toHaveBeenCalledOnce();
    expect(second.result.current.importing).toBe(false);
  });

  it("shows the format-error message verbatim", async () => {
    const { BackupFormatError } =
      await import("@/services/backup/backup-types");
    readBackup.mockRejectedValue(
      new BackupFormatError("This file isn't a Librune backup."),
    );
    const { result } = renderHook(() => useBackup());

    await act(() => result.current.importFile(fakeFile()));

    expect(notify.error).toHaveBeenCalledWith(
      "This file isn't a Librune backup.",
    );
  });

  it("asks for the passphrase, then restores the decrypted backup", async () => {
    readBackup.mockResolvedValue({ data: { manifest: {} }, conflicts: [] });
    applyBackup.mockResolvedValue(RESTORED);
    const { result } = renderHook(() => useBackup());

    await act(async () => result.current.importFile(await encryptedFile()));
    expect(result.current.needsPassphrase).toBe(true);
    expect(result.current.importing).toBe(true);
    expect(readBackup).not.toHaveBeenCalled();

    const unlocked = await act(() => result.current.unlock("correct horse"));

    expect(unlocked).toBe(true);
    const [plain] = readBackup.mock.calls[0] as [Blob];
    expect(await plain.text()).toBe("zip");
    expect(applyBackup).toHaveBeenCalledOnce();
    expect(result.current.needsPassphrase).toBe(false);
    expect(result.current.importing).toBe(false);
  });

  it("keeps asking after a wrong passphrase", async () => {
    readBackup.mockResolvedValue({ data: { manifest: {} }, conflicts: [] });
    applyBackup.mockResolvedValue(RESTORED);
    const { result } = renderHook(() => useBackup());
    await act(async () => result.current.importFile(await encryptedFile()));

    expect(await act(() => result.current.unlock("wrong"))).toBe(false);
    expect(result.current.needsPassphrase).toBe(true);
    expect(readBackup).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();

    expect(await act(() => result.current.unlock("correct horse"))).toBe(true);
    expect(applyBackup).toHaveBeenCalledOnce();
  });

  it("shows conflicts from an encrypted backup", async () => {
    readBackup.mockResolvedValue({
      data: { manifest: {} },
      conflicts: [{ localId: "l1" }],
    });
    const { result } = renderHook(() => useBackup());
    await act(async () => result.current.importFile(await encryptedFile()));
    await act(() => result.current.unlock("correct horse"));

    expect(result.current.conflicts).toHaveLength(1);
    expect(result.current.needsPassphrase).toBe(false);
    expect(applyBackup).not.toHaveBeenCalled();
  });

  it("gives up on a cut-short encrypted file with the usual message", async () => {
    const { result } = renderHook(() => useBackup());
    await act(async () => result.current.importFile(await encryptedFile(30)));
    await act(() => result.current.unlock("correct horse"));

    expect(notify.error).toHaveBeenCalledExactlyOnceWith(
      "Couldn't read that backup file.",
    );
    expect(result.current.needsPassphrase).toBe(false);
    expect(result.current.importing).toBe(false);
  });

  it("restores nothing when cancelled while the passphrase is checked", async () => {
    const { result } = renderHook(() => useBackup());
    await act(async () => result.current.importFile(await encryptedFile()));
    await act(async () => {
      const unlocking = result.current.unlock("correct horse");
      result.current.cancelImport();
      await unlocking;
    });

    expect(readBackup).not.toHaveBeenCalled();
    expect(result.current.needsPassphrase).toBe(false);
    expect(result.current.importing).toBe(false);
  });

  it("stays quiet when a cancelled unlock then fails", async () => {
    const { result } = renderHook(() => useBackup());
    await act(async () => result.current.importFile(await encryptedFile(30)));
    await act(async () => {
      const unlocking = result.current.unlock("correct horse");
      result.current.cancelImport();
      await unlocking;
    });

    expect(notify.error).not.toHaveBeenCalled();
  });
});
