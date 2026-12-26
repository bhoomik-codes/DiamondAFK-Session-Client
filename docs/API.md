# API contract: independent local runtime

This is **not** the DiamondAFK website's existing API. It belongs only to this new project. Requests must be made to the same origin, default `http://127.0.0.1:8765`, with `Authorization: Bearer <local admin token>`. POST/PATCH JSON requests need `Content-Type: application/json`. Endpoints return JSON, errors `{"error":"..."}`. No shared DB, cookies, cross-origin endpoints, or upstream production calls.

| Method | Route | Result |
|---|---|---|
| GET | /healthz | Process health only; no sensitive fields |
| GET | /api/status | accounts, resources, events |
| GET | /api/servers | servers, excluding private authorization notes |
| POST | /api/accounts | Body label, serverId; account |
| PATCH | /api/accounts/:id | Body serverId; account (stopped only) |
| POST | /api/accounts/:id/start | Accepted request; account (not online yet) |
| POST | /api/accounts/:id/stop | Accepted request; account |
| GET | /api/accounts/:id/history | events (latest 200) |
| GET | /api/accounts/:id/chat | last 100 messages, permission required |
| GET | /api/accounts/:id/inventory | items, capturedAt; permission required |
| GET | /api/accounts/:id/players | players, capturedAt; permission required |
| GET | /api/accounts/:id/viewer | position/yaw/pitch/blocks/capturedAt; permission required |

The public account object omits Minecraft profile UUID and all credential data. `username` remains null until actual profile resolution; `state` is offline/authenticating/connecting/online/retry_wait/stopping/error. It includes `serverId`, server address, version, uptimeMs, latencyMs, lastConnectedAt, disconnectReason, lastError, playerCount, and optional expiring deviceCode when authenticating. DeviceCode includes public user code and official verification URL; treat it as sensitive, never relay automatically. Events include at, accountId, type, message. Poll status or history for actual events; no external delivery currently. Metrics describe observed events only, no gameplay/activity simulation.

## Existing DiamondAFK integration: blocked pending contract

Actual `RUNTIME_API.md` and backend files were not available in searched connected repositories/files. No endpoint, callback URL, API key convention, schema or signature was guessed. No existing website, bot, or production DB was touched.

Once the owner supplies the actual contract:
1. Review its start/stop/status/event/error/activity schema and authentication rules.
2. Implement a separate mapping adapter over `RuntimeOperations` in `src/integration.ts`, with idempotency, timestamp validation, bounded retries and message validation according to that contract.
3. Add contract tests against an authorized local or staging fake using exact documented request/response bodies.
4. Verify authorization/tenant isolation and explicitly approve any staging or production rollout separately.

The static Sites preview is intentionally disconnected, contains no token field or production API access, and cannot run the Node/TCP worker. Use the local runtime for functionality.
