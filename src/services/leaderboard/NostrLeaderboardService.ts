/**
 * Weekly running leaderboard from kind 1301 notes (replaces the v1.9.9
 * Supabase DailyLeaderboardService).
 *
 * - Query: running notes since Monday 00:00 local, filtered by the relays
 *   (`#t`). RUNSTR sets created_at to the run's start.
 * - Fast: every connected relay is asked in parallel; the result returns a
 *   moment after the FIRST relay finishes, so one stalled relay can't hold
 *   the board (the old Nostr version's 3-5s problem).
 * - Your own runs from this phone are merged in, so you show up right away
 *   even before (or without) publishing.
 * - Names and pictures: one batched kind 0 query for everyone ranked.
 * - Cached: the screen paints the last board instantly, then refreshes.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  nip19,
  NDKRelaySet,
  NDKSubscriptionCacheUsage,
  type NDKEvent,
  type NDKFilter,
  type NDKKind,
} from '@nostr-dev-kit/ndk';
import { GlobalNDKService } from '../nostr/GlobalNDKService';
import unifiedCache from '../cache/UnifiedNostrCache';
import LocalWorkoutStorageService from '../fitness/LocalWorkoutStorageService';
import { parse1301Event } from '../fitness/parse1301';
import { isRunningWorkout } from '../../utils/isRunningWorkout';
import {
  RACES,
  rankRace,
  formatRaceTime,
  startOfWeekSeconds,
  type RaceKey,
  type RunForRanking,
} from './bestEfforts';

export interface LeaderboardEntry {
  rank: number;
  npub: string;
  name: string;
  picture?: string;
  formattedScore: string;
  seconds: number;
}

export interface RaceBoard {
  key: RaceKey;
  title: string;
  label: string;
  entries: LeaderboardEntry[];
}

export interface WeeklyLeaderboard {
  weekStart: number; // unix seconds, Monday 00:00 local
  boards: RaceBoard[];
}

const CACHE_KEY = 'leaderboard:weekly';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // paint-only; refreshed on every visit
const GRACE_MS = 600; // wait after the first relay finishes, for the others
const CAP_MS = 4000; // never wait longer than this

/**
 * Ask each relay in the pool separately and return shortly after the first
 * one sends EOSE (or at the cap). Relays still connecting get the query as
 * soon as they connect; a slow one just misses the cut. Deduped by event id.
 * Filters must carry a `limit`: these relays return nothing without one.
 */
async function fetchFromFastestRelays(filter: NDKFilter): Promise<NDKEvent[]> {
  const ndk = await GlobalNDKService.getInstance();
  const urls = [...ndk.pool.relays.keys()];
  if (urls.length === 0) return [];

  const events = new Map<string, NDKEvent>();
  const subs = urls.map((url) =>
    ndk.subscribe(filter, {
      closeOnEose: true,
      cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY,
      relaySet: NDKRelaySet.fromRelayUrls([url], ndk),
    })
  );

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(cap);
      resolve();
    };
    const cap = setTimeout(finish, CAP_MS);
    for (const sub of subs) {
      sub.on('event', (e: NDKEvent) => events.set(e.id, e));
      sub.once('eose', () => setTimeout(finish, GRACE_MS));
    }
  });
  for (const sub of subs) {
    sub.removeAllListeners('event');
    sub.removeAllListeners('eose');
    sub.stop();
  }
  return [...events.values()];
}

async function fetchProfiles(
  pubkeys: string[]
): Promise<Map<string, { name?: string; picture?: string }>> {
  const profiles = new Map<string, { name?: string; picture?: string; at: number }>();
  if (pubkeys.length === 0) return profiles;
  const events = await fetchFromFastestRelays({
    kinds: [0 as NDKKind],
    authors: pubkeys,
    limit: pubkeys.length * 3,
  });
  for (const e of events) {
    const at = e.created_at ?? 0;
    if ((profiles.get(e.pubkey)?.at ?? -1) >= at) continue;
    try {
      const c = JSON.parse(e.content || '{}');
      const name = c.display_name || c.displayName || c.name;
      profiles.set(e.pubkey, {
        name: typeof name === 'string' && name.trim() ? name.trim() : undefined,
        picture: typeof c.picture === 'string' ? c.picture : undefined,
        at,
      });
    } catch {
      // unreadable profile: fall back to a short npub
    }
  }
  return profiles;
}

/** This week's runs saved on this phone, as the signed-in user. */
async function localRunsThisWeek(weekStart: number): Promise<RunForRanking[]> {
  const myHex = await AsyncStorage.getItem('@runstr:hex_pubkey');
  if (!myHex) return [];
  const workouts = await LocalWorkoutStorageService.getAllWorkouts();
  return workouts
    .filter((w) => isRunningWorkout(w) && new Date(w.startTime).getTime() / 1000 >= weekStart)
    .map((w) => ({
      pubkey: myHex,
      distanceMeters: w.distance ?? 0,
      durationSeconds: w.duration,
      splits: w.splits,
    }));
}

const shortNpub = (npub: string) => `${npub.slice(0, 10)}…${npub.slice(-4)}`;

class NostrLeaderboardServiceClass {
  /** Last board for this week, for an instant first paint. */
  async getCached(): Promise<WeeklyLeaderboard | null> {
    const cached = await unifiedCache.getCachedAsync<WeeklyLeaderboard>(CACHE_KEY);
    return cached && cached.weekStart === startOfWeekSeconds() ? cached : null;
  }

  /** Fetch this week's notes and rebuild the board. Never throws. */
  async refresh(): Promise<WeeklyLeaderboard> {
    const weekStart = startOfWeekSeconds();
    try {
      const [events, localRuns] = await Promise.all([
        fetchFromFastestRelays({
          kinds: [1301 as NDKKind],
          '#t': ['Running', 'running'],
          since: weekStart,
          limit: 1000,
        }),
        localRunsThisWeek(weekStart),
      ]);

      const relayRuns: RunForRanking[] = events
        .map((e) =>
          parse1301Event({ id: e.id, pubkey: e.pubkey, created_at: e.created_at ?? 0, tags: e.tags })
        )
        .filter((w) => w.type === 'running')
        .map((w) => ({
          pubkey: w.nostrPubkey,
          distanceMeters: w.distance ?? 0,
          durationSeconds: w.duration,
          splits: w.splits,
        }));

      const runs = [...relayRuns, ...localRuns];
      const ranked = RACES.map((race) => ({ race, efforts: rankRace(runs, race) }));
      const authors = [...new Set(ranked.flatMap((r) => r.efforts.map((e) => e.pubkey)))];
      const profiles = await fetchProfiles(authors);

      const board: WeeklyLeaderboard = {
        weekStart,
        boards: ranked.map(({ race, efforts }) => ({
          key: race.key,
          title: race.title,
          label: race.label,
          entries: efforts.map((e, i) => {
            const npub = nip19.npubEncode(e.pubkey);
            const profile = profiles.get(e.pubkey);
            return {
              rank: i + 1,
              npub,
              name: profile?.name ?? shortNpub(npub),
              picture: profile?.picture,
              seconds: e.seconds,
              formattedScore: formatRaceTime(e.seconds),
            };
          }),
        })),
      };
      await unifiedCache.set(CACHE_KEY, board, CACHE_TTL_MS);
      return board;
    } catch (error) {
      console.warn('[Leaderboard] refresh failed:', error);
      return (await this.getCached()) ?? { weekStart, boards: [] };
    }
  }
}

export const NostrLeaderboardService = new NostrLeaderboardServiceClass();
