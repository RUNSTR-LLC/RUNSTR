# Idea: a simple RUNSTR watch app (anonymous, standalone)

Status: parked 2026-12-09.

## The idea

A watch-only run tracker, no phone needed. Anonymous only: on first launch it
creates a new npub/nsec (like the phone app's "Start"). Three screens:

1. Start/Stop with time, distance, pace
2. Run history
3. Key screen: create and back up the key

Each finished run publishes a kind 1301 note in exactly the phone app's
format (`src/services/nostr/run1301.ts`; the golden check
`scripts/verify/verify-run1301.ts` is the spec to test against). No
leaderboard, feed, or settings.

## Things that shape it

1. **Separate native app.** React Native doesn't run on watches: Swift/SwiftUI
   for Apple Watch, Kotlin for Wear OS. Only the note format and best-effort
   logic carry over (small, easy to port).
2. **Apple Watch networking (verify first).** As far as I know, watchOS
   limits low-level networking, including WebSockets, to audio-streaming and
   calling apps (Apple tech note TN3135). Relays speak WebSocket, so a
   standalone Apple Watch app may not be able to publish directly.
   Workaround: a tiny HTTPS endpoint that accepts a signed event and forwards
   it to relays. The watch signs, so the endpoint can't alter runs or post as
   anyone. Could share a service with the Claude connector idea. Wear OS has
   no such restriction.
3. **Key backup.** An nsec as text on a watch is unusable. Show it as a QR
   code that the phone app scans in Advanced login; that also links watch and
   phone to the same identity. Without a backup, a lost watch loses the
   identity (runs stay on relays).
4. **Tracking.** The watch's GPS and workout APIs give distance and heart
   rate. Apple Watch runs also land in Apple Health, so the phone app's
   history shows them via the existing import.
5. **Offline.** Queue runs on the watch; publish when it next has a
   connection (local-first, like the phone app).

## Platforms (as of 2026-12)

Wear OS runs on:
- Samsung Galaxy Watch 4 and later (incl. Watch 9, Watch Ultra): the
  largest Wear OS base
- Google Pixel Watch 1–5
- OnePlus Watch 2/3, Mobvoi TicWatch, Xiaomi Watch 2, Casio G-Shock (Wear OS
  model), Montblanc Summit

Not Wear OS: Apple Watch (watchOS, iPhone only), Garmin, Coros, Polar, Suunto
(the serious runner's watches), Fitbit, Amazfit, Huawei. Wear OS watches pair
only with Android phones.

Garmin has Connect IQ but it's limited; Garmin runs already reach the phone
app through Apple Health / Health Connect.

## Recommendation

Start with **Wear OS**: relays reachable directly, Android Studio is already
installed, Galaxy/Pixel watches have GPS and run standalone, and the Nostr
crowd leans Android (Amber, zap.store). Apple Watch second, once the relay
endpoint is decided (and Xcode is reinstalled).

## Trade-off

A new app in a new language, maybe a small hosted service: against "subtract,
don't add". The cheap alternative (run with any watch, phone imports via
Health) already exists; what it lacks is the watch-only, no-phone, anonymous
experience, which is the whole pitch.
