# Discord AI Operating System

Policy-first implementation of an AI-operated Discord workspace layer.

The current slice implements the corrected foundation from the design review:

- TLA+ policy model skeleton in `spec/`
- strict typed action contracts in `packages/contracts`
- deterministic risk classification
- policy approval and execution gates
- in-memory action store with audit hash chain and outbox events
- Fastify policy API health/action/approval slice
- Discord command adapters and Ed25519 interaction signature validation
- Google Calendar/Drive/Routes safety request builders
- permission-filtered retrieval helpers
- Codex launch guard for documented routes only
- Postgres schema for actions, approvals, audit, outbox, OAuth, and retrieval documents

## Commands

```powershell
npm install
npm test
npm run typecheck
npm run check
```

## TLA+

Install Java plus `tla2tools.jar`, then run:

```powershell
java -cp tla2tools.jar tlc2.TLC -config spec/DiscordOpsOS.cfg spec/DiscordOpsOS.tla
java -cp tla2tools.jar tlc2.TLC -config spec/DiscordOpsOSUnsafe.cfg spec/DiscordOpsOSUnsafe.tla
```

The unsafe model is intentionally expected to fail the `Safety` invariant.
