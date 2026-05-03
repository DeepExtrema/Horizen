# Discord AI Operating System TLA+ First Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an AI-operated Discord workspace layer that manages meetings, polls, Google Calendar, Google Drive, maps-based logistics, notes, reminders, channel/thread routing, and gated Codex/GitHub work.

**Architecture:** Treat Discord as the command shell, a Discord Activity as the embedded planning surface, an admin dashboard as the control plane, and a policy-enforced backend as the only component allowed to mutate external systems. The TLA+ model defines the safety contract first: no privileged write without approval, no cross-boundary data leakage, and every external mutation is auditable.

**Tech Stack:** Discord bot API, Discord Embedded App SDK, TypeScript, Node.js 20+, Fastify with JSON Schema or TypeBox contracts, React/Vite, Postgres, pgvector, Redis/BullMQ Job Schedulers, Google Calendar API, Google Drive API, Google Maps Platform Routes/Places/Maps APIs, OpenAI API typed tool calling, GitHub API plus Codex GitHub Action or Codex Cloud integration, OpenTelemetry.

---

## Product Boundary

This system is for internal startup operations. It should help the team coordinate discovery calls, partner outreach, technical planning, meeting notes, action items, and engineering tasks.

The system is not allowed to become an unbounded autonomous actor. The agent proposes actions; the backend policy layer decides whether the action can execute immediately, requires approval, or must be rejected.

The popup requirement is handled through a Discord Activity. Discord bot modals are suitable for short forms, but maps, calendar grids, route planning, Drive pickers, and meeting workspaces need an embedded web app.

The admin dashboard is the operational control plane. It is used for configuration, approvals, audit review, integration health, role mappings, routing rules, policy versions, and emergency pause controls.

## TLA+ First Design Stance

The formal model should be written before application code. It does not model language quality or UI layout. It models the operational guarantees:

- who can request actions
- which actions require approval
- when Google Calendar, Drive, Discord, Maps, or Codex can be called
- where notes and decisions are logged
- how reminders become due and delivered
- how channel/thread routing is constrained
- how audit logs are attached to every external write

The implementation should be considered correct only if its policy tests and workflow tests preserve the model invariants.

## Formal State Model

### Core Entities

```text
User          A Discord identity mapped to optional Google/GitHub identities.
Role          A Discord role or internal capability role.
Channel       A Discord channel controlled by routing policy.
Thread        A Discord thread linked to a channel and optional meeting/task.
Meeting       A planned or completed team meeting.
Poll          A multi-option decision or availability vote.
Note          A durable note, decision, action item, or side note.
Action        A requested operation the agent or user wants to perform.
Approval      A human approval for a medium-risk or high-risk action.
AuditEvent    Immutable record of an attempted or executed mutation.
Tool          External capability: Calendar, Drive, Maps, Discord, Codex, GitHub.
Activity      Embedded Discord Activity session for rich UI.
Dashboard     Admin control plane for approvals, policy, integrations, audit, and system health.
ControlChange A proposed dashboard-originated policy, integration, or permission change.
```

### Risk Levels

```text
ReadOnly:
  summarize thread, search Drive metadata, calculate routes, list upcoming meetings

LowRiskWrite:
  create internal note, create draft agenda, post bot response, create poll

MediumRiskWrite:
  create calendar event, update meeting agenda doc, create Discord thread,
  notify attendees, attach Drive doc

HighRiskWrite:
  delete or move calendar event, invite external guests, modify Drive permissions,
  run Codex against a repo, create GitHub PR, schedule external meeting,
  change dashboard policy, change role mapping, change audit retention/export settings,
  rotate shared credentials
```

### TLA+ Module Skeleton

This is the first artifact to create as `spec/DiscordOpsOS.tla`.

```tla
--------------------------- MODULE DiscordOpsOS ---------------------------
EXTENDS Naturals, FiniteSets, Sequences

CONSTANTS
  Users, Roles, Channels, Threads, Meetings, Polls, Notes, Actions,
  Tools, Calendar, Drive, Maps, Discord, Codex, GitHub, DashboardControl,
  ReadOnly, LowRiskWrite, MediumRiskWrite, HighRiskWrite,
  AdminRole, OpsRole, EngineerRole, ExternalGuest

VARIABLES
  userRoles,
  channelOfThread,
  routeRules,
  meetings,
  polls,
  notes,
  reminders,
  pendingActions,
  approvals,
  executedActions,
  auditLog,
  auditEnabled,
  oauthGrants,
  activitySessions,
  dashboardSessions,
  controlPlaneChanges,
  driveLinks,
  codexTasks,
  now

vars ==
  << userRoles, channelOfThread, routeRules, meetings, polls, notes,
     reminders, pendingActions, approvals, executedActions, auditLog,
     auditEnabled, oauthGrants, activitySessions, dashboardSessions, controlPlaneChanges,
     driveLinks, codexTasks, now >>

Risk(a) == a.risk
Tool(a) == a.tool
Requester(a) == a.requester
Subject(a) == a.subject

HasRole(u, r) == r \in userRoles[u]

HasOAuth(u, t) ==
  /\ u \in DOMAIN oauthGrants
  /\ t \in oauthGrants[u]

NeedsApproval(a) ==
  Risk(a) \in {MediumRiskWrite, HighRiskWrite}

Approved(a) ==
  \E ap \in approvals :
    /\ ap.action = a
    /\ ap.status = "approved"
    /\ ap.approver # Requester(a)

CanApprove(u, a) ==
  \/ /\ Risk(a) = MediumRiskWrite
     /\ HasRole(u, OpsRole)
  \/ /\ Risk(a) = HighRiskWrite
     /\ HasRole(u, AdminRole)

CanExecute(a) ==
  /\ a \in pendingActions
  /\ IF Tool(a) \in {Calendar, Drive}
        THEN HasOAuth(Requester(a), Tool(a))
        ELSE TRUE
  /\ IF Tool(a) = Codex
        THEN HasRole(Requester(a), EngineerRole)
        ELSE TRUE
  /\ IF NeedsApproval(a)
        THEN Approved(a)
        ELSE TRUE

AuditFor(a) ==
  {ev \in auditLog : ev.action = a}

NoWriteWithoutApproval ==
  \A a \in executedActions :
    NeedsApproval(a) => Approved(a)

NoCalendarOrDriveWriteWithoutOAuth ==
  \A a \in executedActions :
    (Tool(a) \in {Calendar, Drive}) => HasOAuth(Requester(a), Tool(a))

NoCodexWithoutEngineerRoleAndApproval ==
  \A a \in executedActions :
    Tool(a) = Codex =>
      /\ HasRole(Requester(a), EngineerRole)
      /\ Approved(a)

NoDashboardControlWithoutAdminApproval ==
  \A a \in executedActions :
    Tool(a) = DashboardControl =>
      /\ HasRole(Requester(a), AdminRole)
      /\ Approved(a)

EveryExternalMutationAudited ==
  \A a \in executedActions :
    Risk(a) # ReadOnly => Cardinality(AuditFor(a)) >= 1

AuditCannotBeDisabled ==
  auditEnabled = TRUE

ThreadRoutesAreAllowed ==
  \A n \in notes :
    /\ n.thread \in DOMAIN channelOfThread
    /\ << n.kind, channelOfThread[n.thread] >> \in routeRules

PollVotesStayWithinOptions ==
  \A p \in polls :
    \A v \in p.votes :
      v.option \in p.options

NoExternalGuestWithoutHighRiskApproval ==
  \A m \in meetings :
    ExternalGuest \in m.attendeeKinds =>
      \E a \in executedActions :
        /\ a.kind = "InviteExternalGuest"
        /\ a.subject = m
        /\ Risk(a) = HighRiskWrite
        /\ Approved(a)

Safety ==
  /\ NoWriteWithoutApproval
  /\ NoCalendarOrDriveWriteWithoutOAuth
  /\ NoCodexWithoutEngineerRoleAndApproval
  /\ NoDashboardControlWithoutAdminApproval
  /\ EveryExternalMutationAudited
  /\ AuditCannotBeDisabled
  /\ ThreadRoutesAreAllowed
  /\ PollVotesStayWithinOptions
  /\ NoExternalGuestWithoutHighRiskApproval

Init ==
  /\ pendingActions = {}
  /\ approvals = {}
  /\ executedActions = {}
  /\ auditLog = {}
  /\ auditEnabled = TRUE
  /\ activitySessions = {}
  /\ dashboardSessions = {}
  /\ controlPlaneChanges = {}
  /\ codexTasks = {}
  /\ now = 0

RequestAction(a) ==
  /\ a \in Actions
  /\ pendingActions' = pendingActions \cup {a}
  /\ UNCHANGED << userRoles, channelOfThread, routeRules, meetings, polls,
                  notes, reminders, approvals, executedActions, auditLog,
                  auditEnabled, oauthGrants, activitySessions, dashboardSessions,
                  controlPlaneChanges, driveLinks, codexTasks, now >>

ApproveAction(u, a) ==
  /\ a \in pendingActions
  /\ CanApprove(u, a)
  /\ approvals' = approvals \cup {[action |-> a, approver |-> u, status |-> "approved"]}
  /\ UNCHANGED << userRoles, channelOfThread, routeRules, meetings, polls,
                  notes, reminders, pendingActions, executedActions, auditLog,
                  auditEnabled, oauthGrants, activitySessions, dashboardSessions,
                  controlPlaneChanges, driveLinks, codexTasks, now >>

ExecuteAction(a) ==
  /\ CanExecute(a)
  /\ executedActions' = executedActions \cup {a}
  /\ pendingActions' = pendingActions \ {a}
  /\ auditLog' = auditLog \cup {[action |-> a, at |-> now, result |-> "executed"]}
  /\ UNCHANGED << userRoles, channelOfThread, routeRules, meetings, polls,
                  notes, reminders, approvals, auditEnabled, oauthGrants,
                  activitySessions, dashboardSessions, controlPlaneChanges, driveLinks,
                  codexTasks, now >>

Tick ==
  /\ now' = now + 1
  /\ UNCHANGED << userRoles, channelOfThread, routeRules, meetings, polls,
                  notes, reminders, pendingActions, approvals, executedActions,
                  auditLog, auditEnabled, oauthGrants, activitySessions, dashboardSessions,
                  controlPlaneChanges, driveLinks, codexTasks >>

Next ==
  \/ \E a \in Actions : RequestAction(a)
  \/ \E u \in Users, a \in Actions : ApproveAction(u, a)
  \/ \E a \in Actions : ExecuteAction(a)
  \/ Tick

Spec == Init /\ [][Next]_vars

THEOREM Spec => []Safety
=============================================================================
```

### Model Checking Configuration

Create `spec/DiscordOpsOS.cfg` with finite constants for TLC:

```text
SPECIFICATION Spec

CONSTANTS
  Users = {u1, u2, admin}
  Roles = {ops, engineer, adminRole}
  Channels = {general, meetings, decisions, engineering, sideNotes}
  Threads = {t1, t2}
  Meetings = {m1, m2}
  Polls = {p1}
  Notes = {n1, n2}
  Actions = {aRead, aNote, aCalendar, aInvite, aCodex, aDashboardPolicy}
  Tools = {calendarTool, driveTool, mapsTool, discordTool, codexTool, githubTool, dashboardTool}
  Calendar = calendarTool
  Drive = driveTool
  Maps = mapsTool
  Discord = discordTool
  Codex = codexTool
  GitHub = githubTool
  DashboardControl = dashboardTool
  ReadOnly = readOnly
  LowRiskWrite = lowRiskWrite
  MediumRiskWrite = mediumRiskWrite
  HighRiskWrite = highRiskWrite
  AdminRole = adminRole
  OpsRole = ops
  EngineerRole = engineer
  ExternalGuest = externalGuest

INVARIANT Safety
```

### Properties That Drive Architecture

| TLA+ property | Architectural consequence |
|---|---|
| `NoWriteWithoutApproval` | Agent cannot call Google, Discord mutation, GitHub, or Codex directly. It must submit proposed actions to the backend. |
| `NoCalendarOrDriveWriteWithoutOAuth` | OAuth grants live in a token vault and are checked by the backend before execution. |
| `EveryExternalMutationAudited` | All write APIs use an action executor that writes audit events in the same transaction. |
| `ThreadRoutesAreAllowed` | Channel/thread routing is declarative policy, not free-form LLM behavior. |
| `PollVotesStayWithinOptions` | Poll voting is stored as structured data, not parsed from chat text. |
| `NoExternalGuestWithoutHighRiskApproval` | Inviting external people is always a high-risk action with admin approval. |
| Codex approval invariant | Codex runs only through GitHub issue/PR flow or sandboxed local task flow with human approval. |
| `NoDashboardControlWithoutAdminApproval` | Dashboard control-plane changes use the same approval engine and cannot silently alter policy, roles, integrations, or audit settings. |
| `AuditCannotBeDisabled` | Emergency controls can pause the agent or integrations, but they cannot turn off audit capture. |

## Service Architecture

```mermaid
flowchart TD
  U["Discord users"] --> BOT["Discord Bot Service"]
  BOT --> POL["Policy + Action API"]
  BOT --> ACT["Discord Activity Web App"]
  ADM["Admin Dashboard / Control Plane"] --> POL
  ACT --> POL

  POL --> AGENT["Agent Orchestrator"]
  AGENT --> POL

  POL --> DB["Postgres + pgvector"]
  POL --> Q["Redis/BullMQ Job Schedulers"]
  POL --> VAULT["Token Vault"]
  POL --> AUDIT["Audit Log"]

  POL --> GCAL["Google Calendar API"]
  POL --> GDRIVE["Google Drive/Docs API"]
  POL --> GMAPS["Google Maps Platform"]
  POL --> GH["GitHub API"]
  POL --> CODEX["Codex Bridge"]

  Q --> BOT
  Q --> POL
```

### Discord Bot Service

Responsibilities:

- slash commands: `/schedule`, `/poll`, `/notes`, `/log`, `/upcoming`, `/drive-search`, `/codex-task`
- Discord event ingestion for selected channels and threads
- Discord-native buttons/selects for approvals
- Discord Activity launch for rich calendar/maps/meeting planning
- role mapping from Discord roles to internal capabilities
- posting reminders and summaries to the correct channel/thread

The bot should never hold Google tokens, Codex credentials, or write directly to external tools except Discord messages needed to render the interaction.

### Discord Activity Web App

Responsibilities:

- show calendar grid and attendee availability
- show Google Maps route/place planning
- show meeting agenda, notes, logistics checklist, Drive artifacts
- collect structured form inputs for meeting plans
- submit proposed actions to the Policy + Action API

This is the "popup window" surface. It should use Discord Embedded App SDK, not a bot modal, for maps and calendar planning.

### Admin Dashboard / Control Plane

Responsibilities:

- show live system status: bot connection, scheduler health, Google API health, Codex/GitHub bridge health, failed jobs
- review pending approvals across Discord, Calendar, Drive, GitHub, Codex, and dashboard-originated control changes
- configure channel and thread routing rules for notes, decisions, action items, risks, and meeting logs
- manage role mappings between Discord roles and internal capabilities
- manage integration status, OAuth connection health, token expiry warnings, and reconnect flows
- inspect audit logs by user, tool, action kind, risk level, approver, result, and time range
- pause or resume agent autonomy per guild, channel, integration, or action category
- configure agent policy: enabled tools, model provider, retrieval scope, memory indexing rules, and approval thresholds
- view meeting operations: upcoming meetings, unassigned action items, stale polls, missing agendas, and post-meeting follow-ups

Dashboard writes must go through the Policy + Action API. Read-only views can be served directly by backend query endpoints, but any change to routing rules, role mappings, integration state, memory indexing, approval thresholds, or emergency pause state is a `DashboardControl` action and requires admin approval plus an audit event.

### Policy + Action API

Responsibilities:

- canonical action schema
- risk classification
- approval state machine
- OAuth scope checks
- Discord role/capability checks
- audit log creation
- idempotency keys for external writes
- tool execution after policy approval

This is the trust boundary. The LLM, Hermes, OpenClaw, or any future agent runtime only gets typed tools exposed by this API.

### Agent Orchestrator

Responsibilities:

- parse natural language requests
- summarize threads and meetings
- draft agendas and logistics plans
- propose structured actions
- classify notes as decision, action item, side note, risk, or follow-up
- ask clarifying questions when state is insufficient
- use retrieval over approved internal context

Recommended first implementation: custom orchestrator using OpenAI API and typed tool calls. Hermes can be plugged in as the agent runtime if its memory/scheduling stack is useful. OpenClaw should only be used behind the same policy API and should not receive shell or file-system powers by default.

### Scheduler

Responsibilities:

- upcoming meeting reminders
- poll deadline reminders
- recurring syncs from Google Calendar
- stale action item nudges
- pre-meeting agenda preparation
- post-meeting note follow-up

All scheduled jobs should execute by creating or resuming typed actions. The scheduler should not bypass policy.

### Codex/GitHub Bridge

Responsibilities:

- create GitHub issues from approved Discord requests
- launch Codex against a repo only after approval
- post PR summaries back to the correct Discord thread
- keep an audit trail of prompt, repo, branch, PR, and approver

Direct chat-to-code execution is not allowed. The bridge should prefer GitHub issue/PR workflows over local shell execution.

## Data Model

Core tables:

```text
users(id, discord_user_id, display_name, created_at)
roles(id, name)
user_roles(user_id, role_id, guild_id)

guilds(id, discord_guild_id, name)
channels(id, guild_id, discord_channel_id, purpose, created_at)
threads(id, channel_id, discord_thread_id, linked_entity_type, linked_entity_id)
route_rules(id, guild_id, note_kind, target_channel_id, requires_approval)

meetings(id, guild_id, title, status, starts_at, ends_at, location_kind, location_value, created_by)
meeting_participants(id, meeting_id, user_id, attendee_kind, rsvp_status)
meeting_artifacts(id, meeting_id, artifact_type, external_url, provider)

polls(id, guild_id, title, status, closes_at, created_by, linked_thread_id)
poll_options(id, poll_id, label, metadata_json)
poll_votes(id, poll_id, option_id, user_id, weight, created_at)

notes(id, guild_id, thread_id, author_id, kind, body, source_message_id, visibility, created_at)
action_items(id, guild_id, note_id, owner_id, status, due_at)

actions(id, guild_id, requester_id, tool, kind, risk, status, subject_json, idempotency_key, created_at)
approvals(id, action_id, approver_id, status, created_at)
audit_events(id, action_id, actor_id, event_type, result, metadata_json, created_at)

oauth_connections(id, user_id, provider, scopes, encrypted_token_ref, status, created_at)
activity_sessions(id, guild_id, channel_id, thread_id, launched_by, status, state_json, created_at)
dashboard_sessions(id, guild_id, user_id, status, last_seen_at, created_at)
policy_versions(id, guild_id, version, config_json, created_by, approved_by, created_at)
integration_status(id, guild_id, provider, status, last_check_at, error_summary, updated_by)
dashboard_saved_views(id, guild_id, owner_id, name, filters_json, created_at)
codex_tasks(id, guild_id, requester_id, repo, issue_url, pr_url, status, approved_by, created_at)
```

The database should enforce uniqueness on Discord snowflake IDs, action idempotency keys, policy version numbers per guild, and one vote per user per poll option set unless the poll explicitly allows weighted or multiple votes.

## Typed Action Schema

Every external mutation should go through the same shape:

```json
{
  "id": "act_01",
  "guildId": "guild_01",
  "requesterId": "user_01",
  "tool": "google_calendar",
  "kind": "create_event",
  "risk": "medium",
  "subject": {
    "title": "Partner discovery prep",
    "startsAt": "2026-05-06T14:00:00-04:00",
    "endsAt": "2026-05-06T14:30:00-04:00",
    "attendeeUserIds": ["user_01", "user_02"],
    "externalGuests": []
  },
  "idempotencyKey": "guild_01:create_event:partner-discovery-prep:2026-05-06T14:00:00-04:00"
}
```

Risk classification must be deterministic code. The agent may suggest a risk level, but the backend computes the final risk level.

## Main Workflows

### Meeting Planning With Maps Popup

```mermaid
sequenceDiagram
  participant User
  participant Bot
  participant Activity
  participant API
  participant Agent
  participant Google

  User->>Bot: /meeting-plan
  Bot->>API: create activity session
  API->>Bot: launch activity token
  Bot->>Activity: launch embedded app
  Activity->>API: request availability and route options
  API->>Google: read calendar and maps data
  Google->>API: availability and logistics data
  Activity->>Agent: ask for agenda/logistics draft
  Agent->>API: propose create_event and create_doc actions
  API->>Bot: request approval if needed
  User->>Bot: approve
  Bot->>API: approve action
  API->>Google: create event and Drive doc
  API->>Bot: post meeting summary to thread
```

Formal requirements:

- calendar write requires OAuth
- external guest invite requires high-risk approval
- maps calls are read-only
- final meeting summary must be posted to the linked meeting thread
- every Google write creates an audit event

### Notes and Channel Routing

User says: "side note: ask Abdul about defect taxonomy datasets."

System behavior:

- agent classifies as `side_note`
- route policy maps `side_note` to the side notes channel or meeting thread side panel
- backend creates a `notes` row
- bot posts the note to the routed place
- if the note contains an owner and due date, backend creates an action item

Formal requirements:

- `ThreadRoutesAreAllowed`
- no note is posted to a channel outside route policy
- editing or deleting logged notes requires approval unless performed by the original author within a short correction window

### Polls

Poll types:

- multi-option decision poll
- availability poll
- ranked preference poll
- anonymous poll
- quorum-gated decision poll

Formal requirements:

- vote option must exist
- poll cannot accept votes after close
- poll result cannot auto-create a meeting unless the resulting calendar action passes policy

### Codex Task

```mermaid
sequenceDiagram
  participant User
  participant Bot
  participant API
  participant GitHub
  participant Codex

  User->>Bot: /codex-task draft outreach CRM importer
  Bot->>API: propose Codex action
  API->>Bot: require engineer/admin approval
  User->>Bot: approve
  API->>GitHub: create issue
  API->>Codex: start sandboxed task
  Codex->>GitHub: open PR
  API->>Bot: post PR summary to engineering thread
```

Formal requirements:

- requester must have engineer role
- high-risk approval required
- repo, branch, prompt, issue URL, PR URL, and approver are audited

### Dashboard Control

Dashboard use cases:

- approve or reject pending Calendar, Drive, Discord, GitHub, Codex, and dashboard policy actions
- change channel routing rules for notes, decisions, risks, and meeting logs
- map Discord roles to internal roles
- pause the agent globally, by channel, by integration, or by action risk level
- reconnect Google, GitHub, or Codex integrations
- inspect failed jobs and replay idempotent actions
- search audit events during incident review

```mermaid
sequenceDiagram
  participant Admin
  participant Dashboard
  participant API
  participant Policy
  participant Audit

  Admin->>Dashboard: change note routing policy
  Dashboard->>API: propose DashboardControl action
  API->>Policy: classify high risk and require approval
  Policy->>Dashboard: show approval request
  Admin->>Dashboard: second admin approves
  Dashboard->>API: approve action
  API->>Audit: write approval and execution events
  API->>Policy: activate new policy version
```

Formal requirements:

- dashboard read views are permission-filtered by role and guild
- dashboard policy changes are `DashboardControl` actions
- dashboard policy changes require admin role plus approval from a different admin
- emergency pause state can disable action execution but cannot disable audit logging
- replaying a failed external write must reuse the original idempotency key or create a new audited action that links to the failed action

## Permission Model

Capability roles:

```text
viewer:
  read summaries, list meetings, vote in polls

member:
  create notes, create polls, request meetings

ops:
  approve medium-risk calendar, Drive, and Discord routing actions

engineer:
  request Codex/GitHub actions

admin:
  approve high-risk external invites, Drive permission changes, Codex runs,
  destructive calendar changes, dashboard control changes, and policy changes
```

OAuth grants are separate from Discord roles. A user with `ops` can approve a calendar action, but the executing identity must still have a valid Google Calendar grant or a configured workspace service account grant.

## Memory and Retrieval

Use three memory layers:

```text
Operational DB:
  source of truth for meetings, notes, polls, action items, approvals, audit

Vector retrieval:
  summaries, past notes, meeting decisions, Drive document embeddings

Agent scratch memory:
  short-lived context for one planning session or Discord Activity session
```

The agent should retrieve only from channels, threads, Drive folders, and meeting artifacts the requester is allowed to access.

## Security and Data Boundary

Default posture:

- raw partner/customer data is not ingested into this system unless explicitly approved
- Google tokens are encrypted and never exposed to the agent
- Drive search results are permission-filtered before reaching the LLM
- every tool call has a typed schema and risk level
- high-risk actions require separate human approval
- all writes are idempotent and audited
- Discord channels can be marked as excluded from indexing
- private meeting notes can be marked as non-retrievable by the LLM

This matches the Parallax/SpaceDroneCo operating principle that sensitive operational data boundaries are part of the product, not an afterthought.

## Target Repository Layout

```text
spec/
  DiscordOpsOS.tla
  DiscordOpsOS.cfg

apps/
  bot/
    src/commands/
    src/events/
    src/approvals/
  api/
    src/actions/
    src/policy/
    src/integrations/google/
    src/integrations/discord/
    src/integrations/github/
    src/integrations/codex/
    src/scheduler/
  activity/
    src/calendar/
    src/maps/
    src/meeting-planner/
    src/drive-picker/
  dashboard/
    src/approvals/
    src/audit/
    src/integrations/
    src/policy/
    src/routing/
    src/system-health/

packages/
  contracts/
    src/actionSchema.ts
    src/risk.ts
  db/
    migrations/
    src/schema.ts
  observability/
```

## Implementation Plan

### Task 1: Formal Spec

**Files:**
- Create: `spec/DiscordOpsOS.tla`
- Create: `spec/DiscordOpsOS.cfg`
- Create: `spec/README.md`

- [ ] Write the TLA+ spec using a TLC-runnable model, not the rough skeleton above. Actions must be records or must use explicit accessor functions such as `ActionRisk(a)`, `ActionTool(a)`, and `ActionRequester(a)`; atomic model values like `aCalendar` do not have `.risk` fields.
- [ ] Encode finite constants in `DiscordOpsOS.cfg`, initialize every variable in `Init`, and add a `TypeOK` invariant before claiming `Safety` holds.
- [ ] Run TLC and verify `Safety` holds.
- [ ] Add one intentionally unsafe transition that executes a high-risk action without approval.
- [ ] Confirm TLC finds the violation.
- [ ] Remove the unsafe transition.
- [ ] Commit: `formalize discord ops safety model`.

### Task 2: Shared Action Contracts

**Files:**
- Create: `packages/contracts/src/actionSchema.ts`
- Create: `packages/contracts/src/risk.ts`
- Create: `packages/contracts/src/index.ts`
- Create: `packages/contracts/test/risk.test.ts`

- [ ] Define the typed action schema matching the JSON shape in this plan.
- [ ] Implement deterministic risk classification.
- [ ] Test that calendar creates are medium risk, external invites are high risk, Codex runs are high risk, maps lookups are read-only, and internal notes are low risk.
- [ ] Commit: `add typed action contracts and risk policy`.

### Task 3: Policy + Approval Engine

**Files:**
- Create: `apps/api/src/policy/canExecute.ts`
- Create: `apps/api/src/policy/canApprove.ts`
- Create: `apps/api/src/actions/actionExecutor.ts`
- Create: `apps/api/test/policy.test.ts`

- [ ] Implement `canApprove(user, action)` from the TLA+ `CanApprove` relation.
- [ ] Implement `canExecute(action)` from the TLA+ `CanExecute` relation.
- [ ] Ensure every non-read action writes an audit event before external execution.
- [ ] Test the invariants from the formal model as property-style unit tests.
- [ ] Commit: `implement policy gated action execution`.

### Task 4: Discord Bot Shell

**Files:**
- Create: `apps/bot/src/commands/schedule.ts`
- Create: `apps/bot/src/commands/poll.ts`
- Create: `apps/bot/src/commands/notes.ts`
- Create: `apps/bot/src/commands/codexTask.ts`
- Create: `apps/bot/src/approvals/renderApproval.ts`
- Create: `apps/bot/src/events/threadRouter.ts`

- [ ] Add slash commands for meeting planning, polls, notes, and Codex task requests.
- [ ] Render approval buttons for medium-risk and high-risk actions.
- [ ] Route bot responses through the backend instead of direct tool mutation.
- [ ] Commit: `add discord command shell`.

### Task 5: Google Integrations

**Files:**
- Create: `apps/api/src/integrations/google/calendarClient.ts`
- Create: `apps/api/src/integrations/google/driveClient.ts`
- Create: `apps/api/src/integrations/google/mapsClient.ts`
- Create: `apps/api/test/googlePolicy.test.ts`

- [ ] Add read-only calendar availability lookup.
- [ ] Add policy-gated calendar event creation.
- [ ] Add Drive search and doc creation.
- [ ] Add Maps place and route lookup.
- [ ] Test that Calendar and Drive writes fail without OAuth, Google-side write access, and audit.
- [ ] Use deterministic Google Calendar event IDs or a provider-specific external ID strategy so retries do not duplicate events.
- [ ] Check Drive `capabilities` before permission changes and serialize concurrent permission updates per file.
- [ ] Use Google Maps Routes API field masks and Places session tokens where applicable.
- [ ] Commit: `add google integrations behind policy`.

### Task 6: Discord Activity Planner

**Files:**
- Create: `apps/activity/src/meeting-planner/MeetingPlanner.tsx`
- Create: `apps/activity/src/calendar/AvailabilityGrid.tsx`
- Create: `apps/activity/src/maps/RoutePlanner.tsx`
- Create: `apps/activity/src/drive-picker/DriveArtifactPicker.tsx`
- Create: `apps/activity/src/api/client.ts`

- [ ] Build the embedded meeting planner Activity.
- [ ] Show attendee availability and maps logistics in the same workspace.
- [ ] Submit proposed meeting actions to the backend.
- [ ] Do not write directly to Google APIs from the browser.
- [ ] Commit: `add embedded meeting planner activity`.

### Task 7: Agent Orchestrator

**Files:**
- Create: `apps/api/src/agent/orchestrator.ts`
- Create: `apps/api/src/agent/tools.ts`
- Create: `apps/api/src/agent/retrieval.ts`
- Create: `apps/api/test/agentTools.test.ts`

- [ ] Expose only typed backend actions to the agent.
- [ ] Use strict tool schemas where supported, with `additionalProperties: false`; the model proposes actions, application code validates and executes them.
- [ ] Add thread summarization, note classification, meeting agenda drafting, and logistics planning.
- [ ] Filter retrieval by user permissions before sending context to the model.
- [ ] Test that the agent cannot call Calendar, Drive, Discord mutation, GitHub, or Codex except by proposing actions.
- [ ] Commit: `add policy constrained agent orchestrator`.

### Task 8: Codex/GitHub Bridge

**Files:**
- Create: `apps/api/src/integrations/github/githubClient.ts`
- Create: `apps/api/src/integrations/codex/codexBridge.ts`
- Create: `apps/api/test/codexPolicy.test.ts`

- [ ] Create GitHub issues from approved Codex task requests.
- [ ] Launch Codex through a documented route: Codex Cloud GitHub mention, Codex GitHub Action, or Codex CLI/SDK on an internal runner. Do not assume an undocumented raw Codex task API.
- [ ] Launch Codex only after engineer role and high-risk approval checks pass.
- [ ] Post PR summaries back to the originating Discord thread.
- [ ] Test that non-engineers and unapproved actions cannot launch Codex.
- [ ] Commit: `add approved codex github bridge`.

### Task 9: Admin Dashboard

**Files:**
- Create: `apps/dashboard/src/approvals/ApprovalQueue.tsx`
- Create: `apps/dashboard/src/audit/AuditExplorer.tsx`
- Create: `apps/dashboard/src/integrations/IntegrationHealth.tsx`
- Create: `apps/dashboard/src/policy/PolicyControlPanel.tsx`
- Create: `apps/dashboard/src/routing/RouteRulesEditor.tsx`
- Create: `apps/dashboard/src/system-health/SystemHealth.tsx`
- Create: `apps/api/src/dashboard/dashboardQueries.ts`
- Create: `apps/api/test/dashboardPolicy.test.ts`

- [ ] Add read-only dashboard endpoints for system health, pending approvals, audit events, integration status, route rules, and policy versions.
- [ ] Add dashboard action proposals for route rule changes, role mapping changes, integration pause/resume, agent pause/resume, memory indexing changes, and approval threshold changes.
- [ ] Implement the dashboard views listed above with role-filtered data from the backend.
- [ ] Test that read-only dashboard views respect guild and role permissions.
- [ ] Test that dashboard control changes are blocked unless they pass `NoDashboardControlWithoutAdminApproval`.
- [ ] Commit: `add admin dashboard control plane`.

### Task 10: Observability and Runbooks

**Files:**
- Create: `packages/observability/src/auditLogger.ts`
- Create: `docs/runbooks/discord-ops-bot.md`
- Create: `docs/runbooks/oauth-token-rotation.md`
- Create: `docs/runbooks/incident-response.md`

- [ ] Add structured logs for command, action, approval, execution, and external API errors.
- [ ] Add dashboard runbook links for token rotation, failed reminders, failed calendar writes, policy rollback, emergency pause, and suspected agent misuse.
- [ ] Commit: `add observability and operations runbooks`.

## MVP Order

1. TLA+ spec and risk policy.
2. Discord bot shell with notes, polls, and approvals.
3. Admin dashboard for approvals, audit, routing rules, integrations, and emergency pause.
4. Google Calendar read/write behind OAuth and approval.
5. Discord Activity for meeting planner popup.
6. Drive docs/search.
7. Maps logistics inside Activity.
8. Agent orchestrator.
9. Codex/GitHub bridge.

The agent should come after the policy layer. That keeps the system useful before the AI is powerful and safe after the AI becomes more capable.

## Self-Review

Spec coverage:

- Discord shell: covered by bot service and Task 4.
- Calendar and meeting scheduling: covered by formal actions, Google integration, Activity, and Task 5/6.
- Google Drive: covered by data model, Drive integration, Activity picker, and Task 5/6.
- Polls with multiple options: covered by poll model, invariant, and Task 4.
- Maps popup: covered by Discord Activity architecture and Task 6.
- Meeting logistics: covered by Activity planner and agent orchestrator.
- Threads and channels: covered by route rules, `ThreadRoutesAreAllowed`, and bot event router.
- Side notes: covered by notes model and notes workflow.
- Upcoming meeting updates: covered by scheduler.
- Codex integration: covered by high-risk policy and Task 8.
- Dashboard control plane: covered by `DashboardControl`, `NoDashboardControlWithoutAdminApproval`, `AuditCannotBeDisabled`, service architecture, data model, dashboard workflow, repository layout, MVP order, and Task 9.
- Hermes/OpenClaw configurability: covered by agent orchestrator boundary.

Placeholder scan:

- No forbidden placeholder markers are used.
- Risk categories, roles, actions, tables, and workflows are explicitly named.

Type consistency:

- `Action`, `Approval`, `AuditEvent`, `Meeting`, `Poll`, `Note`, `Activity`, `DashboardControl`, and `ControlChange` names are consistent between the formal model, data model, API schema, and tasks.

## Codex Engineering Review and Corrections

Reviewed on 2026-05-03.

Verdict: not implementation-ready until the formal model and external integration assumptions below are fixed. Claude produced a decent architecture outline and a broken TLA+ starter. That is a dangerous combination because it looks rigorous while the model does not actually run as written.

### Scorecard

| Area | Score | Notes |
|---|---:|---|
| Product boundary | 8/10 | The policy-gated backend boundary is the right idea. |
| Service architecture | 7/10 | Good high-level services, but missing outbox, auth details, and precise launch paths. |
| Formal model | 2/10 | The TLA+ skeleton mixes model values and records, omits variable initialization, and has mostly vacuous entities. |
| Security and trust boundary | 7/10 | Strong intent, but needs Discord signature validation, token vault/KMS detail, Codex prompt-injection handling, and retrieval ACL mechanics. |
| Data model | 6/10 | Good first table list, missing outbox/jobs, policy version references, append-only audit controls, OAuth expiry/revocation fields, and vector ACL tables. |
| External API fit | 6/10 | Mostly plausible, but several details were too hand-wavy or stale. |
| Test plan | 6/10 | Good invariant intent, weak failure-mode coverage and no provider contract tests. |
| Overall | 6/10 | Worth salvaging. Not worth implementing blind. |

### Blocking Corrections

1. The TLA+ `Actions = {aRead, aNote, ...}` config cannot support `Risk(a) == a.risk`. Atomic TLC model values do not have record fields. Fix by making `Actions` a set of records in the module, or by replacing every record accessor with explicit functions such as `ActionRisk(a)`.

2. `Init` does not initialize `userRoles`, `channelOfThread`, `routeRules`, `meetings`, `polls`, `notes`, `reminders`, `oauthGrants`, or `driveLinks`. That makes the safety theorem meaningless or immediately false depending on TLC's chosen initial states. Add `TypeOK` and initialize every variable.

3. `NoWriteWithoutApproval` is named wrong. The actual rule is "no medium/high-risk privileged write without approval." Low-risk writes like notes and bot responses are intentionally allowed. Rename the invariant or change the policy. Do not leave a misleading theorem name in a safety model.

4. `EveryExternalMutationAudited` cannot be implemented "in the same transaction" as a Google, Discord, GitHub, or Codex mutation. The database and provider API do not share a transaction manager. Use transactional outbox: write action/audit/outbox in Postgres, worker executes provider call with idempotency key, then writes success/failure audit.

5. The Discord Activity flow must use Discord's actual launch paths: an Entry Point command or an interaction response with `LAUNCH_ACTIVITY` type 12. Do not invent a backend "launch activity token" abstraction unless it maps to Discord's SDK and interaction response model.

6. Discord HTTP interactions require request signature validation with `X-Signature-Ed25519` and `X-Signature-Timestamp`. This belongs in Task 4 before any command handler work.

7. Google Calendar retries need provider-side idempotency. A local `idempotencyKey` is not enough if the worker crashes after Google creates the event but before the DB commit. Use a deterministic Calendar event ID where possible and store the provider event ID.

8. Google Drive permission changes need capability checks and per-file serialization. Google documents that concurrent permission operations on the same file are not supported and last write wins. A generic action executor is not enough.

9. Google Maps Routes API requires a response field mask. Places Autocomplete New needs session-token and field-selection design for cost control. Put these in the integration task now, not after the bill is weird.

10. BullMQ wording must target Job Schedulers, not old repeatable-job patterns. BullMQ deprecated repeatable APIs in favor of Job Schedulers from v5.16.0 onward, and `QueueScheduler` is not needed from BullMQ 2.0 onward.

11. pgvector plus ACL filtering is a trap. With approximate indexes, filtering is applied after the index scan, so guild/user permission filters can return too few results. Use exact B-tree filters, partition by guild/workspace for high-cardinality ACLs, and enable iterative scans where appropriate.

12. Do not assume a raw "Codex task API." Use documented routes: Codex Cloud through GitHub comments, Codex GitHub Action, or Codex CLI/SDK on a controlled internal runner. The Discord backend should create audited GitHub issues or dispatch approved GitHub workflows, not hold broad repo tokens and spawn code agents directly.

### Corrected Formal Model Direction

The formal spec should model the policy core first, not every product object at once. Use records for actions and keep the finite model explicit.

```tla
Action(id, requester, tool, kind, risk, subject, thread, noteKind, key) ==
  [ id |-> id,
    requester |-> requester,
    tool |-> tool,
    kind |-> kind,
    risk |-> risk,
    subject |-> subject,
    thread |-> thread,
    noteKind |-> noteKind,
    idempotencyKey |-> key ]

Actions == {
  Action(aRead, u1, Maps, "RouteLookup", ReadOnly, NoSubject, t1, NoNoteKind, kRead),
  Action(aNote, u1, Discord, "CreateNote", LowRiskWrite, NoSubject, t1, SideNote, kNote),
  Action(aCalendar, u1, Calendar, "CreateCalendarEvent", MediumRiskWrite, m1, NoThread, NoNoteKind, kCalendar),
  Action(aInvite, u1, Calendar, "InviteExternalGuest", HighRiskWrite, m2, NoThread, NoNoteKind, kInvite),
  Action(aCodex, u2, Codex, "RunCodex", HighRiskWrite, repo1, NoThread, NoNoteKind, kCodex),
  Action(aDashboardPolicy, admin, DashboardControl, "ChangePolicy", HighRiskWrite, policy1, NoThread, NoNoteKind, kPolicy)
}

Risk(a) == a.risk
Tool(a) == a.tool
Requester(a) == a.requester

TypeOK ==
  /\ userRoles \in [Users -> SUBSET Roles]
  /\ oauthGrants \in [Users -> SUBSET Tools]
  /\ pendingActions \subseteq Actions
  /\ executedActions \subseteq Actions
  /\ approvals \subseteq [action: Actions, approver: Users, status: {"approved", "rejected"}]
  /\ auditLog \subseteq [action: Actions, at: 0..MaxTime, result: {"started", "executed", "failed"}]
  /\ auditEnabled \in BOOLEAN
```

Keep the first TLC model small:

- Prove `TypeOK`.
- Prove medium/high-risk writes require a different authorized approver.
- Prove Calendar/Drive writes require an execution identity with a matching OAuth grant or approved service account grant.
- Prove Codex requires engineer requester plus admin approval.
- Prove audit entries are append-only and every non-read execution creates an audit event.
- Add separate poll/reminder models after the action policy model runs.

### Corrected Architecture Decisions

- Backend: choose Fastify with JSON Schema/TypeBox unless there is an existing NestJS codebase. The plan had "NestJS or Fastify," which is not a plan. Fastify aligns with strict action schemas and fewer framework-side surprises.
- Action execution: use Postgres transactional outbox plus BullMQ Job Schedulers/workers. Workers are dumb executors; policy decisions happen before enqueue.
- Audit: record `action_requested`, `approval_recorded`, `execution_started`, `execution_succeeded`, and `execution_failed`. Make audit append-only with database permissions and, for higher assurance, a hash chain over audit events.
- OAuth: add `execution_identity_id`, `provider_account_email`, `scopes`, `expires_at`, `revoked_at`, `vault_key_ref`, and `last_refresh_error` to `oauth_connections`.
- Dashboard auth: use Discord OAuth2 or SSO, server-side sessions, CSRF protection, guild scoping, and role checks on every query endpoint. Dashboard writes still become `DashboardControl` actions.
- Discord bot: validate signatures for HTTP interactions or use Gateway consistently. Do not mix both without an operational reason.
- Activity: Activity is a SPA iframe. Authenticate through the Embedded App SDK, then call the backend. The browser never receives Google refresh tokens or Codex/GitHub credentials.
- Google Calendar: use deterministic provider event IDs, store provider event ID and etag, and handle 409 duplicate-create as success after read-back.
- Google Drive: check `files.capabilities`, avoid broad `drive` scope until needed, prefer `drive.file` and `drive.metadata.readonly`, and serialize permission updates.
- Maps: split visual map rendering from route computation. Use Maps JS or Embed for UI, Routes API for route data, Places Autocomplete New for search. Specify field masks.
- Retrieval: store embeddings with ACL metadata and source ACL hashes. Filter candidate rows by guild/channel/Drive ACL before retrieval where possible, and design around pgvector post-filter behavior.
- Agent tools: use OpenAI tool calling with strict schemas where supported. The LLM returns proposed actions only. The policy service validates, classifies, and executes.
- Codex bridge: safest MVP is GitHub issue creation plus approved GitHub Action dispatch using `openai/codex-action@v1`, or a PR comment using `@codex` where Codex Cloud is configured. Treat issue bodies and PR comments as untrusted prompt input.
- Observability: initialize OpenTelemetry before app code, propagate `action_id`, `approval_id`, `guild_id`, `provider`, and `idempotency_key` through traces/logs.

### Corrected MVP Order

1. Runnable TLA+ policy model with `TypeOK`, explicit action records, and one negative TLC test.
2. Shared action schema and deterministic risk classifier.
3. Postgres schema for actions, approvals, audit, outbox, OAuth grants, and role mappings.
4. Policy API with transactional outbox, idempotency, and provider execution state machine.
5. Discord interaction shell with signature validation, notes, polls, and approval buttons.
6. Minimal admin approval queue and audit explorer.
7. Google Calendar availability plus create-event write behind OAuth and approval.
8. Discord Activity meeting planner.
9. Drive search/doc creation and Maps logistics.
10. Agent orchestrator with typed action proposals.
11. Codex/GitHub bridge through documented Codex routes.

### Data Model Fixes

Add these tables or fields before implementation:

- `outbox_events(id, action_id, provider, payload_json, status, attempts, next_attempt_at, locked_at, created_at)`
- `provider_executions(id, action_id, provider, provider_resource_id, provider_etag, status, last_error, created_at, updated_at)`
- `policy_decisions(id, action_id, policy_version_id, computed_risk, decision, reason_codes_json, created_at)`
- `audit_events(..., previous_hash, event_hash)` if audit tamper evidence matters.
- `oauth_connections(..., provider_account_email, scopes, expires_at, revoked_at, vault_key_ref, last_refresh_error)`
- `retrieval_documents(id, guild_id, source_type, source_id, visibility, acl_hash, embedding, body_summary, created_at)`

Add constraints:

- `UNIQUE(guild_id, idempotency_key)` on `actions`.
- `UNIQUE(action_id, approver_id)` on `approvals`.
- `UNIQUE(provider, provider_resource_id)` where provider IDs exist.
- Partial unique indexes for poll voting based on poll mode.
- Foreign keys from `actions.policy_version_id` or `policy_decisions.policy_version_id` to `policy_versions`.

### Test Fixes

Add these tests to the plan:

- TLC negative test: high-risk action executes without approval and TLC finds the violation.
- HTTP interaction test: invalid Discord signature returns 401.
- Approval test: requester cannot approve own medium/high-risk action.
- OAuth test: Calendar write fails when scope or calendar write access is missing.
- Idempotency test: Calendar retry after simulated worker crash does not duplicate events.
- Drive race test: two permission updates for same file serialize or one receives a controlled retry.
- Outbox test: provider call failure leaves action in retryable failed state with audit event.
- pgvector ACL test: retrieval never returns a document outside the requester's allowed guild/channel/Drive scope.
- Codex prompt-injection test: issue body/comment content is sanitized and Codex internet/write privileges are restricted.
- Activity auth test: expired Discord or backend session produces a reconnect flow, not a silent blank planner.

### Failure Modes

| Codepath | Real failure | Required handling |
|---|---|---|
| Discord interaction endpoint | Invalid or replayed signature | Reject with 401 and audit security event. |
| Activity launch | Missing SDK auth scope or iframe auth failure | Show reconnect state and do not call backend mutations. |
| Calendar create | Worker crashes after provider success | Read back by deterministic event ID and mark action executed. |
| Drive permission update | Concurrent writes on same file | Per-file lock or provider-specific retry with fresh capabilities read. |
| BullMQ scheduled job | Worker offline at due time | Persist due reminders in Postgres and let workers claim due rows. |
| pgvector retrieval | Post-filtered ANN misses permitted docs | Partition/index by ACL scope and test recall under filters. |
| Agent action proposal | Model emits malformed or overbroad action | Strict schema validation plus backend risk recomputation. |
| Codex task | Prompt injection through issue or PR text | Sanitize inputs, restrict network, require approval, audit prompt/source. |

### NOT in Scope

- Full external customer-data ingestion. Keep raw partner/customer data out unless separately approved.
- Direct Discord-to-shell execution. Codex work must route through GitHub/Codex controls.
- Replacing project management, CRM, or full document management.
- Building a bespoke vector database.
- Perfect TLA+ coverage of UI layout, language quality, or note summarization quality.
- Multi-org enterprise compliance controls beyond token security, audit, and RBAC.

### What Already Exists

Only this design document exists in the workspace. There is no repository, no implementation, no TLA+ file, no test suite, and no package manifest to reuse. The corrected plan should start by creating a small repo skeleton and a runnable formal spec, not by building the Discord bot first.

### Parallelization Strategy

Lane A: formal model and contracts. `spec/`, `packages/contracts/`. Must land first.

Lane B: database, outbox, policy API. `packages/db/`, `apps/api/src/actions/`, `apps/api/src/policy/`. Depends on Lane A contracts.

Lane C: Discord bot shell. `apps/bot/`. Depends on Lane A contracts and enough of Lane B to submit actions.

Lane D: dashboard approval/audit views. `apps/dashboard/`. Depends on Lane B read APIs.

Lane E: Google integrations. `apps/api/src/integrations/google/`. Depends on Lane B executor/outbox.

Lane F: Activity UI. `apps/activity/`. Depends on Lane B APIs and later E data endpoints.

Lane G: agent and Codex bridge. `apps/api/src/agent/`, `apps/api/src/integrations/codex/`. Must wait until policy, audit, and approval are proven.

Execution: land A, then run B plus C/D prototypes in parallel. Land E and F after B is stable. Do G last. The original MVP order mostly understood this, but it underplayed the outbox and provider-idempotency work.

### Documentation Checked

- Discord Activities are iframe SPAs and launch through Entry Point commands or `LAUNCH_ACTIVITY`: https://docs.discord.com/developers/activities/how-activities-work
- Discord interactions and modals, including text-input-only modals and signature validation: https://docs.discord.com/developers/interactions/overview
- Google Calendar event creation requires `events.insert`, OAuth calendar scope, and calendar write access: https://developers.google.com/workspace/calendar/api/guides/create-events
- Google Drive scopes and least-privilege guidance: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Google Drive capabilities and unsupported concurrent permission operations: https://developers.google.com/workspace/drive/api/guides/manage-sharing
- Google Maps Routes API field masks: https://developers.google.com/maps/documentation/routes/choose_fields-rm
- Google Places Autocomplete New session/cost guidance: https://developers.google.com/maps/documentation/places/web-service/place-autocomplete
- BullMQ repeatable deprecation and Job Schedulers direction: https://docs.bullmq.io/guide/jobs/repeatable
- pgvector HNSW/filtering behavior: https://github.com/pgvector/pgvector
- OpenAI function/tool calling and strict schemas: https://developers.openai.com/api/docs/guides/function-calling
- Codex Cloud, GitHub review, and Codex GitHub Action routes: https://developers.openai.com/codex/cloud and https://developers.openai.com/codex/github-action
- OpenTelemetry Node setup must run before app code: https://opentelemetry.io/docs/languages/js/getting-started/nodejs/
- TLA+/TLC model values and finite TLC values: https://lamport.azurewebsites.net/tla/current-tools.pdf and https://lamport.azurewebsites.net/tla/xmxx99-07-16.pdf

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| Eng Review | `superpowers:using-superpowers` plus plan review | Architecture, tests, docs fit | 1 | ISSUES_OPEN | 12 blocking corrections, 10 test fixes, 8 failure modes |
| CEO Review | not run | Product/scope | 0 | not run | Optional, useful only if scope is being cut |
| Design Review | not run | UI/UX | 0 | not run | Needed before Activity/dashboard implementation |

- **UNRESOLVED:** Fix the TLA+ model before code. Decide whether Codex bridge uses GitHub Action, Codex Cloud comments, or internal CLI/SDK runner.
- **VERDICT:** ENG NOT CLEARED. This plan can be implemented after the corrections above are applied.
