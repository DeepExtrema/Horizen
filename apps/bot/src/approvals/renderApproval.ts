import type { Action } from "../../../../packages/contracts/src/index.js";

export interface ApprovalRender {
  actionId: string;
  required: boolean;
  buttons: Array<{ customId: string; label: string; style: "success" | "danger" }>;
}

export function renderApproval(action: Action): ApprovalRender {
  const required = action.risk === "medium" || action.risk === "high";
  return {
    actionId: action.id,
    required,
    buttons: required
      ? [
          { customId: `approve:${action.id}`, label: "Approve", style: "success" },
          { customId: `reject:${action.id}`, label: "Reject", style: "danger" }
        ]
      : []
  };
}
