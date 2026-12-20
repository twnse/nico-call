# Talk to Nico — call page (LOCAL BUILD ONLY, not deployed)

Built 2026-12-19, following the established pattern of the other hosts'
pages (Shiny Houses / A&J / Revive: a separate small page project).

- `index.html` — the shipped-pattern page: Nico branding, EN/ES,
  camera-ON note, disabled "Coming Soon" start button, and the brain
  connection point comment (worker agent `nico-agent`, LemonSlice avatar
  NICO AIRPORT LOUNGE V2 `agent_1374828aeec0c1d5`).
- `avatar.png` — Naydu's approved Nico image (`nico-v17-pocket-logo.png`,
  her real gold logo on the left top pocket). `logo.png` — TWNS&E gold logo.
- `app/api/get-express-token/route.ts` + `dispatch-status/route.ts` —
  the token/dispatch routes, same shape as the BOLEY landing page's
  routes but dispatching **`nico-agent`** and **fail-closed while
  `NICO_PAUSED` is not "0"** (the worker rejects calls too). TypeScript
  typecheck passed 2026-12-19 (`tsc -p tsconfig.json`, exit 0) using the
  BOLEY landing repo's installed toolchain.
- Deliberately NOT copied from BOLEY's page: the paid-session/Stripe
  verification layer. Nico's payment step is Naydu's decision, pending.

Nothing here is deployed. Deploy (her yes) comes after worker
certification (~1.2¢, her yes) and her paid test call.
