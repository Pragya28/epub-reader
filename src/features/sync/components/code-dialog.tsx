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

interface CodeDialogProps {
  title: string;
  description: string;
  code: string;
  // What the code is, as in "Copy key".
  noun: string;
  closeLabel?: string;
  // Only the button closes the dialog, not Escape.
  buttonOnly?: boolean;
  onClose: () => void;
}

// Shows a code to copy: the encryption key or an invite code.
export const CodeDialog: FC<CodeDialogProps> = ({
  title,
  description,
  code,
  noun,
  closeLabel = "Close",
  buttonOnly = false,
  onClose,
}) => {
  // Shown here rather than in a toast, which screen readers can't reach while
  // a dialog is open.
  const [copyResult, setCopyResult] = useState("");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyResult(`Copied the ${noun}.`);
    } catch {
      setCopyResult(
        `Couldn't copy the ${noun}. Select it and copy it yourself.`,
      );
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => !open && !buttonOnly && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2">
          <code className="rounded-sm border border-border bg-card px-3 py-2 font-mono text-ui-sm wrap-anywhere text-foreground select-all">
            {code}
          </code>
          <Button variant="outline" onClick={() => void copy()}>
            <CopyIcon weight="light" className="size-4" />
            Copy {noun}
          </Button>
          <p role="status" className="text-ui-sm text-muted-foreground">
            {copyResult}
          </p>
        </div>

        <AlertDialogFooter>
          <Button onClick={onClose}>{closeLabel}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
