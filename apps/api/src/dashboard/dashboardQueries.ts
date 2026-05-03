import type { Principal } from "../../../../packages/contracts/src/index.js";
import { canApprove } from "../policy/canApprove.js";
import type { ActionStore } from "../actions/types.js";

export function getApprovalQueue(store: ActionStore, viewer: Principal) {
  return [...store.actions.values()].filter((action) => {
    if (action.risk !== "medium" && action.risk !== "high") {
      return false;
    }
    const alreadyApproved = store.approvals.some(
      (approval) => approval.actionId === action.id && approval.status === "approved"
    );
    return !alreadyApproved && canApprove(viewer, action).allowed;
  });
}
