import { describe, expect, test } from "vitest";
import { createAction } from "../../../packages/contracts/src/index.js";
import { canApprove } from "../src/policy/canApprove.js";
import { canExecute } from "../src/policy/canExecute.js";

const calendarAction = createAction({
  id: "act_calendar",
  guildId: "guild_1",
  requesterId: "requester",
  tool: "google_calendar",
  kind: "create_event",
  risk: "read",
  subject: {},
  idempotencyKey: "guild_1:create_event:1"
});

const codexAction = createAction({
  id: "act_codex",
  guildId: "guild_1",
  requesterId: "engineer",
  tool: "codex",
  kind: "run_codex",
  risk: "read",
  subject: { repo: "org/repo", prompt: "open a PR" },
  idempotencyKey: "guild_1:codex:1"
});

describe("policy approval and execution gates", () => {
  test("medium-risk actions can be approved by ops but not by the requester", () => {
    expect(canApprove({ id: "ops", roles: ["ops"] }, calendarAction)).toEqual({ allowed: true });
    expect(canApprove({ id: "requester", roles: ["ops"] }, calendarAction)).toEqual({
      allowed: false,
      reason: "requester_cannot_approve_own_action"
    });
  });

  test("high-risk Codex actions require engineer requester, admin approval, and no self approval", () => {
    expect(canApprove({ id: "ops", roles: ["ops"] }, codexAction)).toEqual({
      allowed: false,
      reason: "missing_admin_role"
    });
    expect(canApprove({ id: "admin", roles: ["admin"] }, codexAction)).toEqual({ allowed: true });
    expect(
      canExecute(codexAction, {
        requesterRoles: ["engineer"],
        oauthTools: [],
        approvals: [{ actionId: "act_codex", approverId: "admin", status: "approved", approverRoles: ["admin"] }]
      })
    ).toEqual({ allowed: true });
  });

  test("Calendar and Drive writes fail without OAuth grant even after approval", () => {
    expect(
      canExecute(calendarAction, {
        requesterRoles: [],
        oauthTools: [],
        approvals: [{ actionId: "act_calendar", approverId: "ops", status: "approved", approverRoles: ["ops"] }]
      })
    ).toEqual({ allowed: false, reason: "missing_oauth_grant" });
  });
});
