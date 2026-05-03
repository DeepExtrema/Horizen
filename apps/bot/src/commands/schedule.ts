import { createHash } from "node:crypto";
import { createAction } from "../../../../packages/contracts/src/index.js";

export interface ScheduleCommandInput {
  guildId: string;
  requesterId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  attendeeUserIds: string[];
  externalGuests: string[];
}

export function buildScheduleAction(input: ScheduleCommandInput) {
  return createAction({
    id: stableActionId("schedule", input.guildId, input.requesterId, input.title, input.startsAt),
    guildId: input.guildId,
    requesterId: input.requesterId,
    tool: "google_calendar",
    kind: "create_event",
    risk: "read",
    subject: {
      title: input.title,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      attendeeUserIds: input.attendeeUserIds,
      externalGuests: input.externalGuests
    },
    idempotencyKey: `${input.guildId}:create_event:${slug(input.title)}:${input.startsAt}`
  });
}

export function stableActionId(prefix: string, ...parts: string[]): string {
  return `act_${prefix}_${createHash("sha256").update(parts.join(":")).digest("hex").slice(0, 16)}`;
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
