import { describe, expect, test } from "vitest";
import { filterRetrievalCandidates } from "../src/agent/retrieval.js";

describe("permission-filtered retrieval", () => {
  test("never returns documents outside requester guild/channel/drive ACL", () => {
    const results = filterRetrievalCandidates(
      [
        { id: "doc_1", guildId: "guild_1", channelId: "chan_1", driveAclHash: "drive_a", score: 0.92 },
        { id: "doc_2", guildId: "guild_2", channelId: "chan_1", driveAclHash: "drive_a", score: 0.99 },
        { id: "doc_3", guildId: "guild_1", channelId: "private", driveAclHash: "drive_a", score: 0.98 },
        { id: "doc_4", guildId: "guild_1", channelId: "chan_1", driveAclHash: "drive_b", score: 0.97 }
      ],
      {
        guildId: "guild_1",
        channelIds: ["chan_1"],
        driveAclHashes: ["drive_a"]
      }
    );

    expect(results.map((doc) => doc.id)).toEqual(["doc_1"]);
  });
});
