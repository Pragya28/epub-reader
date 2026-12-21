import type { FC } from "react";

import { ROUTES } from "@/utils/routes";

import type { Invite } from "../actions/create-invite";
import { CodeDialog } from "./code-dialog";

export const InviteDialog: FC<{ invite: Invite; onClose: () => void }> = ({
  invite,
  onClose,
}) => (
  <CodeDialog
    title="Invite someone"
    description={`This lets one person set up sync with their own library. It works once, until ${new Date(invite.expiresAt).toLocaleString()}, and won't be shown again.`}
    code={invite.code}
    noun="invite code"
    // After the #, so the code is never sent to a server by opening the link.
    link={{
      url: `${window.location.origin}${ROUTES.INVITE}#invite=${invite.code}`,
      noun: "invite link",
    }}
    onClose={onClose}
  />
);
