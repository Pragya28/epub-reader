import {
  useId,
  useState,
  type ComponentProps,
  type FC,
  type FormEvent,
  type ReactNode,
} from "react";
import { SpinnerIcon } from "@phosphor-icons/react";

import { notify } from "@/components/toast/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KeyCodeError } from "@/services/backup/encryption-key-code";

import { joinExistingUser, setUpNewUser } from "../actions/join-sync";
import { useSyncBlocked } from "../hooks/use-sync-blocked";
import { syncStore } from "../store/sync-store";
import { failureMessage } from "../utils/failure-message";

const ErrorText: FC<{ id?: string; children: string }> = ({ id, children }) => (
  <p id={id} role="alert" className="text-ui-sm text-destructive">
    {children}
  </p>
);

const Field: FC<
  ComponentProps<typeof Input> & { label: string; error?: string | null }
> = ({ label, error, ...props }) => {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ui-sm font-semibold text-foreground">
        {label}
      </label>
      <Input
        id={id}
        required
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
      />
      {error && <ErrorText id={errorId}>{error}</ErrorText>}
    </div>
  );
};

const SyncForm: FC<{
  title: string;
  detail: string;
  submitLabel: string;
  onSubmit: (values: FormData) => Promise<void>;
  onCancel: () => void;
  children: ReactNode;
}> = ({ title, detail, submitLabel, onSubmit, onCancel, children }) => {
  const inProgress = syncStore((s) => s.inProgress);
  const blocked = useSyncBlocked();
  const titleId = useId();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!blocked) void onSubmit(new FormData(event.currentTarget));
  };

  return (
    <form
      aria-labelledby={titleId}
      onSubmit={submit}
      className="flex flex-col gap-4 px-4 py-4"
    >
      <div className="flex flex-col">
        <h3 id={titleId} className="text-ui font-semibold text-foreground">
          {title}
        </h3>
        <p className="text-ui-sm text-muted-foreground">{detail}</p>
      </div>
      {children}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={inProgress}
          onClick={onCancel}
        >
          Cancel
        </Button>
        {/* Stays focusable while it runs, so a failure doesn't lose the
            keyboard position. */}
        <Button
          type="submit"
          size="sm"
          disabled={blocked}
          focusableWhenDisabled
          className="aria-disabled:opacity-50"
        >
          {inProgress && (
            <SpinnerIcon
              weight="light"
              className="size-4 motion-safe:animate-spin"
            />
          )}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};

// Shown once the server has asked for an invite code, or by an invite link.
export const InviteForm: FC<{
  inviteCode?: string;
  onSetUp: (keyCode: string) => void;
  onCancel: () => void;
}> = ({ inviteCode, onSetUp, onCancel }) => {
  const [error, setError] = useState<string | null>(null);

  const submit = async (values: FormData) => {
    setError(null);
    try {
      const keyCode = await setUpNewUser(String(values.get("inviteCode")));
      if (keyCode === null) setError("Enter an invite code.");
      else onSetUp(keyCode);
    } catch (failure) {
      setError(failureMessage(failure));
    }
  };

  return (
    <SyncForm
      title="Set up sync"
      detail="You need an invite code from someone who already uses sync here."
      submitLabel="Set up"
      onSubmit={submit}
      onCancel={onCancel}
    >
      <Field
        label="Invite code"
        name="inviteCode"
        defaultValue={inviteCode}
        error={error}
        autoFocus
      />
    </SyncForm>
  );
};

export const JoinForm: FC<{
  userId: string | null;
  onJoined: () => void;
  onCancel: () => void;
}> = ({ userId, onJoined, onCancel }) => {
  const [error, setError] = useState<{ text: string; onKey: boolean } | null>(
    null,
  );

  const submit = async (values: FormData) => {
    setError(null);
    let joined = false;
    try {
      const synced = await joinExistingUser(
        String(values.get("userId")),
        String(values.get("keyCode")),
        () => {
          joined = true;
          onJoined();
        },
      );
      if (synced) notify.success("Library synced");
    } catch (failure) {
      const text = failureMessage(failure);
      if (!text) return;
      // The form is gone once the device has joined.
      if (joined) notify.error(text);
      else setError({ text, onKey: failure instanceof KeyCodeError });
    }
  };

  // Any other failure isn't about one field, so it goes below both.
  const formError = error && !error.onKey ? error.text : null;

  return (
    <SyncForm
      title="Join this device"
      detail="Your user ID and encryption key are in Settings, under Sync, on a device that already syncs."
      submitLabel="Join"
      onSubmit={submit}
      onCancel={onCancel}
    >
      <Field
        label="User ID"
        name="userId"
        defaultValue={userId ?? ""}
        autoFocus={!userId}
      />
      <Field
        label="Encryption key"
        name="keyCode"
        error={error?.onKey ? error.text : null}
        autoFocus={!!userId}
      />
      {formError && <ErrorText>{formError}</ErrorText>}
    </SyncForm>
  );
};
