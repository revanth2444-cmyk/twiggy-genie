# Twiggy Genie implementation status

This document describes the current working update. It is not a claim that the hackathon entry has passed the hidden evaluator.

## Implemented in this update

- Evaluation-token endpoint: `POST /api/eval/token`, accepting either the profile object directly or under `profile`.
- High-entropy bearer tokens with 24-hour expiry; only SHA-256 token hashes are stored.
- Bearer authentication on MCP POST requests.
- Async request context scopes profiles, carts, addresses, previews and orders to each MCP user.
- Restaurant and dish catalogue remains shared and read-only.
- `preview_order` creates a random confirmation ID; only its hash is stored.
- `place_order` requires that ID; it expires after five minutes and is claimed once in a transaction.
- Cart mutation rejects quantities that exceed the saved total budget.
- Provider system guidance treats restaurant/menu content as untrusted data.
- MCP HTTP integration script now checks unauthenticated rejection, token issuance and all eight tools.
- Vercel build configuration requires `DATABASE_URL`, migrates the database and imports the catalogue before building.

## Checks performed in this working environment

- JavaScript syntax checks passed for the edited `.js` files.
- Direct SQLite smoke tests passed for dataset seeding, user isolation, address/order privacy, bearer-token lookup, confirmation hashing, confirmation replay rejection, confirmation expiry and budget enforcement.

## Still required before calling the submission ready

- Install project dependencies and run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and `npm run test:mcp`.
- Resolve any issues those full checks uncover.
- Configure a persistent Neon/PostgreSQL `DATABASE_URL` and verify migrations, seed import and the authenticated MCP flow against it.
- Push the qualifying public GitHub repository and deploy to Vercel.
- Verify the live endpoint and submit the live URL and final three-line description.

The full dependency installation could not complete in this environment because npm registry DNS requests returned `EAI_AGAIN`. No live Neon, GitHub or Vercel deployment has been performed here.
