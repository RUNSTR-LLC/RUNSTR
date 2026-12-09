/**
 * Best efforts for the running leaderboard. Pure (no Nostr or React Native
 * imports) so it can be checked with `npx tsx`.
 *
 * Ported from supabase/functions/sync-nostr-workouts (calculateTargetTime,
 * MIN_TARGET_TIMES), with one fix: RUNSTR records splits per mile for
 * imperial users, and the 1301 `split` tag doesn't say which. The split
 * length is inferred from the run itself (see splitLengthMeters).
 */

export type RaceKey = '5k' | '10k' | 'half' | 'marathon';

export const RACES: { key: RaceKey; title: string; label: string; meters: number }[] = [
  { key: '5k', title: '5K', label: '5 km', meters: 5000 },
  { key: '10k', title: '10K', label: '10 km', meters: 10000 },
  { key: 'half', title: 'Half Marathon', label: '21.1 km', meters: 21097.5 },
  { key: 'marathon', title: 'Marathon', label: '42.2 km', meters: 42195 },
];

/** Slightly under the world records; anything faster is dropped. */
const MIN_SECONDS: Record<RaceKey, number> = {
  '5k': 750,
  '10k': 1560,
  half: 3440,
  marathon: 7200,
};

export interface RunForRanking {
  pubkey: string; // hex
  distanceMeters: number;
  durationSeconds: number;
  /** Cumulative split times; `number` counts km or miles (see below). */
  splits?: { number: number; elapsedTime: number }[];
}

export interface BestEffort {
  pubkey: string;
  seconds: number;
}

const MILE = 1609.344;

/**
 * Km or mile splits. A run that has reached its n-th split is between n and
 * n+1 split lengths long, so distance / n is ~1000 for km splits and >= 1609
 * for mile splits once n >= 3, which every run of 5 km or more satisfies.
 */
export function splitLengthMeters(distanceMeters: number, lastSplitNumber: number): number {
  if (lastSplitNumber <= 0) return 1000;
  return distanceMeters / lastSplitNumber >= 1500 ? MILE : 1000;
}

/** Seconds to cover `targetMeters` within this run, or null if it didn't. */
export function bestEffortSeconds(run: RunForRanking, targetMeters: number): number | null {
  const { distanceMeters, durationSeconds } = run;
  if (!(distanceMeters >= targetMeters) || !(durationSeconds > 0)) return null;

  const splits = (run.splits ?? []).filter((s) => s.number > 0 && s.elapsedTime > 0);
  if (splits.length > 0) {
    const last = Math.max(...splits.map((s) => s.number));
    const unit = splitLengthMeters(distanceMeters, last);
    // Latest split at or before the target
    let closest: { meters: number; time: number } | null = null;
    for (const s of splits) {
      const meters = s.number * unit;
      if (meters <= targetMeters + 1 && (!closest || meters > closest.meters)) {
        closest = { meters, time: s.elapsedTime };
      }
    }
    if (closest) {
      if (Math.abs(closest.meters - targetMeters) <= 1) return Math.round(closest.time);
      // Finish the remaining distance at the pace held so far
      const estimate = closest.time + (targetMeters - closest.meters) * (closest.time / closest.meters);
      return Math.round(Math.min(estimate, durationSeconds));
    }
  }

  // No usable splits: average pace over the whole run
  return Math.round((durationSeconds / distanceMeters) * targetMeters);
}

/** Fastest effort per runner for one distance, fastest first. */
export function rankRace(runs: RunForRanking[], race: { key: RaceKey; meters: number }): BestEffort[] {
  const best = new Map<string, number>();
  for (const run of runs) {
    const seconds = bestEffortSeconds(run, race.meters);
    if (seconds === null || seconds < MIN_SECONDS[race.key]) continue;
    const current = best.get(run.pubkey);
    if (current === undefined || seconds < current) best.set(run.pubkey, seconds);
  }
  return [...best.entries()]
    .map(([pubkey, seconds]) => ({ pubkey, seconds }))
    .sort((a, b) => a.seconds - b.seconds);
}

/** M:SS under an hour, H:MM:SS above. */
export function formatRaceTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Monday 00:00 local time of the current week, in unix seconds. */
export function startOfWeekSeconds(now: Date = new Date()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return Math.floor(d.getTime() / 1000);
}
