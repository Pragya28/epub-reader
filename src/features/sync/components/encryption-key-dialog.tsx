import { useState, type FC } from "react";
import { CopyIcon } from "@phosphor-icons/react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface EncryptionKeyDialogProps {
  keyCode: string;
  // True right after setup, when nobody has saved the key yet. Only the button
  // closes the dialog then, not Escape.
  mustSave: boolean;
  onClose: () => void;
}

export const EncryptionKeyDialog: FC<EncryptionKeyDialogProps> = ({
  keyCode,
  mustSave,
  onClose,
}) => {
  // Shown here rather than in a toast, which screen readers can't reach while
  // a dialog is open.
  const [copyResult, setCopyResult] = useState("");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(keyCode);
      setCopyResult("Key copied.");
    } catch {
      setCopyResult("Couldn't copy the key. Select it and copy it yourself.");
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !mustSave && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {mustSave ? "Save your encryption key" : "Your encryption key"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            Keep it somewhere safe, like a password manager. You need it to add
            another device, and it can&apos;t be recovered if you lose it.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2">
          <code className="rounded-sm border border-border bg-card px-3 py-2 font-mono text-ui-sm wrap-anywhere text-foreground select-all">
            {keyCode}
          </code>
          <Button variant="outline" onClick={() => void copy()}>
            <CopyIcon weight="light" className="size-4" />
            Copy key
          </Button>
          <p role="status" className="text-ui-sm text-muted-foreground">
            {copyResult}
          </p>
        </div>

        <AlertDialogFooter>
          <Button onClick={onClose}>
            {mustSave ? "I've saved it" : "Close"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
