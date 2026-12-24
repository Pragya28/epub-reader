import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { SettingsScreen } from "../settings-screen";

vi.mock("@/features/library/actions/reset-library", () => ({
  resetLibrary: vi.fn().mockResolvedValue(undefined),
}));
import { backupStore } from "@/features/library/store/backup-store";
import { writeCredentials } from "@/services/sync/sync-credentials";
import { syncStore } from "@/features/sync/store/sync-store";
import { preferencesStore } from "@/features/preferences/store/preferences-store";
import { searchMaintenanceStore } from "@/features/library/store/search-maintenance-store";

function renderScreen() {
  return render(
    <MemoryRouter>
      <SettingsScreen />
    </MemoryRouter>,
  );
}

// Some buttons stay focusable while blocked, so they aren't natively disabled.
function expectBlocked(button: HTMLElement) {
  expect(button.matches(":disabled, [aria-disabled='true']")).toBe(true);
}

describe("SettingsScreen", () => {
  beforeEach(() => {
    preferencesStore.setState({
      theme: "system",
      applyThemeToReader: true,
      readerFont: "literata",
      fontScale: 1,
      lineHeight: 1.6,
      keepScreenAwake: true,
      keepScreenAwakeMinutes: 20,
    });
    searchMaintenanceStore.setState({
      status: "idle",
      progress: 0,
      failedCount: 0,
      lastRebuiltAt: null,
    });
    localStorage.clear();
    backupStore.setState(backupStore.getInitialState());
    syncStore.setState(syncStore.getInitialState());
  });

  it("renders theme controls and the collapsed current typeface", () => {
    renderScreen();

    expect(screen.getByRole("button", { name: "Dark" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Literata" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("expands the typeface list on click, showing all options", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("button", { name: "Literata" }));

    expect(screen.getByRole("radio", { name: "Literata" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Lora" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "DM Sans" })).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "Atkinson Hyperlegible" }),
    ).toBeInTheDocument();
  });

  it("updates the theme when an option is clicked", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("button", { name: "Dark" }));

    expect(preferencesStore.getState().theme).toBe("dark");
  });

  it("toggles applyThemeToReader", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(
      screen.getByRole("switch", { name: "Apply theme to reader" }),
    );

    expect(preferencesStore.getState().applyThemeToReader).toBe(false);
  });

  it("updates the shared reader font", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("button", { name: "Literata" }));
    await user.click(screen.getByRole("radio", { name: "Lora" }));

    expect(preferencesStore.getState().readerFont).toBe("lora");
  });

  it("keeps the typeface list expanded after selecting a font", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("button", { name: "Literata" }));
    await user.click(screen.getByRole("radio", { name: "Lora" }));

    expect(screen.getByRole("radio", { name: "DM Sans" })).toBeInTheDocument();
  });

  it("increases font size and updates the store", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(
      screen.getByRole("button", { name: "Increase font size" }),
    );

    expect(preferencesStore.getState().fontScale).toBeCloseTo(1.1);
  });

  it("decreases line height and updates the store", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(
      screen.getByRole("button", { name: "Decrease line height" }),
    );

    expect(preferencesStore.getState().lineHeight).toBeCloseTo(1.5);
  });

  it("triggers a search index rebuild and shows a completion state", async () => {
    // Drive startRebuild's own lifecycle directly (idle -> running -> idle
    // with a recorded lastRebuiltAt) rather than exercising the real
    // action's IndexedDB/JSZip work here — that path is covered by
    // rebuild-search-index.test.ts and search-maintenance-store.test.ts.
    let resolveRebuild!: () => void;
    const deferredRebuild = new Promise<void>((resolve) => {
      resolveRebuild = resolve;
    });
    searchMaintenanceStore.setState({
      startRebuild: () => {
        searchMaintenanceStore.setState({ status: "running", progress: 40 });
        return deferredRebuild.then(() => {
          searchMaintenanceStore.setState({
            status: "idle",
            progress: 100,
            failedCount: 0,
            lastRebuiltAt: Date.now(),
          });
        });
      },
    });

    const user = userEvent.setup();
    renderScreen();

    expect(screen.getByText("Never rebuilt")).toBeInTheDocument();

    const rebuildButton = screen.getByRole("button", {
      name: /rebuild search index/i,
    });
    await user.click(rebuildButton);

    expect(screen.getByRole("button", { name: /rebuilding/i })).toBeDisabled();

    resolveRebuild();

    await waitFor(() => {
      expect(screen.getByText(/last rebuilt:/i)).toBeInTheDocument();
    });
  });

  it("disables the screen-on limit stepper when keep-screen-awake is off", async () => {
    const user = userEvent.setup();
    renderScreen();

    expect(screen.getByTestId("stepper-input-Screen-on limit")).toHaveValue(
      "20",
    );
    expect(
      screen.getByRole("button", { name: "Increase screen-on limit" }),
    ).toBeEnabled();

    await user.click(screen.getByRole("switch", { name: "Keep screen awake" }));

    expect(preferencesStore.getState().keepScreenAwake).toBe(false);
    expect(
      screen.getByTestId("stepper-input-Screen-on limit"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Increase screen-on limit" }),
    ).toBeDisabled();
  });

  it("renders the Backup & Restore controls", () => {
    renderScreen();
    expect(screen.getByRole("button", { name: /export/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^import$/i }),
    ).toBeInTheDocument();
  });

  it("asks for a passphrase when an encrypted backup is picked", async () => {
    const { container } = renderScreen();
    const picker =
      container.querySelector<HTMLInputElement>('input[type="file"]')!;
    // userEvent.upload drops files the picker's accept list doesn't allow.
    await userEvent.upload(picker, new File(["LIBRUNE"], "b.librune"));

    expect(
      await screen.findByRole("alertdialog", {
        name: "This backup is encrypted",
      }),
    ).toBeInTheDocument();
  });

  it("returns focus to Import when the passphrase prompt is cancelled", async () => {
    const { container } = renderScreen();
    screen.getByRole("button", { name: "Import" }).focus();
    // Not userEvent.upload, which clicks the hidden input and moves focus.
    fireEvent.change(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      { target: { files: [new File(["LIBRUNE"], "b.librune")] } },
    );
    await screen.findByRole("alertdialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import" })).toHaveFocus(),
    );
  });

  it("gives every copy button its own name", async () => {
    writeCredentials({
      userId: "user-1",
      keyCode: "ABCD-EFGH",
      token: "t",
      lastSyncedAt: new Date().toISOString(),
    });
    syncStore.getState().refresh();
    renderScreen();
    await userEvent.click(
      screen.getByRole("button", { name: "Show encryption key" }),
    );

    // Hidden ones too: the open dialog hides the rest of the screen.
    for (const name of ["Copy", "Copy user ID", "Copy key"]) {
      expect(
        screen.getAllByRole("button", { name, hidden: true }),
      ).toHaveLength(1);
    }
    expect(
      screen.getAllByRole("button", { name: /copy/i, hidden: true }),
    ).toHaveLength(3);
  });

  it("blocks export, import and delete while a sync runs", () => {
    syncStore.setState({ status: "healthy", inProgress: true });
    renderScreen();

    for (const name of ["Export", "Import", "Delete all"]) {
      expectBlocked(screen.getByRole("button", { name }));
    }
  });

  it.each(["exporting", "importing"])(
    "blocks syncing and the other library actions while %s",
    (running) => {
      syncStore.setState({ status: "healthy" });
      backupStore.setState({ [running]: true });
      renderScreen();

      for (const name of ["Sync now", "Export", "Import", "Delete all"]) {
        expectBlocked(screen.getByRole("button", { name }));
      }
    },
  );

  it("warns that a sync brings deleted books back, only when sync is on", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Delete all" }));
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent(/sync/i);

    act(() => syncStore.setState({ status: "healthy" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      /next sync brings your library back/,
    );
  });

  it("opens the reset confirmation dialog", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("button", { name: /delete all/i }));
    expect(
      screen.getByRole("alertdialog", { name: /delete all books/i }),
    ).toBeInTheDocument();
  });

  it("closes the reset confirmation dialog after a successful wipe", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("button", { name: /delete all/i }));
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("steps the screen-on limit by 5 minutes", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(
      screen.getByRole("button", { name: "Increase screen-on limit" }),
    );

    expect(preferencesStore.getState().keepScreenAwakeMinutes).toBe(25);
  });
});
