import { useState, type FC, type RefObject } from "react";
import { CopyIcon, LinkIcon } from "@phosphor-icons/react";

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
  // Offered above the code's own copy button.
  link?: { url: string; noun: string };
  closeLabel?: string;
  // Only the button closes the dialog, not Escape.
  buttonOnly?: boolean;
  // Where focus goes on closing, when the control that opened it is gone.
  finalFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

// Shows a code to copy: the encryption key or an invite code.
export const CodeDialog: FC<CodeDialogProps> = ({
  title,
  description,
  code,
  noun,
  link,
  closeLabel = "Close",
  buttonOnly = false,
  finalFocus,
  onClose,
}) => {
  // Shown here rather than in a toast, which screen readers can't reach while
  // a dialog is open.
  const [copyResult, setCopyResult] = useState("");

  const copy = async (text: string, copied: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult(`Copied the ${copied}.`);
    } catch {
      // Only the code is on screen to select.
      setCopyResult(
        `Couldn't copy the ${copied}. Select the ${noun} and copy it yourself.`,
      );
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => !open && !buttonOnly && onClose()}
    >
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2">
          <code className="rounded-sm border border-border bg-card px-3 py-2 font-mono text-ui-sm wrap-anywhere text-foreground select-all">
            {code}
          </code>
          {link && (
            <Button
              variant="outline"
              onClick={() => void copy(link.url, link.noun)}
            >
              <LinkIcon weight="light" className="size-4" />
              Copy {link.noun}
            </Button>
          )}
          <Button variant="outline" onClick={() => void copy(code, noun)}>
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
