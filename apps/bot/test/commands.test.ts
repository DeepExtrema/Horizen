import { describe, expect, test } from "vitest";
import { buildCodexTaskAction, buildNoteAction, buildPollAction, buildScheduleAction } from "../src/commands/index.js";
import { renderApproval } from "../src/approvals/renderApproval.js";
import { routeNote } from "../src/events/threadRouter.js";

describe("Discord command shell adapters", () => {
  test("builds typed backend actions instead of mutating providers directly", () => {
    expect(
      buildScheduleAction({
        guildId: "guild_1",
        requesterId: "user_1",
        title: "Discovery",
        startsAt: "2026-05-06T14:00:00-04:00",
        endsAt: "2026-05-06T14:30:00-04:00",
        attendeeUserIds: ["user_2"],
        externalGuests: []
      }).risk
    ).toBe("medium");

    expect(buildNoteAction({ guildId: "guild_1", requesterId: "user_1", body: "side note" }).risk).toBe("low");
    expect(buildPollAction({ guildId: "guild_1", requesterId: "user_1", title: "Pick", options: ["A", "B"] }).risk).toBe(
      "low"
    );
    expect(
      buildCodexTaskAction({ guildId: "guild_1", requesterId: "user_1", repo: "org/repo", prompt: "build importer" }).risk
    ).toBe("high");
  });

  test("renders approval controls only for medium and high risk actions", () => {
    const action = buildCodexTaskAction({
      guildId: "guild_1",
      requesterId: "user_1",
      repo: "org/repo",
      prompt: "build importer"
    });

    expect(renderApproval(action)).toEqual({
      actionId: action.id,
      required: true,
      buttons: [
        { customId: `approve:${action.id}`, label: "Approve", style: "success" },
        { customId: `reject:${action.id}`, label: "Reject", style: "danger" }
      ]
    });
    expect(renderApproval(buildNoteAction({ guildId: "guild_1", requesterId: "user_1", body: "note" })).required).toBe(
      false
    );
  });

  test("routes notes only through declared routing policy", () => {
    expect(routeNote("side_note", [{ noteKind: "side_note", targetChannelId: "side-notes" }])).toBe("side-notes");
    expect(() => routeNote("decision", [{ noteKind: "side_note", targetChannelId: "side-notes" }])).toThrow(
      "route_not_allowed"
    );
  });
});
