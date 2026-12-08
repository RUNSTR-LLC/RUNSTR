/**
 * HealthKit Service - reads Apple Health workouts for History (iOS).
 * Workouts are read live when History opens; they are not stored in local
 * history or published.
 */

import { Platform, InteractionManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WorkoutData, WorkoutType } from '../../types/workout';

// Environment-based logging utility
const isDevelopment = __DEV__;
const debugLog = (message: string, ...args: any[]) => {
  if (isDevelopment) {
    console.log(message, ...args);
  }
};
const errorLog = (message: string, ...args: any[]) => {
  console.error(message, ...args); // Always log errors
};


// Import @yzlin/expo-healthkit for iOS only
let ExpoHealthKit: any = null;

if (Platform.OS === 'ios') {
  try {
    const healthKitModule = require('@yzlin/expo-healthkit');

    // Check different export patterns
    if (healthKitModule.default) {
      ExpoHealthKit = healthKitModule.default;
    } else if (healthKitModule.ExpoHealthKit) {
      ExpoHealthKit = healthKitModule.ExpoHealthKit;
    } else if (
      typeof healthKitModule === 'object' &&
      healthKitModule.isHealthDataAvailable
    ) {
      ExpoHealthKit = healthKitModule;
    } else {
      ExpoHealthKit = healthKitModule;
    }
  } catch (e) {
    errorLog(
      'HealthKit Service: Failed to import @yzlin/expo-healthkit:',
      (e as Error).message
    );
    ExpoHealthKit = null;
  }
}

// HKWorkoutActivityType codes (Apple's enum, as exposed by @yzlin/expo-healthkit).
// Anything not listed here is 'other' — never guess 'running', or non-runs
// would show in History and count toward personal records.
const HK_WORKOUT_TYPE_MAP: Record<number, WorkoutType> = {
  37: 'running',
  71: 'running', // wheelchairRunPace
  52: 'walking',
  70: 'walking', // wheelchairWalkPace
  13: 'cycling',
  74: 'cycling', // handCycling
  24: 'hiking',
  20: 'strength_training', // functionalStrengthTraining
  50: 'strength_training', // traditionalStrengthTraining
  59: 'strength_training', // coreTraining
  11: 'gym', // crossTraining
  16: 'gym', // elliptical
  35: 'gym', // rowing
  44: 'gym', // stairClimbing
  63: 'gym', // highIntensityIntervalTraining
  73: 'gym', // mixedCardio
};
export const mapHKType = (code: number): WorkoutType => HK_WORKOUT_TYPE_MAP[code] ?? 'other';

export interface HealthKitWorkout {
  UUID: string;
  id?: string; // Additional ID field for better deduplication
  startDate: string;
  endDate: string;
  duration: number;
  totalDistance?: number;
  totalEnergyBurned?: number;
  workoutActivityType: number;
  sourceName: string;
  activityType?: string; // Mapped activity type for easier comparison
}

export interface HealthKitSyncResult {
  success: boolean;
  workoutsCount?: number;
  newWorkouts?: number;
  skippedWorkouts?: number;
  error?: string;
}

export class HealthKitService {
  private static instance: HealthKitService;
  private isAuthorized = false;
  private syncInProgress = false;
  private lastSyncAt?: Date;
  private readonly DEFAULT_TIMEOUT = 60000; // 60 seconds (increased for large workout libraries)
  private readonly PERMISSION_TIMEOUT = 30000; // 30 seconds for permissions (increased for careful users)
  private isModuleAvailable: boolean = false;

  private constructor() {
    this.initializeModule();
    this.loadAuthorizationStatus();
  }

  /**
   * Load authorization status from AsyncStorage on app startup
   */
  private async loadAuthorizationStatus(): Promise<void> {
    try {
      const stored = await AsyncStorage.getItem('@healthkit:authorized');
      this.isAuthorized = stored === 'true';
      debugLog(`HealthKit: Loaded authorization status: ${this.isAuthorized}`);
    } catch (error) {
      debugLog('HealthKit: Failed to load authorization status:', error);
      this.isAuthorized = false;
    }
  }

  /**
   * Initialize HealthKit module with proper error handling
   */
  private async initializeModule() {
    if (Platform.OS !== 'ios') {
      console.log('HealthKit not available on Android');
      return;
    }

    try {
      // Lazy load with error handling
      const healthKitModule = require('@yzlin/expo-healthkit');

      // Check different export patterns
      if (healthKitModule.default) {
        ExpoHealthKit = healthKitModule.default;
      } else if (healthKitModule.ExpoHealthKit) {
        ExpoHealthKit = healthKitModule.ExpoHealthKit;
      } else if (
        typeof healthKitModule === 'object' &&
        healthKitModule.isHealthDataAvailable
      ) {
        ExpoHealthKit = healthKitModule;
      } else {
        ExpoHealthKit = healthKitModule;
      }

      this.isModuleAvailable = true;
    } catch (error) {
      console.error('Failed to load HealthKit module:', error);
      this.isModuleAvailable = false;
      ExpoHealthKit = null;
    }
  }

  /**
   * Load authorization status from AsyncStorage to persist across app restarts
   */
  static getInstance(): HealthKitService {
    if (!HealthKitService.instance) {
      HealthKitService.instance = new HealthKitService();
    }
    return HealthKitService.instance;
  }

  /**
   * Check if HealthKit is available on this device
   */
  static isAvailable(): boolean {
    return Platform.OS === 'ios' && ExpoHealthKit !== null;
  }

  /**
   * Check if module is properly loaded
   */
  isAvailable(): boolean {
    return this.isModuleAvailable && ExpoHealthKit !== null;
  }

  /**
   * Runs a HealthKit call with a timeout
   */
  private async executeWithTimeout<T>(
    operation: () => Promise<T>,
    timeoutMs: number = this.DEFAULT_TIMEOUT,
    operationName: string = 'HealthKit operation'
  ): Promise<T> {
    if (!this.isModuleAvailable || !ExpoHealthKit) {
      throw new Error('HealthKit not available');
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`${operationName} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      const result = await Promise.race([operation(), timeout]);
      clearTimeout(timeoutId);
      return result;
    } catch (error) {
      clearTimeout(timeoutId);
      errorLog(`${operationName} failed:`, error);
      throw error;
    }
  }

  /**
   * Initialize HealthKit and request permissions
   */
  async initialize(): Promise<{ success: boolean; error?: string }> {
    if (!HealthKitService.isAvailable()) {
      return {
        success: false,
        error: 'HealthKit not available on this device',
      };
    }

    try {
      // Simplified approach: Just request permissions directly
      // iOS should handle already-granted permissions without showing dialogs

      // Request permissions from iOS
      const permissionsResult = await this.requestPermissions();

      if (!permissionsResult.success) {
        await this.saveAuthorizationStatus(false);
        return permissionsResult;
      }

      // Verify actual iOS authorization status after permission request
      const actuallyAuthorized = await this.checkActualAuthorizationStatus();
      await this.saveAuthorizationStatus(actuallyAuthorized);
      console.log(
        `🔍 DEBUG: HealthKit initialized, authorization verified: ${actuallyAuthorized}`
      );

      return {
        success: actuallyAuthorized,
        error: actuallyAuthorized
          ? undefined
          : 'Permission verification failed',
      };
    } catch (error) {
      errorLog('HealthKit: Initialization failed:', error);
      return {
        success: false,
        error: `Initialization failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      };
    }
  }

  /**
   * Request HealthKit permissions from iOS with UI thread protection
   */
  async requestPermissions(): Promise<{
    success: boolean;
    error?: string;
  }> {
    return this.executeWithTimeout<{ success: boolean; error?: string }>(
      async () => {
        // Run after interactions to prevent UI blocking
        return new Promise((resolve, reject) => {
          InteractionManager.runAfterInteractions(async () => {
            try {
              debugLog('HealthKit: Requesting permissions...');

              // Check if HealthKit is available first
              const available = await ExpoHealthKit.isHealthDataAvailable();

              if (!available) {
                resolve({
                  success: false,
                  error: 'HealthKit is not available on this device',
                });
                return;
              }

              // Enhanced permissions arrays for NIP-101e compliance
              const readPermissions = [
                'HKQuantityTypeIdentifierActiveEnergyBurned',
                'HKQuantityTypeIdentifierDistanceWalkingRunning',
                'HKQuantityTypeIdentifierDistanceCycling',
                'HKQuantityTypeIdentifierHeartRate',
                'HKWorkoutTypeIdentifier',
                // New additions for richer data
                'HKQuantityTypeIdentifierStepCount',
                'HKQuantityTypeIdentifierFlightsClimbed',
                'HKQuantityTypeIdentifierVO2Max',
                'HKQuantityTypeIdentifierRestingHeartRate',
                'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
                // Note: HKWorkoutRoute requires special entitlements
              ];
              const writePermissions: string[] = [];

              // Request authorization with detailed logging
              console.log('📱 Requesting HealthKit authorization...');
              console.log('📋 Read permissions:', readPermissions.slice(0, 5)); // Log first 5 for brevity
              console.log('📝 Write permissions:', writePermissions);

              const authResult = await ExpoHealthKit.requestAuthorization(
                readPermissions,
                writePermissions
              );

              console.log('✅ HealthKit authorization completed');
              console.log('📊 Authorization result:', authResult);

              // Update the cached authorization status after successful permission request
              // This ensures getStatus() returns the correct value immediately
              this.isAuthorized = true;

              // Also persist to AsyncStorage for future sessions
              await AsyncStorage.setItem('@healthkit:authorized', 'true');

              debugLog('HealthKit: Permissions requested successfully');
              resolve({ success: true });
            } catch (error) {
              errorLog('HealthKit: Permission request failed:', error);
              reject(error);
            }
          });
        });
      },
      this.PERMISSION_TIMEOUT,
      'Permission request'
    ).catch((error) => {
      let errorMessage = 'HealthKit permissions denied';
      if (error instanceof Error) {
        if (error.message.includes('timed out')) {
          errorMessage =
            'Permission request is taking too long. Please try again or check your device settings.';
        } else {
          errorMessage = error.message;
        }
      }

      return {
        success: false,
        error: errorMessage,
      };
    });
  }

  /**
   * Normalize HealthKit workout to RUNSTR WorkoutData format
   */
  private normalizeWorkout(
    hkWorkout: HealthKitWorkout,
    userId: string,
    teamId?: string
  ): WorkoutData | null {
    try {
      // Map HealthKit activity type to RUNSTR workout type
      const workoutType = mapHKType(hkWorkout.workoutActivityType);

      // Convert and validate duration
      const duration = Math.round(hkWorkout.duration || 0);
      if (duration < 60) {
        // Skip workouts shorter than 1 minute
        return null;
      }

      // HealthKit already provides distance in meters, no conversion needed
      const distance = hkWorkout.totalDistance
        ? Math.round(hkWorkout.totalDistance)
        : 0;

      // Round calories
      const calories = hkWorkout.totalEnergyBurned
        ? Math.round(hkWorkout.totalEnergyBurned)
        : 0;

      return {
        id: `healthkit_${hkWorkout.UUID}`,
        userId,
        teamId,
        type: workoutType,
        source: 'healthkit',
        distance,
        duration,
        calories,
        startTime: hkWorkout.startDate,
        endTime: hkWorkout.endDate,
        syncedAt: new Date().toISOString(),
        metadata: {
          sourceApp: hkWorkout.sourceName || 'Apple Health',
          originalActivityType: hkWorkout.workoutActivityType,
          healthKitUUID: hkWorkout.UUID,
          syncedVia: 'healthkit_service',
        },
      };
    } catch (error) {
      errorLog('HealthKit: Error normalizing workout:', error, hkWorkout);
      return null;
    }
  }

  /**
   * Check the actual iOS HealthKit authorization status (not session-based)
   * Improved to actually verify iOS permissions instead of assuming success
   */
  private async checkActualAuthorizationStatus(): Promise<boolean> {
    if (!HealthKitService.isAvailable()) {
      return false;
    }

    try {
      // Try to query workouts as a test - if we can fetch data, permissions are granted
      // This is more reliable than getAuthorizationStatusForType which returns "undetermined" for privacy
      console.log(
        '🔍 HealthKit: Verifying authorization by testing workout query...'
      );

      const testQuery = {
        from: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours (Date object)
        to: new Date(), // Current date (Date object)
        limit: 1, // Just test with 1 workout
      };

      try {
        // Attempt to query workouts - if this succeeds, we have permissions
        const testResults = await ExpoHealthKit.queryWorkouts(testQuery);
        console.log(
          '✅ HealthKit: Authorization verified - successfully queried workouts'
        );
        return true; // Query succeeded = permissions granted
      } catch (queryError: any) {
        // Check if error is due to missing permissions vs other issues
        const errorMessage = queryError?.message || String(queryError);

        if (
          errorMessage.includes('not authorized') ||
          errorMessage.includes('permission')
        ) {
          console.log(
            '❌ HealthKit: Authorization check failed - permissions not granted'
          );
          return false;
        }

        // Other errors (network, etc.) don't necessarily mean no permissions
        // If we're not sure, assume permissions are OK to avoid false negatives
        console.warn(
          '⚠️ HealthKit: Authorization check inconclusive, assuming OK:',
          errorMessage
        );
        return true;
      }
    } catch (error) {
      errorLog('HealthKit: Error checking authorization status:', error);
      return false;
    }
  }

  /**
   * Get current service status
   */
  getStatus(): {
    available: boolean;
    authorized: boolean;
    syncInProgress: boolean;
    lastSyncAt?: string;
  } {
    return {
      available: HealthKitService.isAvailable(),
      authorized: this.isAuthorized, // Still use session flag for immediate response
      syncInProgress: this.syncInProgress,
      lastSyncAt: this.lastSyncAt?.toISOString(),
    };
  }

  /**
   * Save authorization status to both memory and persistent storage
   */
  private async saveAuthorizationStatus(authorized: boolean): Promise<void> {
    this.isAuthorized = authorized;

    try {
      await AsyncStorage.setItem(
        '@healthkit:authorized',
        authorized ? 'true' : 'false'
      );
      debugLog(`HealthKit: Saved authorization status: ${authorized}`);
    } catch (error) {
      debugLog('HealthKit: Failed to save authorization status:', error);
    }
  }

  /**
   * Get recent workouts for AppleHealthTab - public method for UI components
   */
  async getRecentWorkouts(userId: string, days: number = 30): Promise<any[]> {
    if (!HealthKitService.isAvailable()) {
      debugLog('HealthKit: Not available, returning empty array');
      return [];
    }

    if (!this.isAuthorized) {
      debugLog(
        'HealthKit: Not authorized - cannot fetch workouts without user permission'
      );
      // CRITICAL FIX: Do NOT auto-initialize here - this causes unwanted permission popups
      // Permission requests should ONLY happen from explicit user actions (button taps)
      return [];
    }

    try {
      debugLog(
        `HealthKit: Fetching recent workouts (${days} days) for user ${userId}`
      );

      // Create proper date range for HealthKit query
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      console.log(
        `📅 Querying workouts from ${startDate.toLocaleDateString()} to ${endDate.toLocaleDateString()}`
      );

      // HealthKit library expects Date objects, NOT ISO strings
      const options = {
        from: startDate,
        to: endDate,
        limit: 100, // Reasonable limit
        ascending: false, // Get newest workouts first
      };

      console.log('📊 Query options for getRecentWorkouts:', {
        from: startDate.toISOString(),
        to: endDate.toISOString(),
        limit: options.limit,
        ascending: options.ascending,
      });

      // SAFETY CHECK: Double-verify authorization before querying
      // This prevents iOS from showing permission popup unexpectedly
      if (!this.isAuthorized) {
        console.log(
          '⚠️ HealthKit authorization lost before query - aborting to prevent popup'
        );
        return [];
      }

      let healthKitWorkouts;
      try {
        healthKitWorkouts = await this.executeWithTimeout(
          async () => {
            console.log('🔄 Executing ExpoHealthKit.queryWorkouts...');
            const results = await ExpoHealthKit.queryWorkouts(options);
            console.log('✅ Query completed, got response');
            return results;
          },
          this.DEFAULT_TIMEOUT,
          `HealthKit workout query for ${days} days`
        );
      } catch (queryError) {
        console.error('❌ Failed to query HealthKit workouts:', queryError);
        console.error(
          '❌ Query options that failed:',
          JSON.stringify(options, null, 2)
        );
        // Return empty array instead of throwing to prevent UI crashes
        return [];
      }

      console.log(
        `📊 Processing ${
          healthKitWorkouts?.length || 0
        } HealthKit workouts for UI display`
      );

      // Filter and transform to match expected format
      const validWorkouts = (healthKitWorkouts || [])
        .filter((workout: any) => {
          if (!workout.uuid) {
            console.warn('⚠️  Workout missing UUID for UI, skipping');
            return false;
          }
          if (!workout.startDate || !workout.endDate) {
            console.warn(
              '⚠️  Workout missing date info for UI, skipping:',
              workout.uuid
            );
            return false;
          }
          return true;
        })
        .map((workout: any, index: number) => {
          // Debug: Log first workout to see ALL available properties
          if (index === 0 && workout) {
          }

          // Extract distance - HealthKit returns HKQuantity objects, not raw numbers
          // Try to extract numeric value from HKQuantity object (.quantity, .doubleValue, or .value)
          const distanceRaw =
            workout.totalDistance ||
            workout.distance ||
            workout.distanceInMeters;
          const distance =
            distanceRaw?.quantity ||
            distanceRaw?.doubleValue ||
            distanceRaw?.value ||
            (typeof distanceRaw === 'number' ? distanceRaw : 0);

          // Extract calories - HealthKit returns HKQuantity objects, not raw numbers
          // Try to extract numeric value from HKQuantity object (.quantity, .doubleValue, or .value)
          const caloriesRaw =
            workout.totalEnergyBurned ||
            workout.activeEnergyBurned ||
            workout.energyBurned ||
            workout.calories;
          const calories =
            caloriesRaw?.quantity ||
            caloriesRaw?.doubleValue ||
            caloriesRaw?.value ||
            (typeof caloriesRaw === 'number' ? caloriesRaw : 0);

          const workoutData = this.normalizeWorkout(
            {
              UUID: workout.uuid,
              startDate: workout.startDate,
              endDate: workout.endDate,
              duration: workout.duration || 0,
              totalDistance: distance,
              totalEnergyBurned: calories,
              workoutActivityType: workout.workoutActivityType || 0,
              sourceName: workout.sourceName || 'Unknown',
            },
            userId
          );

          console.log(
            `🔍 Workout ${workout.uuid?.slice(
              0,
              8
            )}: distance=${distance}m, calories=${calories}kcal, duration=${
              workout.duration
            }s`
          );

          // Return in format expected by AppleHealthTab (simplified Workout interface)
          // Use extracted distance/calories as fallback when normalizeWorkout returns null
          // (e.g. workouts under 60s) so background sync doesn't reject valid workouts
          return {
            id: workoutData?.id || `healthkit_${workout.uuid}`,
            type: workoutData?.type ?? mapHKType(workout.workoutActivityType || 0),
            duration: workoutData?.duration || (Math.round(workout.duration || 0)),
            distance: workoutData?.distance || distance,
            calories: workoutData?.calories || calories,
            startTime: workout.startDate,
            endTime: workout.endDate,
            source: 'healthkit',
            metadata: workoutData?.metadata || {},
          };
        })
        .filter(Boolean); // Remove any null results

      console.log(
        `✅ HealthKit: Returning ${validWorkouts.length} valid workouts for UI display`
      );
      return validWorkouts;
    } catch (error) {
      errorLog('HealthKit: Error in getRecentWorkouts:', error);

      console.error('❌ HealthKit getRecentWorkouts failed:', {
        error: (error as Error).message,
        userId,
        days,
        authorized: this.isAuthorized,
        available: HealthKitService.isAvailable(),
      });

      // Provide user-friendly error messages for timeout scenarios
      if (error instanceof Error && error.message.includes('timed out')) {
        throw new Error(
          'Workout sync is taking too long. Please try again or check your internet connection.'
        );
      }

      // Return empty array instead of throwing for UI components
      return [];
    }
  }
}

export default HealthKitService.getInstance();
