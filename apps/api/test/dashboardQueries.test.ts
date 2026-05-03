import { describe, expect, test } from "vitest";
import { createAction } from "../../../packages/contracts/src/index.js";
import { InMemoryActionStore } from "../src/actions/inMemoryActionStore.js";
import { getApprovalQueue } from "../src/dashboard/dashboardQueries.js";

describe("dashboard query permissions", () => {
  test("shows role-filtered pending approvals without bypassing action policy", async () => {
    const store = new InMemoryActionStore();
    const medium = createAction({
      id: "act_calendar",
      guildId: "guild_1",
      requesterId: "member",
      tool: "google_calendar",
      kind: "create_event",
      risk: "read",
      subject: {},
      idempotencyKey: "guild_1:calendar"
    });
    const high = createAction({
      id: "act_codex",
      guildId: "guild_1",
      requesterId: "engineer",
      tool: "codex",
      kind: "run_codex",
      risk: "read",
      subject: { repo: "org/repo" },
      idempotencyKey: "guild_1:codex"
    });
    await store.saveAction(medium);
    await store.saveAction(high);

    expect(getApprovalQueue(store, { id: "ops", roles: ["ops"] }).map((action) => action.id)).toEqual([
      "act_calendar"
    ]);
    expect(getApprovalQueue(store, { id: "admin", roles: ["admin"] }).map((action) => action.id)).toEqual([
      "act_calendar",
      "act_codex"
    ]);
  });
});
