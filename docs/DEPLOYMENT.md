# Installation, deployment and backup

Follow README first. Node 24, package lock, same-origin local UI, independent runtime data directory. Dockerfile uses multi-stage build, non-root user, read-only root filesystem via Compose, limited resources, no extra capabilities, volume for SQLite and encrypted cache, loopback-only host port. No actual Docker build was possible on the development host (Docker unavailable); check `docker compose config`, then build and test locally. Do not deploy to production.

## Backups
1. Stop sessions and gracefully shut down the runtime. Verify the process is stopped.
2. Copy the entire local data directory (including any SQLite WAL/SHM files and credentials directory) and `servers.json` into an access-restricted encrypted backup. For Docker, stop the service then export the named volume using a trusted local backup process. Never copy a live SQLite file alone.
3. Keep storage encryption key in a separate trusted secret manager/secure backup; without it cache restoration is impossible. Do not include `.env` in source control or upload it with a backup. Rotate the operator token independently if needed.
4. Restore data into a stopped instance with appropriate ownership and permissions. Reapply matching key and allowlist. Start and verify account/history data. Interrupted sessions stay offline; manual approval is required.

## Operational safeguards
- Start with one account, document server consent, monitor RSS and actual disconnects before increasing concurrency.
- If using a Microsoft app, ensure owner has provisioned the appropriate public-client permissions; live token acquisition has not been demonstrated here.
- Inspect stderr/structured lifecycle logs, use health endpoint for process health only. Avoid debug logging on tokens. The operator UI never forwards them.
- Revoking account authorization: stop its session, revoke application access in the Microsoft account and remove the account's encrypted cache files while the runtime is stopped. A bound identity cannot be silently replaced. Database migration/admin account deletion UI is future work.
- For remote use prefer a private authenticated tunnel to loopback; don't modify Origin/Host checks to make public access work. No Internet exposure.
