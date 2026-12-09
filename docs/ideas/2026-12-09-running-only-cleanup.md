# Idea: finish making RUNSTR running-only (steps, microphone, health imports)

Status: parked 2026-12-09. Come back to it before the next native build.

The step services were deleted on 2026-11-17 (479b4c96). What remains is what
still makes RUNSTR look like a step counter to the phone and, in places, to
the user.

## What's left

| Where | What | Who sees it |
|---|---|---|
| `expo-android-pedometer` (package.json + app.json plugin) | Bundled step module, "RUNSTR Step Tracking – Counting your steps…" notification config | Android build |
| Android permissions (app.json, AndroidManifest) | `ACTIVITY_RECOGNITION`, `FOREGROUND_SERVICE_HEALTH`, `health.READ_STEPS` | Permission prompts, Play listing |
| iOS `NSMotionUsageDescription` | "…to count your daily steps and track walking activities" | iOS permission text |
| `healthKitService.requestPermissions` | Requests StepCount, FlightsClimbed, VO2Max, RestingHeartRate, HRV — nothing reads them | Apple Health sheet |
| `healthConnectService` | Requests Steps; queries a step total per workout | Android Health sheet |
| Code | `ActivityMetricsService` step estimates/formatting, step branch in `activityInference`, "with N steps" TTS line (walking), `steps` fields on types, `steps` tag in run1301, `'daily_steps'` source | Nobody (dead) |

Also stale: `NSHealthShareUsageDescription` still says "calculate team rankings
for Bitcoin rewards". App Review reads these strings.

## Plan

1. **JS + text (no rebuild):** delete the step code; trim Apple Health and
   Health Connect permission lists to workouts, running distance, active energy,
   heart rate; rewrite the health permission strings ("RUNSTR reads your runs
   from Apple Health to show them in your history"). Dropping the `steps` tag
   from run notes is a one-line change to `scripts/verify/verify-run1301.ts`.
2. **Health imports runs only:** filter at the source in both services instead
   of importing everything and hiding it in History. Shrinks both services and
   the type mapping/inference code. Old walks/rides in backups stay; new ones
   stop being collected.
3. **Next native build:** remove the pedometer plugin + package and the Android
   step/health-foreground permissions. Confirm the GPS tracker's foreground
   service is location-typed before dropping `FOREGROUND_SERVICE_HEALTH`.

## Related: microphone

`expo-speech-recognition` (plugin) and `android.permission.RECORD_AUDIO` are in
the build, but nothing in `src` uses speech recognition. Same treatment as the
pedometer at the next native build: RUNSTR would stop asking for the mic.
