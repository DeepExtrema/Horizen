import type { Action, ActionInput, RiskLevel, Tool } from "./types.js";

export interface RiskInput {
  tool: Tool;
  kind: string;
  subject: Record<string, unknown>;
}

const readKinds = new Set([
  "summarize_thread",
  "drive_search_metadata",
  "route_lookup",
  "place_lookup",
  "list_upcoming_meetings"
]);

const lowRiskKinds = new Set([
  "create_note",
  "create_draft_agenda",
  "post_bot_response",
  "create_poll"
]);

const mediumRiskKinds = new Set([
  "create_event",
  "update_meeting_agenda_doc",
  "create_thread",
  "notify_attendees",
  "attach_drive_doc",
  "create_doc",
  "create_issue"
]);

const highRiskKinds = new Set([
  "delete_event",
  "move_event",
  "invite_external_guest",
  "modify_drive_permissions",
  "run_codex",
  "create_pr",
  "schedule_external_meeting",
  "change_policy",
  "change_role_mapping",
  "change_audit_retention",
  "rotate_shared_credentials"
]);

export function classifyRisk(input: RiskInput): RiskLevel {
  if (input.tool === "google_maps") {
    return "read";
  }

  if (input.tool === "codex") {
    return "high";
  }

  if (input.tool === "dashboard_control") {
    return "high";
  }

  if (input.tool === "google_calendar" && hasExternalGuests(input.subject)) {
    return "high";
  }

  if (highRiskKinds.has(input.kind)) {
    return "high";
  }

  if (mediumRiskKinds.has(input.kind)) {
    return "medium";
  }

  if (lowRiskKinds.has(input.kind)) {
    return "low";
  }

  if (readKinds.has(input.kind)) {
    return "read";
  }

  if (input.tool === "google_drive" || input.tool === "google_calendar" || input.tool === "github") {
    return "medium";
  }

  if (input.tool === "discord") {
    return "low";
  }

  throw new Error(`unsupported_action_kind:${input.tool}:${input.kind}`);
}

export function createAction(input: ActionInput): Action {
  return {
    ...input,
    risk: classifyRisk(input)
  };
}

function hasExternalGuests(subject: Record<string, unknown>): boolean {
  const guests = subject["externalGuests"];
  return Array.isArray(guests) && guests.length > 0;
}
