/**
 * Habits and journal entries from older installs.
 *
 * The app no longer shows or edits them. They ride along in the encrypted
 * 30078 backup untouched, so republishing the backup never drops them and a
 * restore brings them back exactly as saved (check-ins included).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export type LegacyHabit = { id: string; name: string } & Record<string, unknown>;
export type LegacyJournalEntry = { id: string; date: string } & Record<string, unknown>;

const HABITS_KEY = '@runstr:habits_data'; // stored as { habits, lastUpdated }
const JOURNAL_KEY = '@runstr:journal_entries'; // stored as an array

const parse = (raw: string | null): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const asArray = <T>(value: unknown): T[] => (Array.isArray(value) ? value : []);

export async function readLegacyHabits(): Promise<LegacyHabit[]> {
  const data = parse(await AsyncStorage.getItem(HABITS_KEY)) as { habits?: unknown } | null;
  return asArray<LegacyHabit>(data?.habits);
}

export async function readLegacyJournal(): Promise<LegacyJournalEntry[]> {
  return asArray<LegacyJournalEntry>(parse(await AsyncStorage.getItem(JOURNAL_KEY)));
}

type MergeResult = { imported: number; skipped: number };

/** Adds backed-up habits whose name is not already on the phone. */
export async function mergeLegacyHabits(incoming: LegacyHabit[]): Promise<MergeResult> {
  const existing = await readLegacyHabits();
  const names = new Set(existing.map((h) => String(h.name).toLowerCase()));
  const added = incoming.filter((h) => h?.name && !names.has(String(h.name).toLowerCase()));
  if (added.length) {
    await AsyncStorage.setItem(
      HABITS_KEY,
      JSON.stringify({ habits: [...existing, ...added], lastUpdated: new Date().toISOString() })
    );
  }
  return { imported: added.length, skipped: incoming.length - added.length };
}

/** Adds backed-up journal entries for dates not already on the phone. */
export async function mergeLegacyJournal(incoming: LegacyJournalEntry[]): Promise<MergeResult> {
  const existing = await readLegacyJournal();
  const dates = new Set(existing.map((e) => e.date));
  const added = incoming.filter((e) => e?.date && !dates.has(e.date));
  if (added.length) {
    const merged = [...existing, ...added].sort((a, b) => b.date.localeCompare(a.date));
    await AsyncStorage.setItem(JOURNAL_KEY, JSON.stringify(merged));
  }
  return { imported: added.length, skipped: incoming.length - added.length };
}
