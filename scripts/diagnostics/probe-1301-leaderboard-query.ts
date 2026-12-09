/**
 * Measures how fast relays answer a leaderboard-style 1301 query:
 * running notes since a cutoff, by #t tag. Read-only, public data.
 *
 * Run: npx tsx scripts/diagnostics/probe-1301-leaderboard-query.ts [hours=24]
 */
import NDK, { NDKSubscriptionCacheUsage, type NDKEvent, type NDKKind } from '@nostr-dev-kit/ndk';

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const hours = Number(process.argv[2] || 24);

async function main() {
  const ndk = new NDK({ explicitRelayUrls: RELAYS });
  const t0 = Date.now();
  await ndk.connect(4000);
  const tConnect = Date.now() - t0;
  const since = Math.floor(Date.now() / 1000) - hours * 3600;
  const events = new Map<string, NDKEvent>();
  let tFirst = 0;
  const t1 = Date.now();
  await new Promise<void>((resolve) => {
    const sub = ndk.subscribe(
      { kinds: [1301 as NDKKind], '#t': ['Running', 'running'], since, limit: 2000 },
      { cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY, closeOnEose: true }
    );
    sub.on('event', (e: NDKEvent) => { if (!tFirst) tFirst = Date.now() - t1; events.set(e.id, e); });
    sub.on('eose', () => resolve());
    setTimeout(resolve, 8000);
  });
  const tEose = Date.now() - t1;
  const list = [...events.values()];
  const authors = new Set(list.map((e) => e.pubkey));
  const runstr = list.filter((e) => e.tags.some((t) => t[0] === 'client' && t[1] === 'RUNSTR'));
  const withSplits = list.filter((e) => e.tags.some((t) => t[0] === 'split'));
  const with5k = list.filter((e) => e.tags.some((t) => t[0] === 'split' && Number(t[1]) >= 5));
  console.log(`window: last ${hours}h | connect ${tConnect}ms | first event ${tFirst}ms | EOSE ${tEose}ms`);
  console.log(`notes ${list.length} | runners ${authors.size} | RUNSTR client ${runstr.length} | with splits ${withSplits.length} | reaching 5 km split ${with5k.length}`);
  console.log(`payload ~${Math.round(JSON.stringify(list.map((e) => e.rawEvent())).length / 1024)} KB`);
  process.exit(0);
}
main();
