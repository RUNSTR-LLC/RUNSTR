# Idea: RUNSTR as a Claude connector (MCP server), usable from Claude Duet

Status: parked 2026-12-09.

## Why

Claude Duet (Anthropic's proactive agent, waitlisted preview since 2026-10,
US Pro/Max, iOS/Android/web) works through the same Claude connector
marketplace as the rest of Claude; there is no separate Duet API. A RUNSTR
connector would let someone ask "how's my training this week?" in Claude, and
let Duet notice a new PR or a quiet week. How Duet chooses what to raise
proactively isn't documented.

## Shape

A **remote MCP server** (https, Streamable HTTP; the directory doesn't take
local servers). Read-only, keyed by npub; no OAuth needed because the data is
public 1301 notes (OAuth is only required for acting on a user's account).

Tools (all `readOnlyHint`, each with a title):
- `get_runs(npub, since)`: distance, time, pace, splits
- `get_weekly_summary(npub)`: totals vs last week
- `get_personal_records(npub)`: best 5K/10K/Half/Marathon
- `get_leaderboard(week)`: same board as the app

Reuse: `src/services/fitness/parse1301.ts` and
`src/services/leaderboard/bestEfforts.ts` are pure (no React Native) and port
as-is; relay fetch pattern from `NostrLeaderboardService` (ask all relays, cut
off after the first EOSE, always send a `limit`). Host as a small stateless
service (e.g. Cloudflare Worker), separate from the app like the zapper. No
Supabase.

## Path

1. Build it; test as a **custom connector** (add by URL in Claude's connector
   settings, no review).
2. Submit to the directory: claude.ai/directory/manage → Submit new → MCP
   connector. Requirements reported by third-party guides (confirm on the
   official page): tool titles + annotations, a public privacy policy (thin or
   missing = instant rejection), public docs, a support contact, and a test
   account (an npub with runs). Listed as "Community" after an automated scan;
   "Verified" is a separate human review. Who can submit (any paid plan vs. org
   owners on Team/Enterprise) is reported inconsistently.

## Open questions

- Privacy wording: say plainly it only reads what is already public on relays.
- Later: Settings "Share runs with your AI agent" → "Connect to Claude".

Sources: CNBC/TechCrunch/MacRumors coverage of Duet (2026-10-21/22); sunpeak,
MCPJam, apitracker, mcptest.io guides on directory submission (2026-10/11).
