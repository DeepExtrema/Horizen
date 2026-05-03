import { describe, expect, test } from "vitest";
import { createAction } from "../../../packages/contracts/src/index.js";
import { ActionExecutor } from "../src/actions/actionExecutor.js";
import { InMemoryActionStore } from "../src/actions/inMemoryActionStore.js";

describe("policy-gated action executor", () => {
  test("records request, approval, audit start, and outbox before provider execution", async () => {
    const store = new InMemoryActionStore();
    const executor = new ActionExecutor(store);
    const action = createAction({
      id: "act_calendar",
      guildId: "guild_1",
      requesterId: "requester",
      tool: "google_calendar",
      kind: "create_event",
      risk: "read",
      subject: { title: "Discovery", startsAt: "2026-05-06T14:00:00-04:00" },
      idempotencyKey: "guild_1:create_event:discovery"
    });

    await executor.requestAction(action);
    await executor.approveAction("act_calendar", { id: "ops", roles: ["ops"] });
    const result = await executor.enqueueExecutableAction("act_calendar", {
      requesterRoles: [],
      oauthTools: ["google_calendar"]
    });

    expect(result).toEqual({ enqueued: true, outboxEventId: "outbox_1" });
    expect(store.auditEvents.map((event) => event.eventType)).toEqual([
      "action_requested",
      "approval_recorded",
      "execution_started"
    ]);
    expect(store.outboxEvents[0]).toMatchObject({
      actionId: "act_calendar",
      provider: "google_calendar",
      status: "pending"
    });
  });

  test("does not enqueue a high-risk action without a valid independent approval", async () => {
    const store = new InMemoryActionStore();
    const executor = new ActionExecutor(store);
    const action = createAction({
      id: "act_codex",
      guildId: "guild_1",
      requesterId: "engineer",
      tool: "codex",
      kind: "run_codex",
      risk: "read",
      subject: { repo: "org/repo" },
      idempotencyKey: "guild_1:codex:1"
    });

    await executor.requestAction(action);

    await expect(
      executor.enqueueExecutableAction("act_codex", {
        requesterRoles: ["engineer"],
        oauthTools: []
      })
    ).rejects.toThrow("missing_approval");
    expect(store.outboxEvents).toHaveLength(0);
  });

  test("reuses action idempotency keys instead of creating duplicate outbox events", async () => {
    const store = new InMemoryActionStore();
    const executor = new ActionExecutor(store);
    const action = createAction({
      id: "act_note",
      guildId: "guild_1",
      requesterId: "member",
      tool: "discord",
      kind: "create_note",
      risk: "read",
      subject: { body: "side note" },
      idempotencyKey: "guild_1:note:side-note"
    });

    await executor.requestAction(action);
    await executor.enqueueExecutableAction("act_note", {
      requesterRoles: ["member"],
      oauthTools: []
    });
    await executor.enqueueExecutableAction("act_note", {
      requesterRoles: ["member"],
      oauthTools: []
    });

    expect(store.outboxEvents).toHaveLength(1);
  });
});
