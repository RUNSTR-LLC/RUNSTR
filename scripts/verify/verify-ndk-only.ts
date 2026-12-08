/**
 * NDK only: no app file imports nostr-tools directly (2026-12-08).
 * NDK re-exports nip19; pubkeys come from NDKPrivateKeySigner.
 *
 * Run: npx tsx scripts/verify/verify-ndk-only.ts
 */
import { execSync } from 'child_process';
import { NDKPrivateKeySigner, nip19 } from '@nostr-dev-kit/ndk';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};

const hits = execSync(`grep -rln "from 'nostr-tools'\\|import('nostr-tools')" src || true`).toString().trim();
check(hits === '', `no nostr-tools imports in src${hits ? `: ${hits}` : ''}`);

// Known vector: private key 1 -> secp256k1 generator x-coordinate
const sk = new Uint8Array(32); sk[31] = 1;
const pk = new NDKPrivateKeySigner(sk).pubkey;
check(pk === '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798', 'NDK derives the right pubkey');
check(nip19.decode(nip19.npubEncode(pk)).data === pk, 'NDK nip19 round-trips an npub');

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
