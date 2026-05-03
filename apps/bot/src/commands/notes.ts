import { createAction } from "../../../../packages/contracts/src/index.js";
import { stableActionId } from "./schedule.js";

export interface NoteCommandInput {
  guildId: string;
  requesterId: string;
  body: string;
}

export function buildNoteAction(input: NoteCommandInput) {
  return createAction({
    id: stableActionId("note", input.guildId, input.requesterId, input.body),
    guildId: input.guildId,
    requesterId: input.requesterId,
    tool: "discord",
    kind: "create_note",
    risk: "read",
    subject: {
      body: input.body,
      noteKind: "side_note"
    },
    idempotencyKey: `${input.guildId}:note:${stableActionId("note-key", input.body)}`
  });
}
