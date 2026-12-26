# Zetta Cloud Browser — Phase 1 starter

A Cloudflare Workers application shell for a private, single-user cloud browser. This first phase provides the responsive browser interface and authenticated cloud storage for browsing history, bookmarks, and saved tab metadata. It does **not** yet render live websites: that requires the Obscura Container integration in Phase 2.

## What is included

- Responsive Zetta browser UI (phone and desktop layouts)
- Cloudflare Access authentication; the Worker validates the Access JWT on every API request
- D1 schema and API for history, bookmarks, and saved tabs
- A container Dockerfile for building Obscura from a complete upstream checkout
- No Firebase, no separate application server, and no public unauthenticated profile API

## Important source note

The Obscura text export supplied for this project is useful documentation/reference material, but it is not a complete build checkout: the export omits required repository contents such as `Cargo.lock`, the `vendor/` directory, and the CLI `main.rs`. Do not build a production image from that text reconstruction. For Phase 2, add a complete clone of the upstream Obscura repository at `obscura-engine/` and use it as the Docker build context. Keep its upstream LICENSE and notices intact.

## Phase 1 — deploy on the current Free plan

1. Install Node.js 20+ and Docker is **not** required for Phase 1.
2. Create a Cloudflare D1 database named `zetta-browser-db`.
3. Replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.jsonc` with the database ID returned by Cloudflare.
4. Configure Cloudflare Access for the Zetta hostname. Create a self-hosted application and an allow policy limited to your own email address.
5. Set the Worker variables `ACCESS_TEAM_DOMAIN` (for example `myteam.cloudflareaccess.com`) and `ACCESS_AUD` (the Access application's audience tag). Do not commit secrets.
6. Run `npm install`.
7. Apply the schema: `npx wrangler d1 execute zetta-browser-db --remote --file=./db/0001_initial.sql`.
8. Preview: `npm run dev`.
9. Deploy the static interface and Worker API: `npm run deploy`.

The app will only show account data after the hostname is protected by Cloudflare Access and the JWT settings are correct. Use a private test hostname until access rules are verified.

## Phase 2 — enable Obscura when ready for Workers Paid

Cloudflare Containers are not available on Workers Free. Keep Phase 1 deployed while the engine integration is prepared locally. When you choose to upgrade:

1. Enable Workers Paid in the Cloudflare dashboard and review current usage pricing before deploying.
2. Obtain a complete upstream Obscura checkout and place it in `obscura-engine/`.
3. Build and test the container image locally with Docker before publishing it.
4. Add a Durable Object Container definition to `wrangler.jsonc` and route authenticated browser sessions to a per-user Obscura instance.
5. Add the profile persistence adapter: Obscura's cookie/localStorage profile must be encrypted and synchronized to R2 (or another durable store) because container-local disk is not a permanent data store.
6. Implement the interactive browser transport (CDP/WebSocket plus a page rendering/input bridge). Obscura's CDP endpoint is not itself a complete browser UI.
7. Test restart recovery, session isolation, history capture, and multi-device continuation before using real accounts.

## Data and privacy

- History rows are retained until you explicitly delete them; there is no automatic expiry in the included schema.
- Each API query is scoped to the authenticated Cloudflare Access `sub` claim.
- Browser cookies are not stored by this Phase 1 app. Do not put cookie values or tokens in D1 history records.
- Do not expose the Obscura CDP endpoint directly to the public internet. Put it behind authenticated Worker routing and a strong per-session boundary.
- A Cloudflare Access policy is mandatory. Do not deploy this app publicly without it.

## Known Phase 1 limitations

- The address bar records a visit but cannot display the website until Phase 2's engine and rendering bridge are connected.
- The saved tabs API is ready, but full tab restore UI is not yet implemented.
- Browser history is recorded when a user submits an address through the Zetta UI; automatic navigation capture requires the Obscura event bridge in Phase 2.
- Search currently records a Google search URL; it does not embed Google or another site in the page.
