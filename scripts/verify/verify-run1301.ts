/**
 * Golden check for a run's kind 1301 note (run1301.ts). The expected output
 * was produced by the pre-2026-12-08 multi-activity builder, so a change here
 * changes what other clients (Amethyst, POWR, Chachi) and the zapper see.
 *
 * Run: npx tsx scripts/verify/verify-run1301.ts
 */
import { buildRun1301 } from '../../src/services/nostr/run1301';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};

const run = {
  id: 'w1', type: 'running', userId: 'u', source: 'gps', duration: 1834,
  startTime: '2026-11-01T07:00:00.000Z', endTime: '2026-11-01T07:30:34.000Z',
  distance: 5123, calories: 410.6, elevationGain: 32.4, elevationLoss: 30.1,
  splits: [{ number: 1, elapsedTime: 330, splitTime: 330 }, { number: 2, elapsedTime: 655, splitTime: 325 }],
  positions: [{}, {}, {}], pauseCount: 2, unitSystem: 'metric',
} as any;

const out = buildRun1301(run, '9.9.9');
check(JSON.stringify(out.tags) === JSON.stringify([
  ['d', 'w1'], ['title', 'Running Workout'], ['exercise', 'running'], ['duration', '00:30:34'],
  ['source', 'gps'], ['client', 'RUNSTR', '9.9.9'], ['t', 'Running'], ['distance', '5.12', 'km'],
  ['elevation_gain', '32', 'm'], ['calories', '411'], ['split', '1', '00:05:30'], ['split', '2', '00:10:55'],
  ['split_pace', '1', '330'], ['split_pace', '2', '325'], ['avg_pace', '05:27', 'min/km'],
  ['elevation_loss', '30', 'm'], ['data_points', '3'], ['recording_pauses', '2'],
  ['workout_start_time', '1793516400'],
]), 'metric run tags match the golden output');
check(out.content === 'Completed a run with RUNSTR!' && out.createdAt === 1793516400, 'content and created_at');

const imp = buildRun1301({ ...run, unitSystem: 'imperial' }, '9.9.9').tags;
check(JSON.stringify(imp.find((t) => t[0] === 'distance')) === '["distance","3.18","mi"]', 'imperial distance in miles');
check(JSON.stringify(imp.find((t) => t[0] === 'avg_pace')) === '["avg_pace","08:47","min/mi"]', 'imperial pace per mile');
check(buildRun1301({ ...run, notes: 'Hilly' }, 'x').content === 'Hilly', "runner's notes become the content");
check(buildRun1301({ ...run, source: 'manual' }, 'x').tags[4][1] === 'manual', 'manual runs are tagged source=manual');

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
