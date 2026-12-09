/**
 * Builds this week's running leaderboard from live relays the way the app
 * does (fastest-relay fetch, parse1301, bestEfforts) and prints it with timings.
 *
 * Run: npx tsx scripts/diagnostics/probe-weekly-leaderboard.ts [weeksBack=0]
 */
import NDK, { NDKRelaySet, NDKSubscriptionCacheUsage, nip19, type NDKEvent, type NDKFilter, type NDKKind } from '@nostr-dev-kit/ndk';
import { parse1301Event } from '../../src/services/fitness/parse1301';
import { RACES, rankRace, formatRaceTime, startOfWeekSeconds } from '../../src/services/leaderboard/bestEfforts';

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];

async function fastest(ndk: NDK, filter: NDKFilter) {
  const urls = [...ndk.pool.relays.keys()];
  const events = new Map<string, NDKEvent>();
  const t = Date.now(); let first = -1;
  const subs = urls.map((url) => ndk.subscribe(filter, { closeOnEose: true, cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY, relaySet: NDKRelaySet.fromRelayUrls([url], ndk) }));
  await new Promise<void>((resolve) => {
    let done = false; const finish = () => { if (!done) { done = true; resolve(); } };
    setTimeout(finish, 4000);
    for (const s of subs) { s.on('event', (e: NDKEvent) => events.set(e.id, e)); s.once('eose', () => { if (first < 0) first = Date.now() - t; setTimeout(finish, 600); }); }
  });
  subs.forEach((s) => s.stop());
  return { events: [...events.values()], firstEose: first, total: Date.now() - t, relays: urls.length };
}

(async () => {
  const weeksBack = Number(process.argv[2] || 0);
  const ndk = new NDK({ explicitRelayUrls: RELAYS });
  ndk.connect(3000); // don't wait: queries go out as each relay connects
  const since = startOfWeekSeconds() - weeksBack * 7 * 86400;
  const until = since + 7 * 86400;
  const notes = await fastest(ndk, { kinds: [1301 as NDKKind], '#t': ['Running', 'running'], since, until, limit: 1000 });
  const runs = notes.events.map((e) => parse1301Event({ id: e.id, pubkey: e.pubkey, created_at: e.created_at ?? 0, tags: e.tags }))
    .filter((w) => w.type === 'running')
    .map((w) => ({ pubkey: w.nostrPubkey, distanceMeters: w.distance ?? 0, durationSeconds: w.duration, splits: w.splits }));
  const ranked = RACES.map((r) => ({ r, e: rankRace(runs, r) }));
  const authors = [...new Set(ranked.flatMap((x) => x.e.map((e) => e.pubkey)))];
  const prof = authors.length ? await fastest(ndk, { kinds: [0 as NDKKind], authors, limit: authors.length * 3 }) : { events: [], firstEose: 0, total: 0 };
  const names = new Map(prof.events.map((e) => { try { const c = JSON.parse(e.content); return [e.pubkey, c.display_name || c.name]; } catch { return [e.pubkey, undefined]; } }));
  console.log(`week of ${new Date(since * 1000).toDateString()} | ${notes.relays} relays | notes ${notes.events.length}, running ${runs.length}`);
  console.log(`notes: first EOSE ${notes.firstEose}ms, done ${notes.total}ms | profiles: ${prof.events.length} in ${prof.total}ms`);
  for (const { r, e } of ranked) {
    console.log(`${r.title}: ${e.length ? e.map((x, i) => `${i + 1}. ${names.get(x.pubkey) || nip19.npubEncode(x.pubkey).slice(0, 12)} ${formatRaceTime(x.seconds)}`).join(' | ') : '(empty)'}`);
  }
  process.exit(0);
})();
