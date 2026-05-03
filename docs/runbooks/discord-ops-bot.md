# Discord Ops Bot Runbook

## Emergency Pause

1. Use the dashboard emergency pause control for the affected guild, channel, integration, or action risk level.
2. Confirm new actions are rejected or held in `pending`.
3. Confirm audit events still write during the pause.

## Failed Commands

1. Find the `action_id` from logs or the dashboard audit explorer.
2. Check `audit_events` for `action_requested`, `approval_recorded`, and `execution_started`.
3. Check `outbox_events` for retry state and `provider_executions` for provider IDs or errors.

## Suspected Agent Misuse

1. Pause Codex and external write integrations.
2. Export audit events for the affected guild/time window.
3. Review the original prompt, proposed action, computed risk, approver, and provider result.
