/**
 * Verifies habits/journal are a backup pass-through (2026-12-08):
 * the services are gone, backup reads raw lists, restore merges them whole.
 *
 * Run: npx tsx scripts/verify/verify-legacy-backup-lists.ts
 */
import { readFileSync, existsSync } from 'fs';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};
const read = (p: string) => readFileSync(p, 'utf8');

for (const f of [
  'src/services/habits', 'src/services/journal', 'src/types/timeline.ts', 'src/types/journal.ts',
]) check(!existsSync(f), `${f} is gone`);

const lists = read('src/services/backup/legacyBackupLists.ts');
check(lists.includes("'@runstr:habits_data'") && lists.includes("'@runstr:journal_entries'"), 'same storage keys as the old services');
check(/habits: \[\.\.\.existing, \.\.\.added\]/.test(lists), 'restored habits are saved whole (check-ins kept)');

const backup = read('src/services/backup/BackupService.ts');
check((backup.match(/readLegacyHabits\(\)/g) || []).length === 2 && (backup.match(/readLegacyJournal\(\)/g) || []).length === 2,
  'backup stats and payload read the raw lists');

const restore = read('src/services/backup/RestoreService.ts');
check(restore.includes('mergeLegacyHabits(backup.payload.habits)') && restore.includes('mergeLegacyJournal(backup.payload.journal)'),
  'restore merges both lists');
check(!/createHabit|createEntry/.test(restore), 'restore no longer rebuilds habits by name only');

const group = read('src/components/profile/shared/MonthlyWorkoutGroup.tsx');
check(!/TimelineItem|renderTimelineItem|journalEntries/.test(group), 'History month group has no journal/habit mode');

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
