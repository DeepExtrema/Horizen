import type { Action, PolicyResult, Principal } from "../../../../packages/contracts/src/index.js";

export function canApprove(user: Principal, action: Action): PolicyResult {
  if (user.id === action.requesterId) {
    return { allowed: false, reason: "requester_cannot_approve_own_action" };
  }

  if (action.risk === "read" || action.risk === "low") {
    return { allowed: false, reason: "approval_not_required" };
  }

  if (action.risk === "medium") {
    return hasAnyRole(user.roles, ["ops", "admin"])
      ? { allowed: true }
      : { allowed: false, reason: "missing_ops_role" };
  }

  return user.roles.includes("admin") ? { allowed: true } : { allowed: false, reason: "missing_admin_role" };
}

function hasAnyRole(actual: string[], expected: string[]): boolean {
  return expected.some((role) => actual.includes(role));
}
