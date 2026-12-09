/**
 * How much kind 1 running content is on relays, and how clean is it?
 * Counts notes per hashtag over N days and prints a sample.
 *
 * Run: npx tsx scripts/diagnostics/probe-running-kind1-feed.ts [days=7]
 */
import NDK, { NDKRelaySet, NDKSubscriptionCacheUsage, type NDKEvent, type NDKFilter, type NDKKind } from '@nostr-dev-kit/ndk';

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const TAGS = ['running', 'run', 'runstr', 'marathon', 'trailrunning', 'runner', '5k', '10k'];

async function fetchAll(ndk: NDK, filter: NDKFilter) {
  const events = new Map<string, NDKEvent>();
  const t = Date.now(); let first = -1;
  await Promise.all(RELAYS.map((url) => new Promise<void>((resolve) => {
    const sub = ndk.subscribe(filter, { closeOnEose: true, cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY, relaySet: NDKRelaySet.fromRelayUrls([url], ndk) });
    sub.on('event', (e: NDKEvent) => events.set(e.id, e));
    sub.on('eose', () => { if (first < 0) first = Date.now() - t; resolve(); });
    setTimeout(resolve, 6000);
  })));
  return { events: [...events.values()], first };
}

(async () => {
  const days = Number(process.argv[2] || 7);
  const ndk = new NDK({ explicitRelayUrls: RELAYS }); await ndk.connect(5000);
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  // One query per hashtag: some relays handle multi-value #t filters badly
  const merged = new Map<string, NDKEvent>(); let first = -1;
  for (const tag of TAGS.flatMap((t) => [t, t[0].toUpperCase() + t.slice(1)])) {
    const r = await fetchAll(ndk, { kinds: [1 as NDKKind], '#t': [tag], since, limit: 500 });
    r.events.forEach((e) => merged.set(e.id, e)); if (first < 0) first = r.first;
  }
  const events = [...merged.values()];
  const per: Record<string, number> = {};
  for (const e of events) for (const t of new Set(e.tags.filter((x) => x[0] === 't').map((x) => x[1].toLowerCase()))) if (TAGS.includes(t)) per[t] = (per[t] || 0) + 1;
  const authors = new Set(events.map((e) => e.pubkey));
  const withImg = events.filter((e) => /https?:\/\/\S+\.(jpe?g|png|gif|webp)/i.test(e.content)).length;
  const manyTags = events.filter((e) => e.tags.filter((x) => x[0] === 't').length > 8).length;
  const byAuthor = [...authors].map((a) => events.filter((e) => e.pubkey === a).length).sort((a, b) => b - a);
  console.log(`last ${days}d: ${events.length} notes, ${authors.size} authors, first EOSE ${first}ms`);
  console.log(`per tag: ${JSON.stringify(per)}`);
  console.log(`with images: ${withImg} | >8 hashtags (spam-ish): ${manyTags} | top authors' note counts: ${byAuthor.slice(0, 5).join(', ')}`);
  for (const e of events.sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0)).slice(0, 12)) {
    console.log(`- [${e.tags.filter((x) => x[0] === 't').map((x) => x[1]).slice(0, 5).join(',')}] ${e.content.replace(/\s+/g, ' ').slice(0, 110)}`);
  }
  process.exit(0);
})();
