# Incident Response Runbook

## Failed Calendar Write

1. Search `provider_executions` by `action_id`.
2. If the provider created the event, store the provider event ID and mark the action succeeded.
3. If provider state is unknown, read back using the deterministic event ID.
4. Retry from `outbox_events` only when the idempotency key is unchanged.

## Policy Rollback

1. Propose a `dashboard_control/change_policy` action.
2. Require admin approval from someone other than the requester.
3. Activate the previous policy version and record audit events.
