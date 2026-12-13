# The Last Summer — online alpha

## DPM deployment (production)

The default compose.yml is DPM-native. No host ports are published. PostgreSQL has a dedicated named volume, MainService and GameService stay on the project's private network, only Nginx joins the external dpm-proxy network. Traefik routes the selected hostname to Nginx, redirects HTTP to HTTPS, and obtains a Let's Encrypt certificate. Nginx routes /api/ and /ws to the correct private services; internal framework endpoints are not published.

1. Point a DNS hostname at the DPM server and ensure DPM HTTPS is enabled (websecure + letsencrypt, TCP 80/443).
2. In DPM add repository DmitryLedentsov/the-last-summer, branch master, compose file compose.yml. Use project name the-last-summer.
3. Paste deploy/dpm.env.example into the project environment editor. Replace PUBLIC_HOST, MF_GITHUB_TOKEN, POSTGRES_PASSWORD, SECURITY_JWT_SECRET and MF_INTERNAL_SERVICE_TOKEN. Generate the last three independently with openssl rand -hex 32. Save the values across redeployments. Never commit them. PUBLIC_URL is optional and normally derived as https://PUBLIC_HOST.
4. Deploy. Compose builds with BuildKit; the fine-grained token needs read-only Contents on multiplayer-framework. It is a build secret, not a runtime environment variable. The same token can be added separately to GitHub Actions as MF_GITHUB_TOKEN.
5. Check all four services are healthy, open the HTTPS site, create two accounts, create a room, join and start a match. Verify WebSocket upgrade and that accounts persist after a redeploy.

DPM already handles git polling and redeployment. Do not remove the postgres-data volume. Choose a hostname distinct from Tank Game. Only the frontend is attached to the shared proxy; priority 1000 prevents Tank Game's existing hostless HTTP routes from taking these requests.

For local standalone development use `docker compose -f compose.local.yml up --build` with MF_GITHUB_TOKEN, SECURITY_JWT_SECRET and MF_INTERNAL_SERVICE_TOKEN in the local environment. It uses port 8080 and H2, not the production database. The original offline demo remains at /offline.html and branch demo.

Framework source is pinned to 1221104f36d7aa2ed159f9cbaf237a42ee09bd93; Maven dependencies are built locally from that checkout. SDK is copied into the frontend image at build time, never committed. Maps are exported in a build stage, not on each room creation.

## Modes
Siege: Last Bus, one life, cooperative survival, up to eight humans/bots, up to 18 living monsters, bus window 444–474 seconds.
Elimination: all ten existing maps, last survivor wins, no respawn. Owner starts both modes. Humans replace available bot slots before start. Gameplay state is authoritative on GameService. The client predicts its own movement and interpolates remote snapshots; it does not decide damage. Geometry uses a shared immutable server-side grid exported from the actual browser scenes (height sampled at approximately 0.5m intervals).

## Performance and verification
50Hz server simulation, 20Hz snapshot and input targets, compact positional wire arrays, 100ms remote interpolation, bounded extrapolation, static collision broadphase, shared map geometry, bounded A* queries, pooled projectiles and remote actor models.
`npm test` runs client and protocol tests. `npm run export:maps` uses Playwright Chromium (install it first). Multiplayer verification workflow compiles and benchmarks the pure Java core, exports maps, then runs Spring integration if MF_GITHUB_TOKEN is set as an Actions secret. The CPU benchmark excludes network, serialization in the framework, and GPU. Test two real browsers on the deployment machine before increasing room/worker limits. DPM deployment verification validates the actual rendered Compose configuration, then builds and smoke-tests the Docker stack through Nginx when the Actions token is present. No claim of target-device FPS or production load capacity is made.
