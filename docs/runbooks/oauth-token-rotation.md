# OAuth Token Rotation Runbook

1. Mark the affected `oauth_connections` row as `revoked`.
2. Pause writes for the affected provider and guild.
3. Reconnect the provider through the dashboard OAuth flow.
4. Verify required scopes are present before resuming writes.
5. Resume only after a read probe and one approved test write succeeds.
