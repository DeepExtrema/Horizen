# DiscordOpsOS TLA+ Model

This model checks the policy core before application code:

- medium and high risk actions require independent approval
- Calendar and Drive writes require OAuth grants
- Codex execution requires engineer requester plus admin approval
- dashboard control changes require admin requester plus approval
- every non-read execution creates an audit event
- audit capture cannot be disabled

Run TLC with the TLA+ tools:

```powershell
java -cp tla2tools.jar tlc2.TLC spec/DiscordOpsOS.tla
```

The unsafe module intentionally bypasses approval and audit. TLC should reject it:

```powershell
java -cp tla2tools.jar tlc2.TLC -config spec/DiscordOpsOSUnsafe.cfg spec/DiscordOpsOSUnsafe.tla
```

Java and `tla2tools.jar` are not committed here. Install them locally or wire them into CI.
