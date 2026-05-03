export interface RouteRule {
  noteKind: string;
  targetChannelId: string;
}

export function routeNote(noteKind: string, rules: RouteRule[]): string {
  const rule = rules.find((candidate) => candidate.noteKind === noteKind);
  if (!rule) {
    throw new Error("route_not_allowed");
  }
  return rule.targetChannelId;
}
