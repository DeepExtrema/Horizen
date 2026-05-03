import type { Action } from "../../../../../packages/contracts/src/index.js";
import { makeDeterministicCalendarEventId } from "./providerSafety.js";

export interface CalendarCreateRequest {
  calendarId: "primary";
  event: {
    id: string;
    summary: string;
    start: { dateTime: string };
    end: { dateTime: string };
    attendees: Array<{ email: string }>;
  };
}

export function buildCalendarCreateRequest(action: Action): CalendarCreateRequest {
  if (action.tool !== "google_calendar" || action.kind !== "create_event") {
    throw new Error("not_calendar_create_action");
  }
  return {
    calendarId: "primary",
    event: {
      id: makeDeterministicCalendarEventId(action.idempotencyKey),
      summary: readString(action.subject, "title"),
      start: { dateTime: readString(action.subject, "startsAt") },
      end: { dateTime: readString(action.subject, "endsAt") },
      attendees: readStringArray(action.subject, "attendeeEmails").map((email) => ({ email }))
    }
  };
}

function readString(subject: Record<string, unknown>, key: string): string {
  const value = subject[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`missing_calendar_${key}`);
  }
  return value;
}

function readStringArray(subject: Record<string, unknown>, key: string): string[] {
  const value = subject[key];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
    throw new Error(`invalid_calendar_${key}`);
  }
  return value;
}
