# Idea: running leaderboards from kind 1301 notes instead of Supabase

Status: BUILT 2026-12-09 as a weekly board on a restored Leaderboard tab (see CLAUDE.md "Leaderboard"). Kept for the review notes and the run-to-earn open question. iPhone/Android app; no server
needed for the board itself. Cheating is out of scope for now (no money is
tied to rank).

## Where the leaderboard is today

- **Shipped app (v1.9.9, tag `bd9ef127`, 2026-06-29):** has the leaderboard
  section. Daily 5K / 10K / Half / Marathon (plus steps and cycling) from
  Supabase.
- **`main` (unreleased Phase 2/3):** the leaderboard files were deleted on
  2026-10-18 (`d46db642`, `58b6cd7d`). The next build from `main` ships
  **without** a leaderboard unless it is restored. So the work is "restore the
  v1.9.9 section and swap its data source", not a new feature.

## How v1.9.9 works (files at tag v1.9.9)

| Layer | File | Lines | Keep? |
|---|---|---|---|
| Screen | `src/screens/LeaderboardsScreen.tsx` | 178 | Yes. Pull-to-refresh drops the Supabase retry, step sync and HealthSyncManager calls |
| Content | `src/components/compete/LeaderboardsContent.tsx` | 325 | Yes. Swap one call; drop steps/cycling cards |
| Card | `src/components/team/DailyLeaderboardCard.tsx` | 325 | Yes, unchanged (takes `LeaderboardEntry[]`) |
| Data | `src/services/competition/DailyLeaderboardService.ts` | 545 | **Replace** |
| Hybrid | `PendingSubmissionService` | — | Replace with local runs from `LocalWorkoutStorageService` |

Data flow: `LeaderboardsContent` calls
`DailyLeaderboardService.getGlobalDailyLeaderboards(forceRefresh)`, which:
1. returns the 5-min cache unless forced
2. queries `workout_submissions` for today with `source=eq.app`, plus `banned_users`
3. builds one board per distance: best time per npub, sorted ascending
4. merges the user's own unsynced runs ("hybrid") so they always see themselves
5. caches the result

`LeaderboardEntry` = `{ rank, npub, name, picture?, score, formattedScore,
workoutCount, isPending? }`. Keeping this shape means the UI doesn't change.

v1.9.9 already planned this move: `LeaderboardsContent`'s header describes a
future `NostrLeaderboardService` (an aggregator publishing one kind 30150
note). It was never built.

The best-time math already exists in `supabase/functions/sync-nostr-workouts/index.ts`:
`calculateTargetTime(splits, totalKm, totalSec, targetKm)` (exact split, else
interpolate from the nearest split, else average pace) and `MIN_TARGET_TIMES`
(world-record floors). It is pure and ports straight into the app.

## Proposed swap

New `NostrLeaderboardService.getDailyLeaderboards(forceRefresh)` returning the
same `DailyLeaderboards` shape (running boards only):

1. **Query:** `{kinds:[1301], '#t':['Running','running'], since: localMidnight}`
   on the GlobalNDK relays. `#t` is relay-indexed. RUNSTR sets `created_at` to
   the run's start.
2. **Fast:** show the board on the first relay's EOSE (~250–330 ms measured),
   keep the subscription open for about 1.5 s for stragglers, and never wait
   on a stalled relay (nos.lol sent no EOSE in 6 s).
3. **Parse:** existing `parse1301Event` (gives splits and total distance and
   duration) + ported `calculateTargetTime`; one best time per npub per distance.
4. **Hybrid:** merge today's local runs from `LocalWorkoutStorageService`, so a
   run shows up before (or without) a successful publish.
5. **Names and pictures:** one batched kind 0 query for the ranked authors via
   the existing profile cache (30-day TTL). Supabase stored these per row
   instead.
6. **Cache:** UnifiedNostrCache, stale-while-revalidate: paint cached, then
   refresh.

Rough size: one service (~200 lines) + a pure `bestEfforts.ts` (~60) replacing
545 + the pending-submission service.

## Measured 2026-12-09 (`scripts/diagnostics/probe-1301-leaderboard-query.ts`)

| Relay | 1301 notes / 7d | Authors | EOSE |
|---|---|---|---|
| relay.damus.io | 8 | 5 | 247 ms |
| relay.primal.net | 16 | 8 | 326 ms |
| nos.lol | 0 | 0 | none in 6 s |

Running notes on relays: 2 in the last 24h, 3 in 7 days. The board will be
thinner than the Supabase one (which had every app submission), until more
runs are published. A "this week" toggle may be worth having.

## Decisions needed

- Entry point: `main` has one Home screen (tab bar hidden). Bring back a tab,
  or a Leaderboard button on Home?
- Daily only (as v1.9.9), or daily + weekly?
- Distances: 5K/10K/Half/Marathon only (running-only app), drop steps/cycling.

## Run-to-earn status (affects this)

- **App (`main`):** no reward code, no Supabase submission. Runs only become
  1301 notes.
- **Server (repo, live state unverified):** `sync-nostr-workouts` (pg_cron,
  every 2 min) scans relays for 1301s, but only for npubs in
  `competition_participants`, and writes `workout_submissions` with
  `source='nostr_scan'`.
- **Zapper (separate repo):** as of 2026-07 it paid from the `daily_rewards`
  view over `workout_submissions` (hand-edited live view).
- **Gap:** whether a run from the next build gets paid depends on whether that
  npub is in `competition_participants` and whether the live `daily_rewards`
  view counts `nostr_scan` rows. Neither is answerable from this repo; check
  the zapper or the live DB before release.
