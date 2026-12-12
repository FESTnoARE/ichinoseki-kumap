# GitHub Pages + WebAssembly migration decision

## Decision

Prefer GitHub Pages as the primary hosting target. Keep the existing React/Next.js UI and Leaflet map; do not rewrite the interface in a WebAssembly UI framework. Use WebAssembly only for measured, CPU-bound client-side processing where it provides a clear benefit. Ordinary UI state, network I/O, browser APIs, and Japanese text handling remain in TypeScript.

## Hosting constraints

GitHub Pages serves static files and does not execute Next.js Route Handlers, server components that require runtime data, or server-side secrets. A successful static export therefore requires removing runtime dependence on `/api/sightings` and `/api/localities`. The project Pages URL is a project-site URL, so every local asset, navigation target, manifest URL, and service-worker scope must work below `/ichinoseki-kumap/`.

## Target architecture

- **Presentation:** retain React components, existing UI, Leaflet and list/map switching.
- **Build:** Next.js static export, with project-site base path and trailing-slash-safe routes.
- **Locality search:** import the existing provisional 148-entry locality dataset into the browser. Keep the provenance and provisional-data warning visible; do not imply official boundary or code authority.
- **Sighting feed:** browser-side read-only request to the narrowly scoped Supabase public view. Only the public URL and anon key may be exposed in the browser. Never ship `SUPABASE_SERVICE_ROLE_KEY`, ingestion credentials, or other server secrets. If the public read configuration is absent or unavailable, show an honest empty/unavailable state; never add fabricated sample sightings.
- **Source status:** display the registry's static fallback status in the static app. Live operational status requires a separately secured public read endpoint/view and must not expose internal diagnostics.
- **PWA:** scope the manifest and service worker to the project-site path. Never cache live sighting responses as if they were current data.
- **WebAssembly:** add a small, versioned WASM module only after profiling identifies a stable CPU-bound operation. Keep JS/TS fallback behavior, validate inputs and outputs at the boundary, and test parity. Do not move Japanese normalization or UI behavior into WASM merely to claim WASM usage.

## Migration sequence

1. Extract and test browser-safe data access and locality filtering, with no API route assumptions.
2. Add WASM build, loader, validation and TypeScript fallback for a benchmarked pure computation. Keep a JS fallback if WASM is unsupported or fails to load.
3. Enable static export and project-site base path; resolve all dynamic/server-only build blockers.
4. Update manifest, icons, service-worker registration, cache keys and navigation for the project path.
5. Add a GitHub Actions Pages workflow. Publish only after lint, unit tests, dependency audit, static build and the existing database migration smoke tests pass.
6. Verify the deployed root page, assets, locality search, empty-feed safety messaging, PWA scope and map/list interactions.

## Acceptance criteria

- Existing visible UI and list/map behavior are preserved.
- No Next.js runtime API is required by the published site.
- No service-role key or ingestion secret appears in generated files or browser requests.
- Pages works at `https://festnoare.github.io/ichinoseki-kumap/` and refreshes nested/static routes safely.
- Locality filtering returns the same results with WASM and JS fallback.
- Live data failures are clearly distinguished from zero sightings.
- No fabricated sighting records are introduced.
- CI and post-deploy smoke checks pass before announcing the public URL.

## Current migration status

This document records the approved target architecture. The production app remains on its existing runtime deployment configuration until the browser data layer, static export, WASM module, and Pages workflow are implemented and verified together. This avoids switching Pages on while the current dynamic API routes would make the export incomplete.
