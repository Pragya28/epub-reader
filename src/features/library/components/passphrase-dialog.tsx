import { useState, type FC, type FormEvent } from "react";
import { SpinnerIcon } from "@phosphor-icons/react";

import { FormField } from "@/components/form-field/form-field";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** Shown when the backup being imported is encrypted. */
export const PassphraseDialog: FC<{
  /** Resolves to false when the passphrase is wrong. */
  onUnlock: (passphrase: string) => Promise<boolean>;
  onCancel: () => void;
}> = ({ onUnlock, onCancel }) => {
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checking) return;
    const values = new FormData(event.currentTarget);
    setChecking(true);
    setWrong(false);
    setWrong(!(await onUnlock(String(values.get("passphrase")))));
    setChecking(false);
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <form
          onSubmit={(event) => void submit(event)}
          className="flex flex-col gap-4"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>This backup is encrypted</AlertDialogTitle>
            <AlertDialogDescription>
              Enter the passphrase it was saved with.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <FormField
            label="Passphrase"
            name="passphrase"
            error={
              wrong
                ? "Wrong passphrase, or the file is damaged. Try again."
                : null
            }
          />

          <AlertDialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            {/* Stays focusable while it runs, so a wrong passphrase doesn't
                lose the keyboard position. */}
            <Button
              type="submit"
              disabled={checking}
              focusableWhenDisabled
              className="aria-disabled:opacity-50"
            >
              {checking && (
                <SpinnerIcon
                  weight="light"
                  className="size-4 motion-safe:animate-spin"
                />
              )}
              Unlock
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
};
