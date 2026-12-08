/**
 * Verifies the 2026-12-08 fixes (static checks):
 * 1. Apple Health: unknown workout types become 'other', never 'running'
 * 2. Launch: a failed npub read is retried before showing Login
 * 3. Settings → Import uses the bulk, deduped save (one path for 1301 merges)
 *
 * Run: npx tsx scripts/verify/verify-import-fixes.ts
 */
import { readFileSync } from 'fs';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};
const read = (p: string) => readFileSync(p, 'utf8');

const hk = read('src/services/fitness/healthKitService.ts');
check(hk.includes("HK_WORKOUT_TYPE_MAP[code] ?? 'other'"), '1. unmapped HealthKit codes fall back to other');
check(!/\|\| 'running'|= 'running';/.test(hk), '1. no running fallback left in healthKitService');
const map = hk.slice(hk.indexOf('const HK_WORKOUT_TYPE_MAP'), hk.indexOf('const mapHKType'));
const runningCodes = [...map.matchAll(/(\d+): 'running'/g)].map((m) => Number(m[1]));
check(runningCodes.join(',') === '37,71', `1. only running (37) and wheelchairRunPace (71) map to running [${runningCodes}]`);
check(/73: 'gym'/.test(map) && !/25: /.test(map), '1. mixedCardio is 73; hockey (25) is no longer gym');
check((hk.match(/HK_WORKOUT_TYPE_MAP\[/g) || []).length === 1, '1. every HealthKit type lookup goes through mapHKType');
const hist = read('src/components/profile/tabs/useHealthAppWorkouts.ts');
check(hist.includes('mapHKType(w.workoutActivityType)') && !hist.includes("|| 'running'"), '1. History recomputes cached Apple Health types');

const auth = read('src/contexts/AuthContext.tsx');
check(auth.includes('const storedNpub = await readNpubWithRetry()'), '2. launch reads the npub with one retry');
check(/catch \(error\)[\s\S]{0,200}setTimeout[\s\S]{0,100}getItem\('@runstr:npub'\)/.test(auth), '2. retry happens only after a thrown read');
check(auth.includes('(await getUserNostrIdentifiers()) ?? (await getUserNostrIdentifiers())'), '2. identifiers read retried once');

const imp = read('src/services/fitness/Nostr1301ImportService.ts');
const storage = read('src/services/fitness/LocalWorkoutStorageService.ts');
check((imp.match(/this\.mergeIntoLocal\(/g) || []).length === 2, '3. manual import and backfill share mergeIntoLocal');
check(imp.includes('saveImportedNostrWorkoutsBulk') && !imp.includes('saveImportedNostrWorkout('), '3. no per-run save in the import service');
check(!storage.includes('async saveImportedNostrWorkout('), '3. the O(n²) per-run save is deleted');
check(read('src/components/backup/ImportDataModal.tsx').includes('importUserHistory(npub)'), '3. Settings → Import still calls importUserHistory');

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
