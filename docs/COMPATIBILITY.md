# Compatibility evidence

Local integration on Node.js 24.24.0 (Linux) with pinned Mineflayer 4.39.1, Prismarine Auth 3.1.1, Flying Squid 1.12.0 mock fixture. Minecraft protocol package is locked in package-lock.json.

- Java 1.16.5: two real local TCP clients; actual server spawn; unique test identities; chat reception, server-owned 3-diamond item in inventory, inventory isolation, player-list snapshots, observed nearby block data, explicit idle-policy kick, other account stays online, stop/worker cleanup.
- Java 1.21.4: real local TCP connection, spawn, player list, stop/cleanup.
- Network: loopback refused TCP, explicit authorized retry with backoff and bounded attempt count, stop cancels retry. Restart marks stale online sessions offline. No reconnection on ambiguous closure or server-kick.
- Auth: fake provider unit test for Microsoft device response normalization and encrypted token cache, profile flow. Neither real Microsoft sign-in nor actual online-mode join was performed because no authorized credentials/application or test server supplied.
- API: authenticated requests, cross-origin denial, unauthorized-server rejection, account isolation. Encryption: tampered ciphertext and copied ciphertext across scopes rejected.
- Docker: prepared, not built or run on available host.
- Browser: real Playwright/Chromium headless test of loopback runtime passed desktop and 390px mobile: local token unlock, account creation, start with actual spawn, chat, live block-based POV, stop, no horizontal overflow or JS errors; static preview fail-closed test passed. Hosted preview publication confirmed; signed-in hosted visual inspection not performed.
- Production dependency audit: zero reported advisories after explicit `uuid@11.1.1` override; repeated local protocol tests passed. No production security certification.

## Known limitations
Only two locally tested protocol versions are enabled; no external online-mode compatibility claim. No Bedrock, Realms, mods, proxy/anti-cheat-specific compatibility verified. A Microsoft app with approved Xbox/Minecraft service access may require additional configuration. The POV is a limited nearby solid-block reconstruction, not a full renderer or screenshot; no movement is performed. Player ping is the received Minecraft player-list value, not independently measured round-trip time; it may be null/stale. Worker resource checks sample after spawn, and the parent lacks actual child readings before then. Chat/inventory/player information/viewer disabled unless separately permitted; observations are bounded and volatile. SQLite event history retained by count, not archival. No public multi-tenant security or production certification. Website integration is disabled pending actual contract.
