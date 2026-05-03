import { createAction } from "../../../../packages/contracts/src/index.js";
import { stableActionId } from "./schedule.js";

export interface CodexTaskCommandInput {
  guildId: string;
  requesterId: string;
  repo: string;
  prompt: string;
}

export function buildCodexTaskAction(input: CodexTaskCommandInput) {
  return createAction({
    id: stableActionId("codex", input.guildId, input.requesterId, input.repo, input.prompt),
    guildId: input.guildId,
    requesterId: input.requesterId,
    tool: "codex",
    kind: "run_codex",
    risk: "read",
    subject: {
      repo: input.repo,
      prompt: input.prompt
    },
    idempotencyKey: `${input.guildId}:codex:${input.repo}:${stableActionId("prompt", input.prompt)}`
  });
}
