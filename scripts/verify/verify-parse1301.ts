/**
 * Golden check for reading kind 1301 notes back (parse1301.ts). Behavior was
 * matched against the old Nuclear1301Service on 7 fixture notes on 2026-12-08.
 *
 * Run: npx tsx scripts/verify/verify-parse1301.ts
 */
import { readFileSync, existsSync } from 'fs';
import { parse1301Event } from '../../src/services/fitness/parse1301';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};
const T = 1793516400;
const ev = (tags: string[][]) => ({ id: 'e1', pubkey: 'ab'.repeat(32), created_at: T + 3000, tags });

const own = parse1301Event(ev([['exercise', 'running'], ['duration', '00:30:34'], ['distance', '5.12', 'km'],
  ['split', '1', '00:05:30'], ['split', '2', '00:10:55'], ['split_pace', '2', '325'], ['workout_start_time', String(T)]]));
check(own.type === 'running' && own.duration === 1834 && own.distance === 5120, 'RUNSTR note: type, duration, distance');
check(own.startTime === new Date(T * 1000).toISOString(), 'start time from workout_start_time, not publish time');
check(own.splits?.length === 2 && own.splits[1].splitTime === 325 && own.splits[1].pace === 325, 'splits and split paces');

const powr = parse1301Event(ev([['exercise', 'run'], ['duration', '1800'], ['distance', '3.1', 'mi']]));
check(powr.type === 'running' && powr.duration === 1800 && Math.round(powr.distance!) === 4989, "other client: 'run', raw seconds, miles");
check(parse1301Event(ev([['duration', '00:25:00'], ['distance', '5', 'km']])).type === 'running', 'missing type inferred from pace');
check(parse1301Event(ev([])).nostrEventId === 'e1', 'an empty note still becomes an entry');

check(!existsSync('src/services/fitness/Nuclear1301Service.ts'), 'Nuclear1301Service is gone');
const imp = readFileSync('src/services/fitness/Nostr1301ImportService.ts', 'utf8');
check((imp.match(/this\.fetchUserWorkouts\(pubkey\)/g) || []).length === 2, 'backfill and manual import share one fetch');

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
