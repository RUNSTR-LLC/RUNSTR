# RUNSTR — Claude Context

## What is RUNSTR

RUNSTR is a Nostr-native running tracker. Tagline: **RUNSTR — Run with Nostr.**

Four things plus a leaderboard: sign in with Nostr, track a run, keep your history (on the phone and on Nostr as kind 1301 notes), share your runs with your AI agent by npub, and see this week's fastest runs on the Leaderboard tab (built from 1301 notes, no server). Login is anonymous-first ("Start"), the tracker is pinned to running, and a finished run auto-publishes as a kind 1301 workout note that renders natively in Amethyst, POWR, and Chachi.

RUNSTR used to be a three-pillar cardio/social/rewards app. **Phase 1** (2026-09-18, design: `docs/superpowers/specs/2026-09-18-runstr-simplification-design.md`) hid that product behind flags. **Phase 2** (2026-10-18) made the app fully Nostr and **deleted** the hidden product: there is no Supabase client, no in-app rewards, no social feed, clubs, events, seasons, or leaderboards, and no kind 1 workout posts. Those live only in git history (pre-`7c05cbe2`). **Phase 3** (2026-11-12) cut everything that was still loaded but off-product: music, wallet/zaps, WoT, teams, saved routes, share cards, Apple sign-in. See "Phase 2" and "Phase 3" below.

**The in-app terminology firewall is gone.** Saying "Nostr" to the user is now correct and expected — the tagline says it. There is no longer a rule against user-facing "Nostr", "nsec", "relay", or "1301" language; use whatever is clearest. The one framing rule that survives:

> **Interoperability, not ownership.** Nostr's value here is that it *frees* a workout to be portable and readable by other clients (Amethyst, POWR, Chachi) — not that it makes the data private or exclusively "yours." Publishing a 1301 makes a workout public. Self-custody/"your keys" language belongs to wallet contexts, not to how Nostr is pitched for workouts.

**Read [North Star.md](./docs/North%20Star.md) for the full product identity and direction.**

## Phase 2: fully Nostr (2026-10-18)

- **No Supabase.** `src/` has no Supabase client (`utils/supabase.ts`, `edgeFunctions.ts`, and every backend/reward/competition/social/club/season service are deleted). New code must not add one. `@supabase/supabase-js` stays in `package.json` only for dev scripts under `scripts/`; `supabase/functions/` and migrations are untouched because the external zapper may still use that database — ask before deleting them.
- **No in-app rewards.** Rewards are paid by the external zapper running against public 1301 notes on Nostr feeds; the app never triggers, estimates, polls, or displays rewards. 1301s carry no lightning/reward/WoT/charity/team tags.
- **Kind 1301 is the only workout post.** `workoutPublishingService.postWorkout()` always publishes a 1301; its tags and content come from `nostr/run1301.ts` (runs only, allowlisted tags, golden-checked by `scripts/verify/verify-run1301.ts`); the kind 1 card post and the share-card modal are deleted, along with the Settings "Post format" picker. Every publish goes through `publishRun()` (`src/services/nostr/publishRun.ts`), which records the run as published (`WorkoutStatusTracker` + `LocalWorkout.syncedToNostr`). The post-run summary shows the publish status (published / retry / saved on this device), and History marks each run "On Nostr" or offers "Publish to Nostr".
- **Running only.** `ProfileScreen.renderTracker()` always renders `RunningTrackerScreen`; the walking/cycling/hiking trackers are deleted. History filters through `isRunningWorkout()` in `src/utils/isRunningWorkout.ts`. Apple Health / Health Connect still import other activity types on foreground sync — only display is filtered.
- **No background sync.** The HealthKit background-delivery and Android WorkManager tasks only submitted to Supabase and are deleted; `AuthContext` unregisters the stale Android task (`runstr-background-sync`) on existing installs. Apple Health / Health Connect workouts are read live when History opens (30 days) and are not stored in local history; the foreground "sync to leaderboard" (`HealthSyncManager`) was deleted 2026-12-08.
- **Two tabs.** `BottomTabNavigator` has Home (tracker) and Leaderboard (icon-only bar, restored 2026-12-09). `AppNavigator` is a Login-only stack — `App.tsx` swaps to `AuthenticatedNavigator` once a user exists. `ProfileScreen` is owner-only and takes just `user` and `onRefresh`. Live routes: MainTabs (Home, Leaderboard), Settings, HelpSupport, PrivacyPolicy, WorkoutHistory, ProfileEdit.
- **Personal records are local.** `StatsCard` computes PRs from `LocalWorkoutStorageService`.
- **Encrypted backup is chunked.** Workouts live in kind 30078 chunk events (`d` = `runstr-workout-backup:w0…wN`, 100 per chunk oldest-first, halved if over ~49KB compressed — the NIP-44 limit after base64). The main event (`d` = `runstr-workout-backup`) holds habits/journal/preferences and a `['chunks', N]` tag. Chunks publish before the main event; unchanged chunks are skipped, with a full re-send weekly. Logic in `src/services/backup/backupChunks.ts`. v1 single-event backups still restore. Amber users get 2 prompts per changed chunk.
- **Restore + backfill on login.** `RestoreService.restoreInBackground()` runs once per install (`@runstr:auto_restore_done`) for nsec users, then `Nostr1301ImportService.backfillInBackground()` fetches the user's relay 1301s, parses them with `fitness/parse1301.ts` (pure; lenient toward other clients' tags), and merges them (throttled to once per 6 hours, `@runstr:last_1301_backfill`). Both are additive only and never block the UI. Amber users restore from Settings → Import (decrypt opens an Amber prompt).
- **No feature flags.** `src/config/features.ts` is deleted (2026-12-08); History always shows runs only. Step tracking was deleted 2026-11-17 (`expo-android-pedometer` is still in `package.json`/`app.json` until the next native rebuild). Do not add flags for deleted features.
- **Verification.** `scripts/verify/verify-fully-nostr.ts`, `verify-backup-chunks.ts`, and `verify-basics-surface.ts` (static). A simulator run confirming zero `supabase.co` requests and a real fresh-install restore has not been done yet.
- **Finding dead code.** `python3 scripts/diagnostics/find-unreachable-files.py` lists src files unreachable from `index.js` (follows static imports, `require()`, and dynamic `import()`). `src/config/encryptedSecrets.ts` is unreachable but gitignored — leave it.

## Phase 3: basics only (2026-11-12)

The rule: if it is not sign-in, tracking, history, agent sharing, or the running leaderboard, it does not belong in the app. Removed features live in git history (pre-Phase 3), not behind flags.

- **Deleted:** music (Wavlake/Blossom player), wallet and zap UI (NWC, QR scanner, `ExternalZapModal`), WoT score, team membership and captain cache, competition services, saved routes, share cards (`workoutCardGenerator`, saved-card viewer), image upload, Apple sign-in, debug overlays, anti-cheat request, default-activity picker, private-mode toggle, `navigationHandlers`, `userStore`/`walletStore`/`musicStore`.
- **No Supabase call on login.** `VerificationService` (written to send the npub to a Supabase edge function on every login; nothing read its result) is deleted.
- **`NavigationDataContext` is tiny.** It mirrors `AuthContext.currentUser` and refreshes the kind 0 profile. No team or wallet data.
- **Startup.** `AppInitializationService` connects relays and warms the profile; nothing else.
- **Sign-out keeps runs per account (2026-11-17).** `accountRunStash.ts` moves `local_workouts` to `local_workouts:<hex pubkey>` and resets the restore/backfill flags; signing back in with that key brings the runs back. Delete Account leaves other accounts' stashes alone. Habits and journal entries from older installs ride along in the backup untouched (`backup/legacyBackupLists.ts`); the services that edited them are deleted. Cleanup pass removed the `NostrRelayManager` stack, the prefetch chain (`workoutMergeService`, `WorkoutCacheService`), dead types, unused i18n, and ~55 stale verify scripts (`scripts/verify/verify-polish-bugs.ts`).
- **AI agent sharing.** Settings > Nostr Keys > "Share runs with your AI agent" copies a prompt with the user's **npub**. The agent uses the `runstr-fitness` skill (`.claude/skills/runstr-fitness/SKILL.md`) to read public 1301 notes. The nsec is never part of this flow.
- **Settings copy.** Sections are Fitness Tracking, Nostr (auto-publish), Data & Backup, Nostr Keys (back up nsec, copy npub, agent), Support & Legal (Help, Privacy Policy), account actions. The app is English-only (`lng: 'en'`, `settings` and `profile` namespaces only); the language picker and Contact Support form were removed in the 2026-11-16 polish pass (`scripts/verify/verify-polish-pass.ts`).
- **Delete Account** now clears the nsec from SecureStore (`SecureNsecStorage.clearNsec()`) before wiping AsyncStorage.

### Leaderboard (2026-12-09)

Weekly running leaderboard, the v1.9.9 Leaderboard tab restored with Nostr instead of Supabase. `services/leaderboard/NostrLeaderboardService.ts` queries `{kinds:[1301], '#t':['Running','running'], since: Monday 00:00 local}` from every relay in the pool and returns ~600 ms after the first relay's EOSE (4 s cap), merges this phone's runs, batches kind 0 names, and caches the board for an instant first paint. Best 5K/10K/Half/Marathon per runner come from `bestEfforts.ts` (ported from the old `sync-nostr-workouts` edge function; infers km vs mile splits). Relay filters need a `limit` or these relays return nothing. No anti-cheat yet: no money is tied to rank. Verify: `scripts/verify/verify-leaderboard.ts`; live check: `scripts/diagnostics/probe-weekly-leaderboard.ts`.

### Known leftovers (loaded, but worth cutting next)

Ask before deleting; each needs a small refactor, not just a file removal.

- Oversized files (`SimpleRunTracker`, `LocalWorkoutStorageService`, `healthKitService`, and ~20 others per `scripts/verify/audit-file-size-limit.ts`): over the 500-line limit; split only when a bug forces it.
- `src/services/auth/__tests__/UnifiedSigningService.test.ts`: 7 tests fail (not touched by Phase 3).

## Deferred (not bugs)

These are deliberate gaps, not defects.

- **NIP-46 bunker login** — no code exists yet anywhere in `src/`. Amber (Android) is the only real external-signer path today; anonymous `Start` still works on both platforms and remains the hero action. This is the one real gap in "sign in with Nostr" on iOS.
- **Login screen inversion** — Amber/bunker become the headline and `Start` moves under Advanced only once bunker login ships.
- **Split voice announcements** — a known bug, tracked separately. Not touched here.

## Known limitations

- **Archival relay coverage is unresolved.** The design originally chose to add `wss://relay.nostr.band` for backfill (broad archival index), but that relay is excluded in this codebase — it causes SSL failures that stall the iOS Simulator for 40+ seconds (see the note in `GlobalNDKService.DEFAULT_RELAYS`). Backfill runs against the three existing relays (`relay.damus.io`, `nos.lol`, `relay.primal.net`) only. Coverage of long-past 1301s — especially ones published before those relays retained the event — is best-effort, not guaranteed. This is an open question, not a settled tradeoff.
- **A foreign 1301 note can import one duplicate.** A workout note published by another client (Amethyst, POWR) without a `workout_start_time` tag falls back to the note's publish time for dedup matching, which can miss the dedup time window and import one extra copy alongside the original. It does not recur on later backfills — the Nostr event id is stored once imported, so subsequent runs match on event id and skip it. This is a one-time, bounded imperfection, not an ongoing duplication bug.

## Activities

Running only, in the tracker and in history. Apple Health and Health Connect still import other activity types on foreground sync, but the app only tracks and displays running.

## Integrations

- **Apple Health** (iOS) and **Health Connect** (Android) — foreground sync into local history (background sync removed in Phase 2).
- **AI agents** — no in-app integration beyond copying the npub; the `runstr-fitness` skill reads public 1301 notes from relays.

## Key Technologies

- **Frontend**: React Native + TypeScript (Expo)
- **Data Store**: Local AsyncStorage is the source of truth for history. Relays are the only backend: public 1301 notes plus the private encrypted 30078 backup. No Supabase.
- **Identity**: Nostr via NDK (auth, profiles, publishing, relay backfill) — now a visible, named part of the product, not a hidden layer.
- **Rewards**: Not in the app. The external "runstr-zapper" (separate repo) rewards users from public 1301 notes on Nostr feeds.
- **State**: React context + AsyncStorage (local-first, cache-first). No Zustand stores remain.

## Nostr Usage

Nostr is the substrate the product is named after — visible and named in the UI, not hidden.

| Action | Kind | Notes |
|--------|------|-------|
| Profile reads | 0 | Names, pictures, addresses |
| Social posts | 1 | None — workout posts are 1301 only (kind 1 posting deleted in Phase 2) |
| Profile updates | 0 | When user edits profile |
| Encrypted backups | 30078 | Auto-backup after workouts (3-min debounce), NIP-44 self-encrypted, chunked (`runstr-workout-backup` + `:w0…wN`). Auto-restored once per install on login (nsec users) |
| **Workouts** | **1301** | **Auto-published to relays by default for cross-app interop (Amethyst/POWR/Chachi). The only workout upload. Only allowlisted workout-data tags are published (`publishWorkout1301()`). On login, `Nostr1301ImportService.backfillInBackground()` merges the user's relay history back into local AsyncStorage, which remains the source of truth for what history displays.** |

## Critical Rules

- **500-line file limit** — Split files that exceed this
- **NDK exclusively** — NEVER use nostr-tools. Use `GlobalNDKService.getInstance()` for all Nostr ops. NEVER create new NDK() or NostrRelayManager() instances
- **Crypto polyfill** — `react-native-get-random-values` must be imported FIRST in index.js
- **Key generation** — `NDKPrivateKeySigner.generate()` not nostr-tools `generateSecretKey()`
- **Kind 1301 format** — Plain text content (not JSON), lowercase exercise types (`running` not `run`), distance as `['distance', '5.2', 'km']`, duration as HH:MM:SS. Full spec: [docs/KIND_1301_SPEC.md](./docs/KIND_1301_SPEC.md)
- **Real data only** — No mock data, all functionality uses actual Nostr relays and local storage

## Architecture Principles

- **Local history is the source of truth** — AsyncStorage is authoritative for what the user sees; relay backfill only ever adds to it, never deletes or overwrites
- **Nostr is visible** — Auth, publishing, relay backfill; named as "Nostr" in the UI, no firewall
- **No Supabase** — Relays (1301, 30078) and local storage only; never add a Supabase client to `src/`
- **Performance-first** — Aggressive caching eliminates loading states. See [docs/PERFORMANCE_GUIDE.md](./docs/PERFORMANCE_GUIDE.md)
- **Local-first** — Store locally, sync in background

## Project Structure

```
src/
├── components/        # UI components (<500 lines each)
│   ├── ui/           # Card, Button, Avatar, StatusBar, toasts
│   ├── activity/     # Run tracking UI, post-run summary
│   ├── profile/      # Profile hero, history tabs, stats card
│   ├── backup/       # Encrypted backup export/import modals
│   └── settings/     # Settings sections
├── screens/          # App screens (Profile/Home, Settings, history, login)
├── services/         # Business logic
│   ├── nostr/        # NDK services, 1301 publishing
│   ├── backup/       # Chunked encrypted 30078 backup + restore
│   ├── fitness/      # Local workout storage, HealthKit, Health Connect, 1301 import
│   └── activity/     # GPS tracking, splits, step counting
├── types/           # TypeScript definitions
└── utils/           # Helper functions
```

## App Flow

Log in → track a run → it becomes a kind 1301 note on relays → your AI agent can read it.

1. **Auth (anonymous-first):** Tap "Start" — no login required. Optional "Advanced" login with nsec or Amber. NIP-46 bunker login does not exist yet — see Deferred above.
2. **Track:** The tracker opens directly on running. GPS tracks the run; Apple Health / Health Connect import other workouts on foreground sync, unshown.
3. **Publish:** Finishing a run auto-publishes it as a kind 1301 note to relays; the summary shows whether it published, with Retry on failure (1301 is the only format). Runs not yet on Nostr can be published from History. The encrypted 30078 backup updates 3 minutes later.
4. **History:** Local AsyncStorage renders immediately. On login, the encrypted backup restores once per install (nsec users), then `Nostr1301ImportService` backfills relay history (throttled to once per 6 hours) — see "Phase 2" and "Known limitations" above for the dedup, relay-coverage, and Amber caveats.
5. **Share with an AI agent:** Settings > Nostr Keys copies a prompt with the npub; the agent reads the published runs with the `runstr-fitness` skill.
6. **Rewards:** Not in the app. The external zapper rewards users from their public 1301 notes on Nostr feeds.

## Git Workflow

**Single-branch model: all work happens on `main`. Releases are tagged, not branched.** Full details: [docs/GIT_WORKFLOW.md](./docs/GIT_WORKFLOW.md)

1. Routine work commits and pushes directly to `main` — `git pull --ff-only` first, run `npm run typecheck`, stage specific files, use prefixes (`Fix:`, `Feature:`, `Refactor:`, `Docs:`, `Chore:`)
2. Use a feature branch only when the change needs review, is risky, or the user explicitly asks for one
3. Never force-push, never bypass hooks (`--no-verify`), never `git add .`
4. Releases: bump version, commit, tag (`v1.10.0`), push tag, build from the tag

## Development Commands

```bash
npm install                # Install dependencies
npx expo start             # Start Metro on port 8081 (NEVER use --ios flag)
npm run typecheck          # TypeScript validation (run before every commit)
npm run lint               # Code linting
open ios/RUNSTR.xcworkspace # Open Xcode, Cmd+R to build
```

Full testing protocol and troubleshooting: [docs/DEV_WORKFLOW.md](./docs/DEV_WORKFLOW.md)

## Reachability Check (do this BEFORE editing)

Names lie. This codebase accumulated multiple plausible owners for the same feature (Phase 2 and 3 deleted most duplicates, but not all). Editing the wrong file looks like progress and ships nothing. `python3 scripts/diagnostics/find-unreachable-files.py` lists files nothing loads.

Before investing in a fix or feature in a file:

1. **Grep its consumers.** `grep -rn "ComponentName\|fileName" src --include="*.ts" --include="*.tsx"` — what imports it?
2. **Trace to a reachable root.** Follow imports up to a navigation entry (`App.tsx`, navigators, bottom-tab routes), an `index.js` import, or a service called from an active code path. If the chain dead-ends, the file is dead — flag it and ask before editing.
3. **When the user reports a UI symptom, confirm the screen.** If two or more components could plausibly render what they're describing, ask for a screenshot or the exact navigation path before picking a file. Don't infer from the filename.
4. **When you find dead code adjacent to your work, name it in the report.** Don't silently delete; surface it so the user can confirm.

## Verification Protocol

After implementing any fix or feature, verify before reporting done:
1. Run `npm run typecheck`
2. Write a short verification script in `scripts/verify/` (10-50 lines, runs with `npx tsx`)
3. Run it and report results

For debugging, write a diagnostic script in `scripts/diagnostics/` first — confirm the bug, make the fix, re-run to confirm.

## Documentation Map

| Document | Purpose |
|----------|---------|
| [North Star.md](./docs/North%20Star.md) | Product identity and direction (source of truth) |
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture, data flow, NDK details |
| [USER_FLOW.md](./docs/USER_FLOW.md) | User interaction maps and screen flows |
| [book/](./book/) | The RUNSTR Book (16 chapters) |
| [docs/DEV_WORKFLOW.md](./docs/DEV_WORKFLOW.md) | Metro, Xcode, testing protocol, troubleshooting |
| [docs/VIDEO_GUIDE.md](./docs/VIDEO_GUIDE.md) | Remotion video creation |
| [docs/GIT_WORKFLOW.md](./docs/GIT_WORKFLOW.md) | Single-branch model, commit rules, tag-based releases |
| [docs/KIND_1301_SPEC.md](./docs/KIND_1301_SPEC.md) | Workout event specification |
| [docs/PERFORMANCE_GUIDE.md](./docs/PERFORMANCE_GUIDE.md) | Caching architecture and optimization |
| [docs/ENVIRONMENT_SETUP.md](./docs/ENVIRONMENT_SETUP.md) | Environment variables |
| [docs/LESSONS_LEARNED.md](./docs/LESSONS_LEARNED.md) | Troubleshooting history |
