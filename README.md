# DiamondAFK | Session Client

Independent, authorized Minecraft Java session engine. **No production website or database changes.** The companion dashboard is local-first; the hosted preview does not initiate Minecraft connections.

## Quick start

Requires Node.js 24 LTS or newer, npm, and a Microsoft Java-entitled account. Local fixture tests do not require a Microsoft account.

```sh
git clone https://github.com/bhoomik-codes/DiamondAFK-Session-Client.git
cd DiamondAFK-Session-Client
npm ci
npm run setup
npm run build
npm start
```

1. `npm run setup` creates private `.env` (two independent random secrets) and an **empty** `servers.json`. Never commit either. Read `DIAMOND_ADMIN_TOKEN` from your local `.env`; do not send it in chat.
2. Add only server addresses you own or whose operator explicitly allows automated persistent sessions. Use `servers.example.json` as a structure reference; the placeholder is not a real service. Document authorization and separately enable chat/inventory/player information/POV/recovery if permitted. Restart the runtime after changing the allowlist.
3. Set `MICROSOFT_CLIENT_ID` to your registered Microsoft public client application ID using personal accounts and device-code flow with appropriate Xbox Live/Minecraft service access. Third-party app registration and live access have **not** been verified. The engine never asks for a Microsoft password.
4. Open **http://127.0.0.1:8765**. Enter the local operator token. Add an account label, select an approved server, and start. If prompted, personally open the Microsoft verification page and enter the one-time displayed code.
5. Stop a session when finished. Ctrl+C stops the local runtime and its workers; no automatic restart of interrupted sessions.

### Docker (prepared, not executed in the build environment)

Run setup using Node, configure `.env` and `servers.json`, then:

```sh
docker compose up --build -d
docker compose logs -f runtime
docker compose down
```

Access only via the loopback-bound host port. Do not expose to the Internet; this is a single-operator service, not a production multi-tenant SaaS. Use encrypted tunnels for remote self-access and leave the hosted preview disconnected.

## What is implemented

- Process-per-account workers, actual protocol spawn-based online status, bounded timeouts and cleanup.
- Microsoft OAuth device-code adapter + encrypted per-account token caches, profile identity binding.
- Operator-configured allowlist, explicit feature permissions, account assignment, manual start/stop.
- Actual chat, inventory and player-list snapshots; bounded read-only, block-based POV from real loaded blocks (not a pixel-exact screenshot).
- Connection history in a separate SQLite DB, actual process memory measurements, last connection, latency from player-info packets, disconnect and error reasons.
- Recovery only on explicit recoverable transport error codes, if authorized. All server kicks, idle disconnects, ambiguous clean closures and auth errors stop. No movement, chat commands, interaction, simulated activity, auto-respawn or idle evasion.
- Local API and Three.js desktop/mobile dashboard; private static Sites preview.

## Verified compatibility

| Version | Local protocol server | Result |
|---|---|---|
| Java 1.16.5 | Flying Squid loopback, offline test identities | Two real protocol connections; chat, inventory, player snapshot, block POV, policy kick, stop passed |
| Java 1.21.4 | Flying Squid loopback, offline test identity | Real spawn, player snapshot, stop passed |
| Other Java versions | Not tested | Rejected by version allowlist |
| Online-mode or external server | None authorized for testing | Not yet verified |

`npm test` runs automated tests against local fixtures. It never connects to a public Minecraft server or live Microsoft account. The mock auth test verifies adapter plumbing, callback fields and encrypted persistence, not Microsoft's live token exchange. Seven automated runtime tests passed. The production dependency audit reported zero known advisories after pinning the patched transitive uuid version. This is not a security certification.

Optional real-browser smoke test: install a Chromium browser with `npx playwright install chromium` or set `CHROMIUM_PATH` to a compatible local executable, then run `npm run test:ui`. Desktop and 390px mobile loopback tests passed: unlock, add account, real spawn, chat, block POV, stop, and disconnected preview.

**Private hosted console preview:** https://diamondafk-session-console.airycanopy64.chatgpt.site (owner sign-in required; no TCP runtime or account credentials).

## Documentation

- [Architecture and threat model](docs/ARCHITECTURE.md)
- [Local API and website integration boundary](docs/API.md)
- [Compatibility and limitations](docs/COMPATIBILITY.md)
- [Deployment and backup](docs/DEPLOYMENT.md)

Upstream: [Mineflayer](https://github.com/PrismarineJS/mineflayer), [Prismarine Auth](https://github.com/PrismarineJS/prismarine-auth), [Flying Squid](https://github.com/PrismarineJS/flying-squid), [Three.js](https://threejs.org/). No affiliation with Mojang or Microsoft is implied.
