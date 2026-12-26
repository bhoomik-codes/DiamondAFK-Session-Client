# Architecture

```mermaid
flowchart LR
  UI[Local dashboard] -->|Bearer, loopback| API[HTTP API]
  API --> M[Session manager]
  M --> SQL[(Local SQLite journal)]
  M <-->|Bounded IPC telemetry| W1[Worker A]
  M <-->|Bounded IPC telemetry| W2[Worker B]
  W1 --> VA[Encrypted cache A]
  W2 --> VB[Encrypted cache B]
  W1 --> MS[Microsoft OAuth device flow]
  W2 --> MS
  W1 --> MC[Authorized Java server]
  W2 --> MC
  SITE[Hosted static preview] -. no connections .- UI
```

**Interfaces.** `auth.ts`: injectable device auth provider and validated challenge. `vault.ts`: authenticated encryption cache factory. `manager.ts`: account assignment, lifecycle state, reconnection decisions, history and resources. `worker.ts`: isolated Mineflayer process, chat, inventory, players, bounded view. `store.ts`: SQLite records and capped event retention. `http.ts`: bounded authenticated JSON API. `integration.ts`: local interface; website adapter intentionally disabled until actual contract is supplied.

**Lifecycle.** offline → authenticating → connecting → online (only spawn) → stopping/offline. Real worker errors transition error/offline; recoverable network errors may enter retry_wait before a new attempt. A server kick never triggers reconnect. Session count and global start interval are bounded, and restart marks interrupted sessions offline instead of resuming them.

**Credential protection.** Device challenge is returned only to the authenticated local console in memory, not logs or SQLite. No password input. Microsoft tokens/cache stored by an AES-256-GCM cache factory with random nonce, cache/account scope AAD, atomic replace, private file permissions. The service binds the resolved Minecraft UUID to an account and rejects duplicate or changed identity before connecting. Store key and admin token are separate operator-provided secrets. OAuth tokens are passed to the protocol implementation in worker memory only.

**Threat model.** Single trusted operator with exclusive access to runtime data and secrets. Cleartext metadata/events are local, not encrypted; sensitive account and chat monitoring must be authorized. Workers are separate processes with bounded memory and sanitized error output; this is crash isolation, not a hardened sandbox against malicious code or the host operator. Dependencies are untrusted inputs requiring review, and the operator must manage updates. API rejects unexpected Host/Origin, requires 256-bit bearer token, limits request size and rate, uses no CORS or external network UI calls. No public listener by default. Outbound DNS is operator-controlled; no arbitrary destinations via API and no SRV redirect. No proxy rotation, anti-cheat bypass, or gameplay automation.

**Resource model.** Worker heap cap 192 MB, RSS check every 2s once online (default 384 MB); per-account 100 chat messages and 1,000 durable events, 250 visible players, 11×8×11 bounded block sample. Latest snapshots are memory-only, cleared on disconnect. Actual memory aggregate includes the parent and most recent child reports; pre-spawn workers have not reported yet. No invented ping or active state. The underlying protocol library handles normal connection packets, including stationary client updates and server teleport acknowledgements; the service never injects simulated input or attempts to reset idle timers. Global container memory and PID ceilings complement application checks.
