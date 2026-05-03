import type { Action, Approval, Tool } from "../../../../packages/contracts/src/index.js";

export type AuditEventType =
  | "action_requested"
  | "approval_recorded"
  | "execution_started"
  | "execution_succeeded"
  | "execution_failed";

export interface AuditEvent {
  id: string;
  actionId: string;
  actorId: string;
  eventType: AuditEventType;
  result: "accepted" | "started" | "succeeded" | "failed";
  metadata: Record<string, unknown>;
  previousHash: string | null;
  eventHash: string;
  createdAt: Date;
}

export interface OutboxEvent {
  id: string;
  actionId: string;
  provider: Tool;
  payload: Action;
  status: "pending" | "processing" | "succeeded" | "failed";
  attempts: number;
  nextAttemptAt: Date;
  lockedAt: Date | null;
  createdAt: Date;
}

export interface ActionStore {
  actions: Map<string, Action>;
  approvals: Approval[];
  auditEvents: AuditEvent[];
  outboxEvents: OutboxEvent[];
  saveAction(action: Action): Promise<void>;
  getAction(id: string): Promise<Action | undefined>;
  saveApproval(approval: Approval): Promise<void>;
  getApprovals(actionId: string): Promise<Approval[]>;
  appendAudit(event: Omit<AuditEvent, "id" | "previousHash" | "eventHash" | "createdAt">): Promise<AuditEvent>;
  enqueueOutbox(action: Action): Promise<OutboxEvent>;
}
