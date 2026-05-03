import type { Principal, Tool } from "../../../../packages/contracts/src/index.js";
import { canApprove } from "../policy/canApprove.js";
import { canExecute } from "../policy/canExecute.js";
import type { ActionStore } from "./types.js";
import type { Action } from "../../../../packages/contracts/src/index.js";

export class ActionExecutor {
  constructor(private readonly store: ActionStore) {}

  async requestAction(action: Action): Promise<void> {
    await this.store.saveAction(action);
    await this.store.appendAudit({
      actionId: action.id,
      actorId: action.requesterId,
      eventType: "action_requested",
      result: "accepted",
      metadata: {
        risk: action.risk,
        tool: action.tool,
        kind: action.kind,
        idempotencyKey: action.idempotencyKey
      }
    });
  }

  async approveAction(actionId: string, approver: Principal): Promise<void> {
    const action = await this.requireAction(actionId);
    const approval = canApprove(approver, action);
    if (!approval.allowed) {
      throw new Error(approval.reason);
    }
    await this.store.saveApproval({
      actionId,
      approverId: approver.id,
      status: "approved",
      approverRoles: approver.roles
    });
    await this.store.appendAudit({
      actionId,
      actorId: approver.id,
      eventType: "approval_recorded",
      result: "accepted",
      metadata: { roles: approver.roles }
    });
  }

  async enqueueExecutableAction(
    actionId: string,
    context: { requesterRoles: string[]; oauthTools: Tool[] }
  ): Promise<{ enqueued: true; outboxEventId: string }> {
    const action = await this.requireAction(actionId);
    const execution = canExecute(action, {
      ...context,
      approvals: await this.store.getApprovals(actionId)
    });
    if (!execution.allowed) {
      throw new Error(execution.reason);
    }

    const existing = this.store.outboxEvents.find(
      (event) => event.payload.guildId === action.guildId && event.payload.idempotencyKey === action.idempotencyKey
    );
    if (existing) {
      return { enqueued: true, outboxEventId: existing.id };
    }

    await this.store.appendAudit({
      actionId,
      actorId: action.requesterId,
      eventType: "execution_started",
      result: "started",
      metadata: { provider: action.tool }
    });
    const outbox = await this.store.enqueueOutbox(action);
    return { enqueued: true, outboxEventId: outbox.id };
  }

  private async requireAction(actionId: string): Promise<Action> {
    const action = await this.store.getAction(actionId);
    if (!action) {
      throw new Error("action_not_found");
    }
    return action;
  }
}
