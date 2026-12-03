import {
  TEAM_NUMBERS,
  buildDefaultTeamNames,
  type RankingMode,
} from "@/lib/quiz/schemas";

export interface RosterStudentStat {
  publicStudentId: string;
  displayName: string;
  teamNumber: number;
  totalPoints: number;
  correctCount: number;
  answeredCount: number;
}

export interface IndividualRankRow {
  rank: number;
  publicStudentId: string;
  displayName: string;
  teamNumber: number;
  teamName: string;
  totalPoints: number;
  correctCount: number;
  answeredCount: number;
}

export interface TeamRankRow {
  rank: number | null;
  teamNumber: number;
  teamName: string;
  memberCount: number;
  totalPoints: number;
  averagePoints: number;
  correctCount: number;
  answeredCount: number;
}

export function rankIndividuals(
  students: RosterStudentStat[],
  teamNamesMap?: Record<string, string> | null,
): IndividualRankRow[] {
  const teamNames = buildDefaultTeamNames(teamNamesMap);
  const sorted = [...students].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) {
      return b.totalPoints - a.totalPoints;
    }
    const nameCmp = a.displayName.localeCompare(b.displayName, "en");
    if (nameCmp !== 0) return nameCmp;
    return a.publicStudentId.localeCompare(b.publicStudentId, "en");
  });

  const rows: IndividualRankRow[] = [];
  let currentRank = 0;
  let lastPoints: number | null = null;

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (lastPoints === null || item.totalPoints !== lastPoints) {
      currentRank = i + 1;
      lastPoints = item.totalPoints;
    }
    rows.push({
      rank: currentRank,
      publicStudentId: item.publicStudentId,
      displayName: item.displayName,
      teamNumber: item.teamNumber,
      teamName: teamNames[String(item.teamNumber)] ?? `Team ${item.teamNumber}`,
      totalPoints: item.totalPoints,
      correctCount: item.correctCount,
      answeredCount: item.answeredCount,
    });
  }

  return rows;
}

function compareTeams(
  a: { totalPoints: number; memberCount: number; teamNumber: number },
  b: { totalPoints: number; memberCount: number; teamNumber: number },
  rankingMode: RankingMode,
): number {
  if (rankingMode === "sum") {
    if (b.totalPoints !== a.totalPoints) {
      return b.totalPoints - a.totalPoints;
    }
    return a.teamNumber - b.teamNumber;
  }
  // Exact cross-multiplication avoids floating-point rounding tie errors:
  // compare (b.totalPoints / b.memberCount) vs (a.totalPoints / a.memberCount)
  const diff = b.totalPoints * a.memberCount - a.totalPoints * b.memberCount;
  if (diff !== 0) return diff;
  return a.teamNumber - b.teamNumber;
}

function teamsHaveEqualMetric(
  a: { totalPoints: number; memberCount: number },
  b: { totalPoints: number; memberCount: number },
  rankingMode: RankingMode,
): boolean {
  if (rankingMode === "sum") {
    return a.totalPoints === b.totalPoints;
  }
  return b.totalPoints * a.memberCount === a.totalPoints * b.memberCount;
}

export function rankTeams(
  students: RosterStudentStat[],
  rankingMode: RankingMode,
  teamNamesMap?: Record<string, string> | null,
): TeamRankRow[] {
  const teamNames = buildDefaultTeamNames(teamNamesMap);
  const buckets = new Map<
    number,
    {
      memberCount: number;
      totalPoints: number;
      correctCount: number;
      answeredCount: number;
    }
  >();

  for (const num of TEAM_NUMBERS) {
    buckets.set(num, {
      memberCount: 0,
      totalPoints: 0,
      correctCount: 0,
      answeredCount: 0,
    });
  }

  for (const student of students) {
    const bucket = buckets.get(student.teamNumber);
    if (!bucket) continue;
    bucket.memberCount += 1;
    bucket.totalPoints += student.totalPoints;
    bucket.correctCount += student.correctCount;
    bucket.answeredCount += student.answeredCount;
  }

  const activeTeams: TeamRankRow[] = [];
  const emptyTeams: TeamRankRow[] = [];

  for (const num of TEAM_NUMBERS) {
    const b = buckets.get(num)!;
    const row: TeamRankRow = {
      rank: null,
      teamNumber: num,
      teamName: teamNames[String(num)] ?? `Team ${num}`,
      memberCount: b.memberCount,
      totalPoints: b.totalPoints,
      averagePoints:
        b.memberCount > 0
          ? Math.round((b.totalPoints / b.memberCount) * 100) / 100
          : 0,
      correctCount: b.correctCount,
      answeredCount: b.answeredCount,
    };
    if (b.memberCount > 0) {
      activeTeams.push(row);
    } else {
      emptyTeams.push(row);
    }
  }

  activeTeams.sort((a, b) => compareTeams(a, b, rankingMode));

  for (let i = 0; i < activeTeams.length; i++) {
    if (
      i === 0 ||
      !teamsHaveEqualMetric(activeTeams[i], activeTeams[i - 1], rankingMode)
    ) {
      activeTeams[i].rank = i + 1;
    } else {
      activeTeams[i].rank = activeTeams[i - 1].rank;
    }
  }

  return [...activeTeams, ...emptyTeams];
}
