# Idea: running leaderboards built from kind 1301 notes (no Supabase)

Status: exploring, 2026-12-09. Not scheduled. Needs a design pass
(brainstorm → spec) before any code, and a North Star update if it ships:
Phase 3 defines the app as sign-in, track, history, agent sharing.

## What we had

Until Phase 2 (deleted 2026-10-18, `58b6cd7d`, `d46db642`) the app showed daily
5K / 10K / Half / Marathon (+ steps, cycling) leaderboards from Supabase:
`DailyLeaderboardService.ts`, `useSupabaseLeaderboard.ts`,
`LeaderboardsScreen.tsx`. Rows came from server-computed columns
(`time_5k_seconds`, …) plus cached profile name/picture, and the user's own
unsynced runs were merged in locally ("hybrid") so you always saw yourself.

Those files moved **from** Nostr **to** Supabase on purpose. Their headers give
the two reasons:
1. Speed: "~200–500ms vs 3–5s with Nostr".
2. Anti-cheat: "only app-submitted, server-validated workouts count".

A Nostr version has to answer both.

## Measured 2026-12-09 (`scripts/diagnostics/probe-1301-leaderboard-query.ts`)

All kind 1301 notes from the last 7 days, per relay:

| Relay | Notes / 7d | Authors | EOSE |
|---|---|---|---|
| relay.damus.io | 8 | 5 | 247 ms |
| relay.primal.net | 16 | 8 | 326 ms |
| nos.lol | 0 | 0 | none in 6 s |

Running notes (`#t` running/Running): 2 in the last 24h, 3 in 7 days.

What this says:
- **Speed is a relay-latency problem, not a data problem.** A whole week of
  running notes is ~2 KB. Healthy relays answer in ~300 ms; the old 3–5 s was
  waiting on the slowest relay (nos.lol never sent EOSE). Fix: render on the
  first EOSE, keep listening for late events, cap each relay at ~1.5 s.
- **A daily board would almost always be empty.** Weekly, monthly or all-time
  best efforts fit the actual volume far better.
- **Tags are inconsistent.** RUNSTR notes use both `t=running` and
  `t=Running` (older versions). Query both. Other clients (POWR/Amethyst) put
  exercise-template references in `exercise` and are not runs.

## How it could work (fast)

1. **Query:** `{kinds:[1301], '#t':['Running','running'], since: periodStart}`
   on the existing GlobalNDK relays. `#t` is a relay-indexed single-letter
   tag, so the relay does the filtering. RUNSTR sets `created_at` to the run's
   start, so `since` matches when the run happened.
2. **Ranking:** best 5K = `split` tag 5's elapsed time (splits are per km,
   cumulative). 10K = split 10; Half/Marathon = split 21/42 plus the remainder
   from the last split's pace. Notes without splits (other clients, Health
   imports) can only rank by total distance, or are left out.
3. **Feels instant:** stale-while-revalidate. Paint the cached board
   immediately (UnifiedNostrCache, as the old hook did with a 5 min TTL),
   refresh in the background, stream late events in. Merge the user's own
   local runs so they see themselves right away (the old "hybrid" trick).
4. **Profiles:** one batched kind 0 query for all ranked authors; the profile
   cache is already 30 days.

Option for later: a small service (the zapper already reads 1301 feeds)
publishes the computed board as one replaceable event. The app fetches one
event, which is the fastest possible, but it trusts that publisher.

## The hard part: cheating

Anyone can publish a 1301 with `t=Running` and a 15:00 5K. Supabase solved
this by only counting app-submitted runs. Options:
- **Rank people you follow** (kind 3 contacts). Spam-proof by construction and
  social; the board is "you and your friends", not global.
- **Curated list:** RUNSTR (or the zapper) publishes a NIP-51 list of known
  runners; the board only counts those authors.
- **Sanity limits:** drop paces faster than world records, splits that don't
  add up, distances without GPS data points.
- **Display only:** no money attached. Rewards stay with the zapper, which
  must never pay from 1301s alone (they are fakeable).

## Open questions

- Global board vs friends board? (Decides most of the anti-cheat design.)
- Which periods and distances: weekly 5K/10K? all-time PRs?
- Where in a one-screen app does it live?
- Is there existing work to reuse? (Jev, or the website's leaderboard.)
