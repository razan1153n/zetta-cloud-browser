# Phase 2 engineering notes

Cloudflare's current Container configuration uses a Durable Object class with a container image. See the official Cloudflare Containers Get Started and Wrangler configuration guides before adding the binding, as the Container API/configuration is evolving.

Recommended design:

- One authenticated browser profile per account (or per explicit profile)
- Durable Object routes requests to that account's container instance
- Obscura listens on an internal-only CDP port
- Worker authenticates every browser/control request
- WebSocket/CDP bridge is private and never exposes the raw endpoint or token to client JavaScript
- History events are written to D1 after successful top-level navigation
- Profile directory is restored from encrypted durable storage before Obscura starts and checkpointed after state changes
- Container restart must not delete profile data or history

Do not assume container disk survives sleep, replacement, or redeployment. Treat it as a working directory only.
