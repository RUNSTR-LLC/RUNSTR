/**
 * Builds the tags and content of a run's kind 1301 note. Pure: no Nostr or
 * React Native imports, so it can be checked with `npx tsx`.
 *
 * Format: docs/KIND_1301_SPEC.md. RUNSTR only tracks and publishes runs.
 */

import type { Workout } from '../../types/workout';
import type { Split } from '../activity/SplitTrackingService';

export interface PublishableWorkout extends Workout {
  elevationGain?: number;
  elevationLoss?: number;
  unitSystem?: 'metric' | 'imperial';
  nostrEventId?: string;
  sourceApp?: string;
  canSyncToNostr?: boolean;
  notes?: string;
  splits?: Split[];
  positions?: { latitude: number; longitude: number; timestamp: number }[];
  pauseCount?: number;
}

/**
 * Only these tags are ever published. Default-deny: a tag added to the
 * builder later stays private until it is listed here. Reward, routing and
 * anti-cheat tags must never be added.
 */
const PUBLIC_TAGS = new Set([
  'd', 'title', 'exercise', 'duration', 'source', 'client', 't', 'distance',
  'elevation_gain', 'elevation_loss', 'calories', 'steps', 'split',
  'split_pace', 'avg_pace', 'data_points', 'recording_pauses',
  'workout_start_time',
]);

const pad = (n: number) => n.toString().padStart(2, '0');

/** HH:MM:SS */
export const formatDurationHHMMSS = (seconds: number): string =>
  `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(Math.floor(seconds % 60))}`;

/** MM:SS */
const formatPaceMMSS = (seconds: number): string =>
  `${pad(Math.floor(seconds / 60))}:${pad(Math.floor(seconds % 60))}`;

const toUnixSeconds = (input: string | Date | number): string => {
  let ms: number;
  if (typeof input === 'string') ms = new Date(input).getTime();
  else if (typeof input === 'number') ms = input < 10000000000 ? input * 1000 : input;
  else if (input instanceof Date) ms = input.getTime();
  else ms = Date.now();
  return Math.floor(ms / 1000).toString();
};

const imperialHeight = (meters: number, imperial: boolean): [string, string] =>
  imperial ? [Math.round(meters * 3.28084).toString(), 'ft'] : [Math.round(meters).toString(), 'm'];

function buildTags(workout: PublishableWorkout, clientVersion: string): string[][] {
  const imperial = workout.unitSystem === 'imperial';
  const isManual =
    (workout as any).isManualEntry === true ||
    (workout as any).source === 'manual_entry' ||
    (workout as any).source === 'manual';

  const tags: string[][] = [
    ['d', workout.id],
    ['title', 'Running Workout'],
    ['exercise', 'running'],
    ['duration', formatDurationHHMMSS(workout.duration)],
    ['source', isManual ? 'manual' : 'gps'],
    ['client', 'RUNSTR', clientVersion],
    ['t', 'Running'],
  ];

  if (workout.distance && workout.distance > 0) {
    const km = (workout.distance / 1000).toFixed(2);
    tags.push(imperial
      ? ['distance', (parseFloat(km) * 0.621371).toFixed(2), 'mi']
      : ['distance', km, 'km']);
  }
  if (workout.elevationGain && workout.elevationGain > 0) {
    tags.push(['elevation_gain', ...imperialHeight(workout.elevationGain, imperial)]);
  }
  if (workout.calories && workout.calories > 0) {
    tags.push(['calories', Math.round(workout.calories).toString()]);
  }
  const steps = (workout.metadata as any)?.steps;
  if (steps && typeof steps === 'number' && steps > 0) {
    tags.push(['steps', steps.toString()]);
  }

  const splits = workout.splits ?? [];
  if (splits.length > 0) {
    for (const s of splits) tags.push(['split', s.number.toString(), formatDurationHHMMSS(s.elapsedTime)]);
    for (const s of splits) tags.push(['split_pace', s.number.toString(), Math.round(s.splitTime).toString()]);
    // Split paces are seconds per km; convert the average for imperial users
    const avgPerKm = splits.reduce((sum, s) => sum + s.splitTime, 0) / splits.length;
    tags.push(imperial
      ? ['avg_pace', formatPaceMMSS(avgPerKm * 1.60934), 'min/mi']
      : ['avg_pace', formatPaceMMSS(avgPerKm), 'min/km']);
  }

  if (workout.elevationLoss && workout.elevationLoss > 0) {
    tags.push(['elevation_loss', ...imperialHeight(workout.elevationLoss, imperial)]);
  }
  if (workout.positions && workout.positions.length > 0) {
    tags.push(['data_points', workout.positions.length.toString()]);
  }
  if (workout.pauseCount !== undefined) {
    tags.push(['recording_pauses', workout.pauseCount.toString()]);
  }
  if (workout.startTime) {
    tags.push(['workout_start_time', toUnixSeconds(workout.startTime)]);
  }

  return tags.filter((t) => PUBLIC_TAGS.has(t[0]));
}

/** The note text: the runner's own notes when present, else a stock line. */
function buildContent(workout: PublishableWorkout): string {
  if (workout.notes) return workout.notes;
  if (workout.metadata?.notes && workout.metadata.notes.length > 0) return workout.metadata.notes;
  return 'Completed a run with RUNSTR!';
}

export function buildRun1301(
  workout: PublishableWorkout,
  clientVersion: string
): { tags: string[][]; content: string; createdAt: number } {
  return {
    tags: buildTags(workout, clientVersion),
    content: buildContent(workout),
    createdAt: workout.startTime
      ? Math.floor(new Date(workout.startTime).getTime() / 1000)
      : Math.floor(Date.now() / 1000),
  };
}
