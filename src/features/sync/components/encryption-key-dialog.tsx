import type { FC, RefObject } from "react";

import { CodeDialog } from "./code-dialog";

interface EncryptionKeyDialogProps {
  keyCode: string;
  // True right after setup, when nobody has saved the key yet.
  mustSave: boolean;
  finalFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

export const EncryptionKeyDialog: FC<EncryptionKeyDialogProps> = ({
  keyCode,
  mustSave,
  finalFocus,
  onClose,
}) => (
  <CodeDialog
    title={mustSave ? "Save your encryption key" : "Your encryption key"}
    description="Keep it somewhere safe, like a password manager. You need it to add another device, and it can't be recovered if you lose it."
    code={keyCode}
    noun="key"
    closeLabel={mustSave ? "I've saved it" : "Close"}
    buttonOnly={mustSave}
    finalFocus={finalFocus}
    onClose={onClose}
  />
);
