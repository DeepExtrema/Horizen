import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, test } from "vitest";
import { verifyDiscordRequest } from "../src/security/verifyDiscordRequest.js";

describe("Discord interaction signature validation", () => {
  test("accepts a valid Ed25519 signature over timestamp plus body", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const spki = publicKey.export({ type: "spki", format: "der" });
    const rawPublicKeyHex = spki.subarray(-32).toString("hex");
    const timestamp = "1777777777";
    const body = Buffer.from('{"type":1}');
    const message = Buffer.concat([Buffer.from(timestamp), body]);
    const signature = sign(null, message, privateKey).toString("hex");

    expect(
      verifyDiscordRequest({
        publicKeyHex: rawPublicKeyHex,
        signatureHex: signature,
        timestamp,
        body
      })
    ).toBe(true);
  });

  test("rejects invalid or missing signatures", () => {
    expect(
      verifyDiscordRequest({
        publicKeyHex: "00".repeat(32),
        signatureHex: "00".repeat(64),
        timestamp: "1777777777",
        body: Buffer.from("{}")
      })
    ).toBe(false);
    expect(
      verifyDiscordRequest({
        publicKeyHex: "00".repeat(32),
        signatureHex: "",
        timestamp: "1777777777",
        body: Buffer.from("{}")
      })
    ).toBe(false);
  });
});
