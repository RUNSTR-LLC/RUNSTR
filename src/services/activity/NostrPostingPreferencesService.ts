/**
 * NostrPostingPreferencesService - whether a finished run auto-publishes as a
 * kind 1301 note (Settings > Nostr). Default on. The run is saved on the phone
 * either way.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTO_POST_KEY = '@runstr:auto_post_nostr';

export class NostrPostingPreferencesService {
  private static cachedAutoPost: boolean | null = null;

  /** Whether finished runs auto-publish to Nostr. Default true. */
  static async isAutoPostEnabled(): Promise<boolean> {
    if (this.cachedAutoPost !== null) return this.cachedAutoPost;
    try {
      const stored = await AsyncStorage.getItem(AUTO_POST_KEY);
      // Default ON (null -> true); only an explicit opt-out disables it.
      this.cachedAutoPost = stored !== 'false';
      return this.cachedAutoPost;
    } catch (error) {
      // Fail closed: if we can't read the preference we can't rule out an
      // explicit opt-out, so don't publish.
      console.error('[NostrPosting] Error loading autoPost preference:', error);
      return false;
    }
  }

  static async setAutoPostEnabled(enabled: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(AUTO_POST_KEY, String(enabled));
      this.cachedAutoPost = enabled;
    } catch (error) {
      console.error('[NostrPosting] Error saving autoPost preference:', error);
      throw error;
    }
  }
}
