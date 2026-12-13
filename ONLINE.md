# The Last Summer — online alpha

## Run
Requires Docker Compose with BuildKit and read access to the private multiplayer-framework repository.
Set environment variables locally (never commit credentials):
- MF_GITHUB_TOKEN: token with read access to DmitryLedentsov/multiplayer-framework.
- SECURITY_JWT_SECRET: strong random secret of at least 32 characters.
- MF_INTERNAL_SERVICE_TOKEN: separate strong random secret.
- PUBLIC_URL: public frontend URL, defaults to http://localhost:8080. Use HTTPS behind a reverse proxy for production.

Run `docker compose up --build`, open http://localhost:8080. The original demo remains at /offline.html and branch demo.
Framework source is pinned to 1221104f36d7aa2ed159f9cbaf237a42ee09bd93; Maven dependencies are built locally from that checkout. SDK is copied into the frontend image at build time, never committed. Maps are exported in a build stage, not on each room creation.

## Modes
Siege: Last Bus, one life, cooperative survival, up to eight humans/bots, up to 18 living monsters, bus window 444–474 seconds.
Elimination: all ten existing maps, last survivor wins, no respawn. Owner starts both modes. Humans replace available bot slots before start. Gameplay state is authoritative on GameService. The client predicts its own movement and interpolates remote snapshots; it does not decide damage. Geometry uses a shared immutable server-side grid exported from the actual browser scenes (height sampled at approximately 0.5m intervals).

## Performance and verification
50Hz server simulation, 20Hz snapshot and input targets, compact positional wire arrays, 100ms remote interpolation, bounded extrapolation, static collision broadphase, shared map geometry, bounded A* queries, pooled projectiles and remote actor models.
`npm test` runs client and protocol tests. `npm run export:maps` uses Playwright Chromium (install it first). Multiplayer verification workflow compiles and benchmarks the pure Java core, exports maps, then runs Spring integration if MF_GITHUB_TOKEN is set as an Actions secret. The CPU benchmark excludes network, serialization in the framework, and GPU. Test two real browsers on the deployment machine before increasing room/worker limits. No claim of target-device FPS or production load capacity is made.
