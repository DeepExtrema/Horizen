import type { Action, Approval, PolicyResult, Tool } from "../../../../packages/contracts/src/index.js";
import { canApprove } from "./canApprove.js";

export interface ExecutionContext {
  requesterRoles: string[];
  oauthTools: Tool[];
  approvals: Approval[];
}

export function canExecute(action: Action, context: ExecutionContext): PolicyResult {
  if (action.tool === "codex" && !context.requesterRoles.includes("engineer")) {
    return { allowed: false, reason: "missing_engineer_role" };
  }

  if (action.tool === "dashboard_control" && !context.requesterRoles.includes("admin")) {
    return { allowed: false, reason: "missing_admin_role" };
  }

  if ((action.tool === "google_calendar" || action.tool === "google_drive") && action.risk !== "read") {
    if (!context.oauthTools.includes(action.tool)) {
      return { allowed: false, reason: "missing_oauth_grant" };
    }
  }

  if (action.risk === "medium" || action.risk === "high") {
    const validApproval = context.approvals.some((approval) => {
      if (approval.actionId !== action.id || approval.status !== "approved") {
        return false;
      }
      return canApprove({ id: approval.approverId, roles: approval.approverRoles }, action).allowed;
    });

    if (!validApproval) {
      return { allowed: false, reason: "missing_approval" };
    }
  }

  return { allowed: true };
}
