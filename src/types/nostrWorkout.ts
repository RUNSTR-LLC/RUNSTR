/**
 * A workout read back from a kind 1301 note (see fitness/parse1301.ts).
 */

import type { Workout } from './workout';
import type { Split } from '../services/activity/SplitTrackingService';

// Extended workout interface for Nostr data
export interface NostrWorkout extends Workout {
  source: 'nostr';
  nostrEventId: string;
  nostrPubkey: string;
  nostrCreatedAt: number;
  elevationGain?: number;
  elevationLoss?: number;
  splits?: Split[];
  unitSystem: 'metric' | 'imperial';
  sourceApp?: string;
  location?: string;
  // The note's 'source' tag
  dataSource?: 'gps' | 'manual' | 'healthkit' | 'RUNSTR';
}

// Export consolidated types for external use
export type { Workout, WorkoutType } from './workout';
