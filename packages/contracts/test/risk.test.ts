import { describe, expect, test } from "vitest";
import {
  actionJsonSchema,
  classifyRisk,
  createAction,
  riskLevels,
  tools
} from "../src/index.js";

describe("deterministic action risk policy", () => {
  test("classifies provider actions without trusting model supplied risk", () => {
    expect(classifyRisk({ tool: "google_calendar", kind: "create_event", subject: {} })).toBe("medium");
    expect(classifyRisk({ tool: "google_calendar", kind: "invite_external_guest", subject: {} })).toBe("high");
    expect(classifyRisk({ tool: "codex", kind: "run_codex", subject: {} })).toBe("high");
    expect(classifyRisk({ tool: "google_maps", kind: "route_lookup", subject: {} })).toBe("read");
    expect(classifyRisk({ tool: "discord", kind: "create_note", subject: {} })).toBe("low");
  });

  test("createAction overwrites an incorrect supplied risk with computed risk", () => {
    const action = createAction({
      id: "act_1",
      guildId: "guild_1",
      requesterId: "user_1",
      tool: "google_calendar",
      kind: "invite_external_guest",
      risk: "read",
      subject: { email: "guest@example.com" },
      idempotencyKey: "guild_1:invite:guest"
    });

    expect(action.risk).toBe("high");
  });

  test("exports a strict JSON schema for model-proposed actions", () => {
    expect(actionJsonSchema.additionalProperties).toBe(false);
    expect(actionJsonSchema.required).toEqual([
      "id",
      "guildId",
      "requesterId",
      "tool",
      "kind",
      "risk",
      "subject",
      "idempotencyKey"
    ]);
    expect(actionJsonSchema.properties.tool.enum).toEqual(tools);
    expect(actionJsonSchema.properties.risk.enum).toEqual(riskLevels);
  });
});
