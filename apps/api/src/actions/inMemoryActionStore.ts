import { createHash } from "node:crypto";
import type { Action } from "../../../../packages/contracts/src/index.js";
import type { ActionStore, AuditEvent, OutboxEvent } from "./types.js";
import type { Approval } from "../../../../packages/contracts/src/index.js";

export class InMemoryActionStore implements ActionStore {
  readonly actions = new Map<string, Action>();
  readonly approvals: Approval[] = [];
  readonly auditEvents: AuditEvent[] = [];
  readonly outboxEvents: OutboxEvent[] = [];

  async saveAction(action: Action): Promise<void> {
    const duplicate = [...this.actions.values()].find(
      (existing) => existing.guildId === action.guildId && existing.idempotencyKey === action.idempotencyKey
    );
    if (duplicate && duplicate.id !== action.id) {
      throw new Error("duplicate_idempotency_key");
    }
    this.actions.set(action.id, action);
  }

  async getAction(id: string): Promise<Action | undefined> {
    return this.actions.get(id);
  }

  async saveApproval(approval: Approval): Promise<void> {
    const duplicate = this.approvals.find(
      (existing) => existing.actionId === approval.actionId && existing.approverId === approval.approverId
    );
    if (duplicate) {
      throw new Error("duplicate_approval");
    }
    this.approvals.push(approval);
  }

  async getApprovals(actionId: string): Promise<Approval[]> {
    return this.approvals.filter((approval) => approval.actionId === actionId);
  }

  async appendAudit(event: Omit<AuditEvent, "id" | "previousHash" | "eventHash" | "createdAt">): Promise<AuditEvent> {
    const previousHash = this.auditEvents.at(-1)?.eventHash ?? null;
    const createdAt = new Date();
    const id = `audit_${this.auditEvents.length + 1}`;
    const eventHash = createHash("sha256")
      .update(JSON.stringify({ id, previousHash, createdAt: createdAt.toISOString(), ...event }))
      .digest("hex");
    const auditEvent: AuditEvent = { id, previousHash, eventHash, createdAt, ...event };
    this.auditEvents.push(auditEvent);
    return auditEvent;
  }

  async enqueueOutbox(action: Action): Promise<OutboxEvent> {
    const existing = this.outboxEvents.find(
      (event) => event.payload.guildId === action.guildId && event.payload.idempotencyKey === action.idempotencyKey
    );
    if (existing) {
      return existing;
    }

    const outboxEvent: OutboxEvent = {
      id: `outbox_${this.outboxEvents.length + 1}`,
      actionId: action.id,
      provider: action.tool,
      payload: action,
      status: "pending",
      attempts: 0,
      nextAttemptAt: new Date(),
      lockedAt: null,
      createdAt: new Date()
    };
    this.outboxEvents.push(outboxEvent);
    return outboxEvent;
  }
}
