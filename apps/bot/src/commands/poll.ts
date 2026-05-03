import { createAction } from "../../../../packages/contracts/src/index.js";
import { stableActionId, slug } from "./schedule.js";

export interface PollCommandInput {
  guildId: string;
  requesterId: string;
  title: string;
  options: string[];
}

export function buildPollAction(input: PollCommandInput) {
  if (input.options.length < 2) {
    throw new Error("poll_requires_two_options");
  }
  return createAction({
    id: stableActionId("poll", input.guildId, input.requesterId, input.title),
    guildId: input.guildId,
    requesterId: input.requesterId,
    tool: "discord",
    kind: "create_poll",
    risk: "read",
    subject: {
      title: input.title,
      options: input.options
    },
    idempotencyKey: `${input.guildId}:poll:${slug(input.title)}`
  });
}
