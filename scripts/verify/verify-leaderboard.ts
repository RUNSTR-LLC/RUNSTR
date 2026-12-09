/**
 * Weekly running leaderboard (2026-12-09): ranking math and wiring.
 *
 * Run: npx tsx scripts/verify/verify-leaderboard.ts
 */
import { readFileSync, existsSync } from 'fs';
import {
  bestEffortSeconds, rankRace, formatRaceTime, startOfWeekSeconds, splitLengthMeters, RACES,
} from '../../src/services/leaderboard/bestEfforts';
import { parse1301Event } from '../../src/services/fitness/parse1301';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};
const km = (n: number, pace: number) =>
  Array.from({ length: n }, (_, i) => ({ number: i + 1, elapsedTime: (i + 1) * pace }));

// Exact split, interpolation, no splits
check(bestEffortSeconds({ pubkey: 'a', distanceMeters: 5020, durationSeconds: 1510, splits: km(5, 300) }, 5000) === 1500, '5K from the 5th km split');
check(bestEffortSeconds({ pubkey: 'a', distanceMeters: 10500, durationSeconds: 3200, splits: km(10, 310) }, 5000) === 1550, 'a 10K run also ranks on the 5K board');
check(bestEffortSeconds({ pubkey: 'a', distanceMeters: 21500, durationSeconds: 6500, splits: km(21, 300) }, 21097.5) === 6329, 'half: interpolates past the 21st split');
check(bestEffortSeconds({ pubkey: 'a', distanceMeters: 6000, durationSeconds: 1800 }, 5000) === 1500, 'no splits: average pace');
check(bestEffortSeconds({ pubkey: 'a', distanceMeters: 4900, durationSeconds: 1500, splits: km(4, 300) }, 5000) === null, 'too short: not ranked');

// Imperial runs record a split per mile
const miles = Array.from({ length: 3 }, (_, i) => ({ number: i + 1, elapsedTime: (i + 1) * 480 }));
check(splitLengthMeters(5200, 3) > 1600 && splitLengthMeters(5200, 5) === 1000, 'split length: miles vs km');
check(bestEffortSeconds({ pubkey: 'a', distanceMeters: 5200, durationSeconds: 1560, splits: miles }, 5000) === 1491, '5K from mile splits (3 mi + 0.107 mi)');

// Ranking: one best per runner, fastest first, world-record floor
const board = rankRace([
  { pubkey: 'slow', distanceMeters: 5000, durationSeconds: 1800 },
  { pubkey: 'fast', distanceMeters: 5000, durationSeconds: 1200 },
  { pubkey: 'fast', distanceMeters: 5000, durationSeconds: 1100 },
  { pubkey: 'fake', distanceMeters: 5000, durationSeconds: 600 },
], RACES[0]);
check(JSON.stringify(board) === JSON.stringify([{ pubkey: 'fast', seconds: 1100 }, { pubkey: 'slow', seconds: 1800 }]), 'best per runner, sorted, faster-than-WR dropped');

check(formatRaceTime(1500) === '25:00' && formatRaceTime(5025) === '1:23:45', 'time formatting');
const monday = new Date(startOfWeekSeconds(new Date(2026, 11, 10, 15)) * 1000); // Thu Dec 10
check(monday.getDay() === 1 && monday.getDate() === 7 && monday.getHours() === 0, 'week starts Monday 00:00 local');
check(new Date(startOfWeekSeconds(new Date(2026, 11, 13, 23)) * 1000).getDate() === 7, 'Sunday belongs to the week that started Monday');

// A real RUNSTR note parses into a rankable run
const note = parse1301Event({ id: 'e', pubkey: 'p', created_at: 1, tags: [
  ['exercise', 'running'], ['duration', '00:26:00'], ['distance', '5.10', 'km'],
  ...km(5, 305).map((s) => ['split', String(s.number), `00:${String(Math.floor(s.elapsedTime / 60)).padStart(2, '0')}:${String(s.elapsedTime % 60).padStart(2, '0')}`]),
] });
check(bestEffortSeconds({ pubkey: 'p', distanceMeters: note.distance!, durationSeconds: note.duration, splits: note.splits }, 5000) === 1525, 'RUNSTR note -> 5K 25:25');

// Wiring
const nav = readFileSync('src/navigation/BottomTabNavigator.tsx', 'utf8');
check(nav.includes('name="Leaderboard"') && nav.includes('component={LeaderboardScreen}') && !nav.includes("display: 'none'"), 'Leaderboard tab is back and the tab bar is visible');
const svc = readFileSync('src/services/leaderboard/NostrLeaderboardService.ts', 'utf8');
check(svc.includes("'#t': ['Running', 'running']") && svc.includes('since: weekStart'), 'queries running notes since Monday');
check((svc.match(/limit: /g) || []).length === 2, 'both relay queries carry a limit (relays return nothing without one)');
check(svc.includes('[...ndk.pool.relays.keys()]'), 'asks every relay in the pool, not just the connected ones');
check(!/supabase-js|supabase\.co|SUPABASE_URL/i.test(svc) && !existsSync('src/services/competition'), 'no Supabase anywhere in the leaderboard');

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
