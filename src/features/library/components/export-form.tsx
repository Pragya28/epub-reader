import { useRef, useState, type FC, type FormEvent } from "react";
import {
  CopyIcon,
  DownloadSimpleIcon,
  SpinnerIcon,
} from "@phosphor-icons/react";

import { FormField } from "@/components/form-field/form-field";
import { notify } from "@/components/toast/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

// 32 characters, without the easily confused l, o, 0 and 1.
const SUGGESTION_CHARS = "abcdefghijkmnpqrstuvwxyz23456789";

// Three groups of four: 60 random bits, short enough to type.
function suggestPassphrase(): string {
  const chars = Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (byte) => SUGGESTION_CHARS[byte % SUGGESTION_CHARS.length],
  );
  return chars.join("").replace(/.{4}(?=.)/g, "$&-");
}

export const ExportForm: FC<{
  exporting: boolean;
  disabled: boolean;
  /** Resolves to whether the backup was saved. */
  onExport: (passphrase?: string) => Promise<boolean>;
}> = ({ exporting, disabled, onExport }) => {
  const [encrypt, setEncrypt] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);

  const exportButton = useRef<HTMLButtonElement>(null);

  const toggleEncrypt = (checked: boolean) => {
    setEncrypt(checked);
    setPassphrase(checked ? suggestPassphrase() : "");
    setError(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(passphrase);
      notify.success("Passphrase copied");
    } catch {
      notify.error(
        "Couldn't copy. Select the passphrase and copy it yourself.",
      );
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    if (!encrypt) {
      await onExport(undefined);
      return;
    }
    const confirmation = new FormData(form).get("confirmation");
    if (confirmation !== passphrase) {
      setError("The passphrases don't match.");
      return;
    }
    setError(null);
    // Unchecking removes the fields, so the passphrase doesn't stay on screen.
    if (!(await onExport(passphrase))) return;
    if (form.contains(document.activeElement)) exportButton.current?.focus();
    toggleEncrypt(false);
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-3 px-4 py-3"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col">
          <span className="text-ui font-semibold text-foreground">
            Save a backup
          </span>
          <span className="text-ui-sm text-muted-foreground">
            Download your books, reading progress, and collections as one file.
          </span>
        </div>
        <Button
          ref={exportButton}
          type="submit"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={disabled}
          focusableWhenDisabled
        >
          {exporting ? (
            <SpinnerIcon weight="light" className="size-4 animate-spin" />
          ) : (
            <DownloadSimpleIcon weight="light" className="size-4" />
          )}
          Export
        </Button>
      </div>

      <label className="flex items-center gap-2 self-start py-1 text-ui-sm text-foreground">
        <Checkbox
          checked={encrypt}
          onCheckedChange={toggleEncrypt}
          disabled={disabled}
        />
        Encrypt with a passphrase
      </label>

      {encrypt && (
        <>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <FormField
                label="Passphrase"
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Copy passphrase"
              onClick={() => void copy()}
            >
              <CopyIcon weight="light" className="size-4" />
            </Button>
          </div>
          <FormField
            label="Confirm passphrase"
            name="confirmation"
            error={error}
          />
          <p className="text-ui-sm text-muted-foreground">
            Use this suggestion or your own, and save it somewhere safe.
            You&apos;ll need it to restore the backup. If you forget it, the
            backup can&apos;t be recovered.
          </p>
        </>
      )}
    </form>
  );
};
