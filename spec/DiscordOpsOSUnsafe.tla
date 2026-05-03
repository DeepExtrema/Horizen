----------------------- MODULE DiscordOpsOSUnsafe -----------------------
EXTENDS DiscordOpsOS

UnsafeExecuteAction(a) ==
  /\ a \in pendingActions
  /\ executedActions' = executedActions \cup {a}
  /\ pendingActions' = pendingActions \ {a}
  /\ auditLog' = auditLog
  /\ UNCHANGED << userRoles, oauthGrants, approvals, auditEnabled, now >>

NextUnsafe ==
  \/ \E a \in Actions : RequestAction(a)
  \/ \E a \in Actions : UnsafeExecuteAction(a)
  \/ Tick

SpecUnsafe == Init /\ [][NextUnsafe]_vars
=============================================================================
