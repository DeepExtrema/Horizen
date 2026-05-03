export interface RetrievalCandidate {
  id: string;
  guildId: string;
  channelId: string;
  driveAclHash: string;
  score: number;
}

export interface RetrievalScope {
  guildId: string;
  channelIds: string[];
  driveAclHashes: string[];
}

export function filterRetrievalCandidates(
  candidates: RetrievalCandidate[],
  scope: RetrievalScope
): RetrievalCandidate[] {
  const allowedChannels = new Set(scope.channelIds);
  const allowedDriveAcls = new Set(scope.driveAclHashes);

  return candidates
    .filter((candidate) => candidate.guildId === scope.guildId)
    .filter((candidate) => allowedChannels.has(candidate.channelId))
    .filter((candidate) => allowedDriveAcls.has(candidate.driveAclHash))
    .sort((a, b) => b.score - a.score);
}
