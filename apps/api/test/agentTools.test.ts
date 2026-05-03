import { describe, expect, test } from "vitest";
import { buildAgentActionTool, proposeActionFromModel } from "../src/agent/tools.js";

describe("policy-constrained agent tools", () => {
  test("exposes only strict action proposal tools to the model", () => {
    const tool = buildAgentActionTool();

    expect(tool.function.name).toBe("propose_action");
    expect(tool.function.strict).toBe(true);
    expect(tool.function.parameters.additionalProperties).toBe(false);
  });

  test("recomputes risk for model-proposed actions", () => {
    const action = proposeActionFromModel({
      id: "act_1",
      guildId: "guild_1",
      requesterId: "user_1",
      tool: "codex",
      kind: "run_codex",
      risk: "read",
      subject: { repo: "org/repo", prompt: "fix" },
      idempotencyKey: "guild_1:codex:1"
    });

    expect(action.risk).toBe("high");
  });
});
