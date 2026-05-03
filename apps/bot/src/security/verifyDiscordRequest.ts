import { createPublicKey, verify } from "node:crypto";

const ed25519SpkiPrefix = Buffer.from("302a300506032b6570032100", "hex");

export interface DiscordSignatureInput {
  publicKeyHex: string;
  signatureHex: string;
  timestamp: string;
  body: Buffer;
}

export function verifyDiscordRequest(input: DiscordSignatureInput): boolean {
  try {
    if (!input.signatureHex || !input.timestamp || input.publicKeyHex.length !== 64) {
      return false;
    }

    const publicKey = createPublicKey({
      key: Buffer.concat([ed25519SpkiPrefix, Buffer.from(input.publicKeyHex, "hex")]),
      format: "der",
      type: "spki"
    });
    const message = Buffer.concat([Buffer.from(input.timestamp), input.body]);
    return verify(null, message, publicKey, Buffer.from(input.signatureHex, "hex"));
  } catch {
    return false;
  }
}
