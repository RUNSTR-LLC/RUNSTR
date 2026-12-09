# Idea: a running feed of kind 1 notes (and runs) from Nostr

Status: parked 2026-12-09.

## What we had

The old Social tab showed kind 1 notes with fitness hashtags. A Supabase edge
function (`supabase/functions/index-social-feed`) scanned relays every 5 min
for 10 tags (`runstr`, `running`, `cycling`, `fitness`, `pushups`, `strength`,
`hiking`, `walking`, `workout`, `exercise`), stored posts with images, author,
and like/repost/zap/comment counts, and the tab rendered them with a composer
and like/comment/zap actions. By v1.9.9 the feed had switched to workout cards
(`WorkoutFeedService`) while the composer still posted kind 1. Both were
deleted in Phase 2. Files at tag v1.9.9: `src/screens/SocialScreen.tsx`,
`src/services/social/*`, `src/components/social/*`, `src/types/social.ts`.

## Proposed shape

1. **One timeline of runs and running posts.** Each run note (kind 1301)
   becomes a run card; kind 1 posts with running hashtags appear between them.
   The runs keep it from ever being empty.
2. **"Real runners" spam filter:** show a post only if its author has
   published at least one run note, or the viewer follows them. Plus basic
   rules: drop notes with more than about 8 hashtags, mostly-link notes, and
   muted accounts. Hashtag spam bots exist (e.g. one stuffing dozens of tags
   and links that hits `#run`).
3. **No server:** same pattern as the leaderboard (ask every relay, show
   results as the first answers, cache, load older posts with `until`). Query
   one hashtag per filter: the old indexer notes some relays handle
   multi-value `#t` badly. Always send a `limit`.
4. **Posting, as a second step:** "Share to feed" after a run, a kind 1 post
   tagged `#running #runstr` that embeds the run note (`nostr:nevent`) so other
   clients render it. Text first; photos need the image upload deleted in
   Phase 3.
5. **Interactions:** likes (kind 7) and reply counts, loaded when needed. No
   zaps (wallet removed).

## Decisions needed

- Third tab ("Feed") or part of the Leaderboard tab?
- Who shows up: run-note authors only (recommended), or anyone using the tags?
- First version read-only, or with "Share to feed" and likes?

## Notes

- Measuring volume from the dev machine was unreliable (the connection there
  drops relay WebSockets); running posts do exist. Re-measure on a good
  connection: `npx tsx scripts/diagnostics/probe-running-kind1-feed.ts 30`.
