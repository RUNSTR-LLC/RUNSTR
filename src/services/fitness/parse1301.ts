/**
 * Turns one kind 1301 note into a NostrWorkout. Pure (no Nostr or React
 * Native imports) so it can be checked with `npx tsx`.
 *
 * Lenient on purpose: notes from other clients (POWR, Amethyst) use different
 * tag names and formats, and every 1301 becomes a workout even when fields
 * are missing. Types are normalized ('run' -> 'running') or inferred from
 * distance and pace.
 */

import type { NostrWorkout } from '../../types/nostrWorkout';
import type { Split } from '../activity/SplitTrackingService';
import { inferActivityTypeSimple, normalizeActivityType } from '../../utils/activityInference';
import { resolveWorkoutStartSeconds } from '../../utils/resolveWorkoutStartTime';

export interface Raw1301Event {
  id: string;
  pubkey: string;
  created_at: number;
  tags?: string[][];
}

export function parse1301Event(event: Raw1301Event): NostrWorkout {
  try {
    return parseTags(event);
  } catch (error) {
    console.warn(`[parse1301] unparseable note ${event.id}:`, error);
    // Keep a bare 'other' entry; still honor workout_start_time for dedup
    const fallbackTags = event.tags || [];
    const fallbackStartSeconds = resolveWorkoutStartSeconds(
      fallbackTags,
      event.created_at
    );
    return {
      id: event.id,
      userId: 'nostr_user',
      type: 'other' as any,
      startTime: new Date(fallbackStartSeconds * 1000).toISOString(),
      endTime: new Date((fallbackStartSeconds + 60) * 1000).toISOString(),
      duration: 0,
      distance: 0,
      calories: 0,
      source: 'nostr',
      nostrEventId: event.id,
      nostrPubkey: event.pubkey,
      nostrCreatedAt: event.created_at,
      unitSystem: 'metric' as const,
      syncedAt: new Date().toISOString(),
    };
  }
}

function parseTags(event: Raw1301Event): NostrWorkout {
  const tags = event.tags || [];
  let workoutType = 'unknown';
  let duration = 0;
  let distance = 0;
  let calories = 0;
  let sets = 0;
  let reps = 0;
  let weight = 0;
  let mealType: string | undefined;
  let mealSize: string | undefined;
  // Data source tracking (for filtering manual entries from competitions)
  let dataSource: 'gps' | 'manual' | 'healthkit' | 'RUNSTR' | undefined;
  // NEW: Elevation, pace, splits parsing
  let elevationGain = 0;
  let elevationLoss = 0;
  let pace = 0; // seconds per km
  const splits: Split[] = [];
  const splitPaces: Record<number, number> = {}; // Temporary storage for split paces

  // Parse tags with support for both runstr and other formats
  for (const tag of tags) {
    // Exercise/activity type - support multiple tag names
    if (tag[0] === 'exercise' && tag[1]) workoutType = tag[1];
    if (tag[0] === 'type' && tag[1]) workoutType = tag[1];
    if (tag[0] === 'activity' && tag[1]) workoutType = tag[1];

    // Duration - support both HH:MM:SS string and raw seconds
    if (tag[0] === 'duration' && tag[1]) {
      const timeStr = tag[1];
      // Check if it's HH:MM:SS format (runstr style)
      if (timeStr.includes(':')) {
        const parts = timeStr
          .split(':')
          .map((p: string) => parseInt(p) || 0);
        if (parts.length === 3) {
          duration = parts[0] * 3600 + parts[1] * 60 + parts[2]; // HH:MM:SS to seconds
        } else if (parts.length === 2) {
          duration = parts[0] * 60 + parts[1]; // MM:SS to seconds
        }
      } else {
        // Raw seconds value
        duration = parseInt(timeStr) || 0;
      }
    }

    // Distance - support with or without unit (tag[2])
    if (tag[0] === 'distance' && tag[1]) {
      const distValue = parseFloat(tag[1]) || 0;
      const unit = tag[2] || 'km';
      // Convert to meters for internal storage
      if (unit === 'km') {
        distance = distValue * 1000;
      } else if (unit === 'mi' || unit === 'miles') {
        distance = distValue * 1609.344;
      } else if (unit === 'm') {
        distance = distValue;
      } else {
        // Assume km if no unit specified
        distance = distValue * 1000;
      }
    }

    // Calories
    if (tag[0] === 'calories' && tag[1])
      calories = parseInt(tag[1]) || 0;

    // Sets (for strength training)
    if (tag[0] === 'sets' && tag[1]) sets = parseInt(tag[1]) || 0;

    // Reps (for strength training)
    if (tag[0] === 'reps' && tag[1]) reps = parseInt(tag[1]) || 0;

    // Weight (for strength training, optional unit tag[2])
    if (tag[0] === 'weight' && tag[1]) {
      weight = parseFloat(tag[1]) || 0;
      // Note: Unit is in tag[2] but we'll default to lbs
    }

    // Meal type (for diet workouts)
    if (tag[0] === 'meal_type' && tag[1]) {
      mealType = tag[1];
    }

    // Meal size (for diet workouts)
    if (tag[0] === 'meal_size' && tag[1]) {
      mealSize = tag[1];
    }

    // NEW: Elevation gain parsing (supports meters and feet)
    if (tag[0] === 'elevation_gain' && tag[1]) {
      const value = parseFloat(tag[1]) || 0;
      const unit = tag[2] || 'm';
      // Convert feet to meters if needed
      elevationGain = unit === 'ft' ? value * 0.3048 : value;
    }

    // NEW: Elevation loss parsing
    if (tag[0] === 'elevation_loss' && tag[1]) {
      const value = parseFloat(tag[1]) || 0;
      const unit = tag[2] || 'm';
      elevationLoss = unit === 'ft' ? value * 0.3048 : value;
    }

    // NEW: Average pace parsing (formats: "05:24" MM:SS or raw seconds)
    if (tag[0] === 'avg_pace' && tag[1]) {
      const paceStr = tag[1];
      if (paceStr.includes(':')) {
        const parts = paceStr.split(':').map((p: string) => parseInt(p) || 0);
        if (parts.length === 2) {
          pace = parts[0] * 60 + parts[1]; // MM:SS to seconds
        }
      } else {
        pace = parseInt(paceStr) || 0;
      }
    }

    // NEW: Split elapsed time parsing (format: ['split', '1', '00:05:12'])
    if (tag[0] === 'split' && tag[1] && tag[2]) {
      const splitNum = parseInt(tag[1]);
      const elapsedStr = tag[2];
      let elapsedTime = 0;
      if (elapsedStr.includes(':')) {
        const parts = elapsedStr.split(':').map((p: string) => parseInt(p) || 0);
        if (parts.length === 3) {
          elapsedTime = parts[0] * 3600 + parts[1] * 60 + parts[2];
        } else if (parts.length === 2) {
          elapsedTime = parts[0] * 60 + parts[1];
        }
      } else {
        elapsedTime = parseInt(elapsedStr) || 0;
      }
      // Store basic split data (pace will be merged later)
      const prevSplit = splits.find(s => s.number === splitNum - 1);
      const prevElapsed = prevSplit ? prevSplit.elapsedTime : 0;
      splits.push({
        number: splitNum,
        distanceKm: splitNum,
        elapsedTime,
        splitTime: elapsedTime - prevElapsed,
        pace: 0, // Will be set from split_pace or calculated
        timestamp: 0,
      });
    }

    // NEW: Split pace parsing (format: ['split_pace', '1', '312'])
    if (tag[0] === 'split_pace' && tag[1] && tag[2]) {
      const splitNum = parseInt(tag[1]);
      const splitPace = parseInt(tag[2]) || 0;
      splitPaces[splitNum] = splitPace;
    }

    // Source identification (to identify RUNSTR posts and manual entries)
    if (tag[0] === 'source' && tag[1]) {
      // Capture source value for filtering manual entries from competitions
      const sourceValue = tag[1].toLowerCase();
      if (sourceValue === 'manual') {
        dataSource = 'manual';
      } else if (sourceValue === 'gps') {
        dataSource = 'gps';
      } else if (sourceValue === 'healthkit') {
        dataSource = 'healthkit';
      } else if (sourceValue === 'runstr') {
        dataSource = 'RUNSTR';
      }
    }
  }

  // Merge split paces into splits
  for (const split of splits) {
    if (splitPaces[split.number]) {
      split.pace = splitPaces[split.number];
    } else if (split.splitTime > 0) {
      // Calculate pace from splitTime if not provided
      split.pace = split.splitTime; // For 1km splits, splitTime = pace
    }
  }
  // Sort splits by number
  splits.sort((a, b) => a.number - b.number);

  // Normalize and infer activity type if needed
  // First try to normalize the parsed type (handles 'run' -> 'running', etc.)
  let finalType = workoutType !== 'unknown'
    ? normalizeActivityType(workoutType)
    : 'unknown';

  // If still unknown or 'other', try to infer from metrics
  if (finalType === 'unknown' || finalType === 'other') {
    finalType = inferActivityTypeSimple({
      distance,
      duration,
      pace: pace > 0 ? pace : undefined,
      elevationGain: elevationGain > 0 ? elevationGain : undefined,
    });
  }

  // Prefer the workout_start_time tag over created_at (publish time) —
  // see resolveWorkoutStartSeconds for why this matters for dedup.
  const startSeconds = resolveWorkoutStartSeconds(tags, event.created_at);

  // Every 1301 becomes a workout, even if all fields are missing or zero
  const workout: NostrWorkout = {
    id: event.id,
    userId: 'nostr_user', // Generic for tab display
    type: finalType as any,
    startTime: new Date(startSeconds * 1000).toISOString(),
    endTime: new Date(
      (startSeconds + Math.max(duration, 60)) * 1000
    ).toISOString(), // duration is already in seconds
    duration: duration, // Duration in seconds
    distance: distance, // Distance in meters
    calories: calories,
    pace: pace > 0 ? pace : undefined, // NEW: Average pace (seconds per km)
    sets: sets > 0 ? sets : undefined, // Strength training
    reps: reps > 0 ? reps : undefined, // Strength training
    weight: weight > 0 ? weight : undefined, // Strength training
    mealType: mealType as any, // Diet tracking
    mealSize: mealSize as any, // Diet tracking
    // NEW: Elevation data
    elevationGain: elevationGain > 0 ? elevationGain : undefined,
    elevationLoss: elevationLoss > 0 ? elevationLoss : undefined,
    // NEW: Splits data
    splits: splits.length > 0 ? splits : undefined,
    // Data source for competition filtering (manual entries excluded from leaderboards)
    dataSource: dataSource,
    source: 'nostr',
    nostrEventId: event.id,
    nostrPubkey: event.pubkey,
    nostrCreatedAt: event.created_at,
    unitSystem: 'metric' as const,
    syncedAt: new Date().toISOString(),
  };

  return workout;
}
