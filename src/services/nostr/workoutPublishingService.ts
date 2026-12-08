/**
 * WorkoutPublishingService - signs and publishes a run as a kind 1301 note.
 *
 * Tags and content come from run1301.ts. Publishing is best-effort: local
 * storage is the source of truth, so this never throws into the save path.
 * Callers go through publishRun(), which records the result.
 */

import { GlobalNDKService } from './GlobalNDKService';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NDKSigner } from '@nostr-dev-kit/ndk';
import Constants from 'expo-constants';
import { withTimeout, NOSTR_TIMEOUTS } from '../../utils/nostrTimeout';
import { buildRun1301, type PublishableWorkout } from './run1301';

export type { PublishableWorkout } from './run1301';

export interface WorkoutPublishResult {
  success: boolean;
  eventId?: string;
}

export class WorkoutPublishingService {
  private static instance: WorkoutPublishingService;

  private constructor() {}

  static getInstance(): WorkoutPublishingService {
    if (!WorkoutPublishingService.instance) {
      WorkoutPublishingService.instance = new WorkoutPublishingService();
    }
    return WorkoutPublishingService.instance;
  }

  async postWorkout(
    workout: PublishableWorkout,
    signer: NDKSigner,
    _userId: string
  ): Promise<WorkoutPublishResult> {
    const eventId = await this.publishWorkout1301(workout, signer);
    return { success: !!eventId, eventId: eventId || undefined };
  }

  /** @returns the published event id, or null on any failure (never throws). */
  async publishWorkout1301(
    workout: PublishableWorkout,
    signer: NDKSigner
  ): Promise<string | null> {
    try {
      const ndk = await GlobalNDKService.getInstance();
      const { tags, content, createdAt } = buildRun1301(
        workout,
        Constants.expoConfig?.version || '1.6.5'
      );

      const ndkEvent = new NDKEvent(ndk);
      ndkEvent.kind = 1301;
      ndkEvent.content = content;
      ndkEvent.tags = tags;
      ndkEvent.created_at = createdAt;

      // Amber (external signer) needs a longer timeout for user approval.
      const isAmberSigner =
        signer.constructor.name === 'AmberNDKSigner' ||
        (signer as any).AMBER_TIMEOUT_MS !== undefined;
      await withTimeout(
        ndkEvent.sign(signer),
        isAmberSigner ? NOSTR_TIMEOUTS.SIGN_AMBER : NOSTR_TIMEOUTS.SIGN,
        'Workout 1301 signing'
      );

      if (!(await GlobalNDKService.waitForMinimumConnection(1, 5000))) {
        console.warn('[WorkoutPublishing] No relays connected — attempting 1301 publish anyway');
      }

      const published = await withTimeout(
        ndkEvent.publish(),
        NOSTR_TIMEOUTS.PUBLISH,
        'Workout 1301 publishing'
      );
      const relayCount = published?.size ?? 0;
      if (relayCount === 0) {
        throw new Error('Published 1301 to 0 relays — no relay connections');
      }

      console.log(`📡 Published kind 1301 to ${relayCount} relay(s): ${ndkEvent.id}`);
      return ndkEvent.id || null;
    } catch (error) {
      console.error('[WorkoutPublishing] 1301 publish failed (non-blocking):', error);
      return null;
    }
  }
}

export default WorkoutPublishingService.getInstance();
