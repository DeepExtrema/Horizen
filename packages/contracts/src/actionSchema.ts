import { riskLevels, tools } from "./types.js";

export const actionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["id", "guildId", "requesterId", "tool", "kind", "risk", "subject", "idempotencyKey"],
  properties: {
    id: { type: "string", minLength: 1 },
    guildId: { type: "string", minLength: 1 },
    requesterId: { type: "string", minLength: 1 },
    tool: { type: "string", enum: tools },
    kind: { type: "string", minLength: 1 },
    risk: { type: "string", enum: riskLevels },
    subject: { type: "object", additionalProperties: true },
    idempotencyKey: { type: "string", minLength: 1 }
  }
} as const;
