import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import { Toaster } from "@/components/toast/toaster";
import { syncStore } from "@/features/sync/store/sync-store";
import { SettingsScreen } from "../settings/settings-screen";
import { InviteScreen } from "../invite-screen";

const Address = () => {
  const { pathname, hash } = useLocation();
  return <output data-testid="address">{pathname + hash}</output>;
};

function open(link: string) {
  render(
    <MemoryRouter initialEntries={[link]}>
      <Routes>
        <Route path="/invite" element={<InviteScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
      </Routes>
      <Address />
      <Toaster theme="system" />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  // jsdom has none, and the Toaster needs it.
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  syncStore.setState(syncStore.getInitialState());
});

it("opens the setup form with the code, and takes it out of the address", () => {
  open("/invite#invite=ABCD-EFGH");

  expect(screen.getByLabelText("Invite code")).toHaveValue("ABCD-EFGH");
  expect(screen.getByTestId("address")).toHaveTextContent(/^\/settings$/);
});

it("only says so when the device already syncs", async () => {
  syncStore.setState({ status: "healthy" });
  open("/invite#invite=ABCD-EFGH");

  expect(screen.queryByLabelText("Invite code")).toBeNull();
  expect(screen.getByRole("button", { name: "Sync now" })).toBeInTheDocument();
  expect(
    await screen.findByText("Sync is already set up on this device."),
  ).toBeInTheDocument();
});

it("opens plain Settings when the link has no code", () => {
  open("/invite");

  expect(screen.getByRole("button", { name: "Set up sync" })).toBeVisible();
});
