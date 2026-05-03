--------------------------- MODULE DiscordOpsOS ---------------------------
EXTENDS Naturals, FiniteSets, Sequences

CONSTANTS
  Users, Roles, Tools,
  Calendar, Drive, Maps, Discord, Codex, GitHub, DashboardControl,
  ReadOnly, LowRiskWrite, MediumRiskWrite, HighRiskWrite,
  AdminRole, OpsRole, EngineerRole,
  aRead, aNote, aCalendar, aInvite, aCodex, aDashboardPolicy,
  u1, u2, admin, m1, m2, repo1, policy1,
  NoSubject, NoThread, NoNoteKind, t1, SideNote,
  kRead, kNote, kCalendar, kInvite, kCodex, kPolicy,
  MaxTime

VARIABLES
  userRoles,
  oauthGrants,
  pendingActions,
  approvals,
  executedActions,
  auditLog,
  auditEnabled,
  now

vars ==
  << userRoles, oauthGrants, pendingActions, approvals, executedActions,
     auditLog, auditEnabled, now >>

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

NeedsApproval(a) ==
  Risk(a) \in {MediumRiskWrite, HighRiskWrite}

HasRole(u, r) ==
  r \in userRoles[u]

HasOAuth(u, t) ==
  t \in oauthGrants[u]

ApprovalIsValid(ap) ==
  /\ ap.action \in Actions
  /\ ap.approver \in Users
  /\ ap.status \in {"approved", "rejected"}
  /\ ap.approver # Requester(ap.action)
  /\ IF Risk(ap.action) = MediumRiskWrite
        THEN HasRole(ap.approver, OpsRole) \/ HasRole(ap.approver, AdminRole)
        ELSE IF Risk(ap.action) = HighRiskWrite
          THEN HasRole(ap.approver, AdminRole)
          ELSE TRUE

Approved(a) ==
  \E ap \in approvals :
    /\ ap.action = a
    /\ ap.status = "approved"
    /\ ApprovalIsValid(ap)

CanApprove(u, a) ==
  /\ u # Requester(a)
  /\ \/ /\ Risk(a) = MediumRiskWrite
        /\ (HasRole(u, OpsRole) \/ HasRole(u, AdminRole))
     \/ /\ Risk(a) = HighRiskWrite
        /\ HasRole(u, AdminRole)

CanExecute(a) ==
  /\ a \in pendingActions
  /\ IF Tool(a) \in {Calendar, Drive} /\ Risk(a) # ReadOnly
        THEN HasOAuth(Requester(a), Tool(a))
        ELSE TRUE
  /\ IF Tool(a) = Codex
        THEN HasRole(Requester(a), EngineerRole)
        ELSE TRUE
  /\ IF Tool(a) = DashboardControl
        THEN HasRole(Requester(a), AdminRole)
        ELSE TRUE
  /\ IF NeedsApproval(a)
        THEN Approved(a)
        ELSE TRUE

AuditFor(a) ==
  {ev \in auditLog : ev.action = a}

MediumHighRiskWriteRequiresApproval ==
  \A a \in executedActions :
    NeedsApproval(a) => Approved(a)

NoCalendarOrDriveWriteWithoutOAuth ==
  \A a \in executedActions :
    (Tool(a) \in {Calendar, Drive} /\ Risk(a) # ReadOnly) =>
      HasOAuth(Requester(a), Tool(a))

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

EveryMutationAudited ==
  \A a \in executedActions :
    Risk(a) # ReadOnly => Cardinality(AuditFor(a)) >= 1

AuditCannotBeDisabled ==
  auditEnabled = TRUE

TypeOK ==
  /\ userRoles \in [Users -> SUBSET Roles]
  /\ oauthGrants \in [Users -> SUBSET Tools]
  /\ pendingActions \subseteq Actions
  /\ executedActions \subseteq Actions
  /\ approvals \subseteq [action: Actions, approver: Users, status: {"approved", "rejected"}]
  /\ auditLog \subseteq [action: Actions, at: 0..MaxTime, result: {"started", "executed", "failed"}]
  /\ auditEnabled \in BOOLEAN
  /\ now \in 0..MaxTime

Safety ==
  /\ TypeOK
  /\ MediumHighRiskWriteRequiresApproval
  /\ NoCalendarOrDriveWriteWithoutOAuth
  /\ NoCodexWithoutEngineerRoleAndApproval
  /\ NoDashboardControlWithoutAdminApproval
  /\ EveryMutationAudited
  /\ AuditCannotBeDisabled

Init ==
  /\ userRoles = [
       u1 |-> {},
       u2 |-> {EngineerRole},
       admin |-> {AdminRole, OpsRole, EngineerRole}
     ]
  /\ oauthGrants = [
       u1 |-> {Calendar, Drive},
       u2 |-> {},
       admin |-> {Calendar, Drive}
     ]
  /\ pendingActions = {}
  /\ approvals = {}
  /\ executedActions = {}
  /\ auditLog = {}
  /\ auditEnabled = TRUE
  /\ now = 0

RequestAction(a) ==
  /\ a \in Actions
  /\ pendingActions' = pendingActions \cup {a}
  /\ UNCHANGED << userRoles, oauthGrants, approvals, executedActions,
                  auditLog, auditEnabled, now >>

ApproveAction(u, a) ==
  /\ a \in pendingActions
  /\ CanApprove(u, a)
  /\ approvals' = approvals \cup {[action |-> a, approver |-> u, status |-> "approved"]}
  /\ UNCHANGED << userRoles, oauthGrants, pendingActions, executedActions,
                  auditLog, auditEnabled, now >>

ExecuteAction(a) ==
  /\ CanExecute(a)
  /\ executedActions' = executedActions \cup {a}
  /\ pendingActions' = pendingActions \ {a}
  /\ IF Risk(a) # ReadOnly
        THEN auditLog' = auditLog \cup {[action |-> a, at |-> now, result |-> "executed"]}
        ELSE auditLog' = auditLog
  /\ UNCHANGED << userRoles, oauthGrants, approvals, auditEnabled, now >>

Tick ==
  /\ now < MaxTime
  /\ now' = now + 1
  /\ UNCHANGED << userRoles, oauthGrants, pendingActions, approvals,
                  executedActions, auditLog, auditEnabled >>

Next ==
  \/ \E a \in Actions : RequestAction(a)
  \/ \E u \in Users, a \in Actions : ApproveAction(u, a)
  \/ \E a \in Actions : ExecuteAction(a)
  \/ Tick

Spec == Init /\ [][Next]_vars

THEOREM Spec => []Safety
=============================================================================
