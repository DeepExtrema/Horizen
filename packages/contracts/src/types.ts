export const riskLevels = ["read", "low", "medium", "high"] as const;
export type RiskLevel = (typeof riskLevels)[number];

export const tools = [
  "google_calendar",
  "google_drive",
  "google_maps",
  "discord",
  "github",
  "codex",
  "dashboard_control"
] as const;
export type Tool = (typeof tools)[number];

export interface ActionInput {
  id: string;
  guildId: string;
  requesterId: string;
  tool: Tool;
  kind: string;
  risk: RiskLevel;
  subject: Record<string, unknown>;
  idempotencyKey: string;
}

export interface Action extends ActionInput {
  risk: RiskLevel;
}

export interface Principal {
  id: string;
  roles: string[];
}

export interface Approval {
  actionId: string;
  approverId: string;
  status: "approved" | "rejected";
  approverRoles: string[];
}

export interface PolicyResult {
  allowed: boolean;
  reason?: string;
}
