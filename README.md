# Twiggy Genie

A food-discovery and simulated ordering application built around the India AI Open Twiggy Genie dataset. Explore restaurant menus, build a private user cart, review totals and use the MCP commerce tools.

## Status

| Area | Status |
| --- | --- |
| Dataset import | 120 restaurants and 3,000 dishes imported from the supplied archive |
| Discovery, menus, cart and order history | SQLite and PostgreSQL adapters |
| Order preview and simulated tracking | Working locally |
| MCP | Eight tools over stateless Streamable HTTP; bearer-token auth implemented, end-to-end verification pending |
| Genie | Rule-based fallback with multi-turn preferences, substitutions and order history; optional streamed OpenAI-compatible provider |
| Delivery | Saved addresses, coordinate-based estimates and order progress |
| Language | Common Hinglish phrases and optional browser voice input |
| Evaluation | Food-focused run: 34 passed, 5 unavailable, 1 skipped |
| MCP bearer authentication and evaluation tokens | Implemented; runtime verification pending |
| Evaluation user isolation | Implemented for profile, cart, addresses, previews and orders; tests pending |
| Secure order confirmation | Random, hashed, expiring, single-use confirmation IDs implemented; integration verification pending |
| PostgreSQL | Schema migration and import implemented; local PostgreSQL-compatible tests passed |
| Neon and Vercel deployment | Live connection and deployment unverified |
| Public or multi-user use | Not ready until deployment and full security tests pass |

The browser demo uses a local demo workspace. MCP evaluation requests require bearer tokens and receive isolated user profiles, carts, addresses, previews and orders. This is still a simulated food-ordering prototype, not a live restaurant payment or fulfilment service. Do not claim production readiness until the full test suite, hosted PostgreSQL and public deployment are verified.

## Evaluation authentication

Create an isolated evaluator user with `POST /api/eval/token` and JSON `{ "diet":"veg", "allergens":[], "city":"Hyderabad", "budget":500 }`. The response includes a 24-hour bearer token. Send it as `Authorization: Bearer <token>` on every MCP POST. Each user has isolated profile, cart, address, preview and order data. `preview_order` returns a random `confirmationId`; `place_order` requires it, and it expires after five minutes and is single-use.

## Local setup

Use Node.js 24 and npm on Windows PowerShell.

```powershell
Set-Location 'C:\path\to\Twiggy-Genie'
npm ci
npm run import
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The database is created at `work/db/twiggy.sqlite` and seeded on first use. Import is repeatable and preserves the source IDs. The application binds to loopback in its npm scripts.

The [guided demo](http://127.0.0.1:3000/demo) runs the local ordering tools step by step and displays their actual results. It uses the saved profile and asks for confirmation before placing a simulated order.

## Dataset

The official archive was downloaded from [the hackathon dataset](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip). The original README, CSV and JSON files are in `data/original`. It contains 120 restaurants, 3,000 dishes and 40 intents across six cities. The source has no explicit inventory counts or delivery addresses. Empty allergen lists are treated as unknown when restrictions are set. Ratings are from the dataset.

## Configuration

The local rule-based assistant works without credentials. For an OpenAI-compatible provider, set `LLM_API_KEY`, `LLM_MODEL` and optionally `LLM_BASE_URL` in a local `.env.local` file. Next.js reads this file on startup. The provider integration streams text and invokes shared commerce tools. Live provider calls were not verified without a credential.

### PostgreSQL and Vercel

Leave `DATABASE_URL` blank for SQLite. To use PostgreSQL, including a Neon database, set `DATABASE_URL` in `.env.local` to the connection URL supplied by your database provider. For Vercel, add the same variable to the project environment settings. The configured `vercel-build` command refuses to build without PostgreSQL, then migrates and imports the catalogue before running the production build. Locally, run

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

The migration creates the schema and the seed imports the supplied dataset. PostgreSQL-compatible schema and commerce operations passed locally using PGlite. A remote Neon connection has not been verified. Keep the connection URL out of Git.

## Commerce behavior

Search uses saved city, diet and budget. The cart accepts one restaurant at a time. Prices are in rupees. The local model adds ₹35 delivery and 5% rounded tax. ETA is preparation time plus travel at 18 km/h. When a saved address has coordinates in the restaurant's city, the model uses the great-circle distance to the restaurant. Otherwise it assumes 3 km, yielding 10 travel minutes. It is an estimate. The simulator derives the current status from the persisted order creation time. Cancellation is available while placed or accepted.

Manage addresses in Profile. Voice input is available in browsers that support speech recognition and may use the browser vendor's speech service. The transcript remains editable before sending. The Hinglish parser covers a limited set of common phrases.

Review the complete cart before confirming. A changed cart requires a new preview. Orders above ₹2,000 require an additional confirmation and must still fit the saved budget.

## MCP

The endpoint is `http://127.0.0.1:3000/mcp`. It uses the official TypeScript SDK in stateless mode and requires an evaluation bearer token on every POST. Create a token with `POST /api/eval/token` as documented above. MCP Inspector can connect to this local endpoint using Streamable HTTP with an Authorization header.

| Tool | Input |
| --- | --- |
| `search_restaurants` | Optional city, cuisine, diet, budget, rating, spice, maxSpice, maxEta, query, dishQuery, allergens |
| `get_menu` | restaurantId, optional compatibleOnly |
| `add_to_cart` | dishId, quantity |
| `view_cart` | Empty object |
| `preview_order` | Empty object |
| `place_order` | confirmationId returned by preview_order, optional confirmed and extra |
| `track_order` | orderId |
| `cancel_order` | orderId |

The SDK advertises input and output schemas through `tools/list`. Genie and MCP call the same tool registry. Local quantity editing and cart clearing also use the commerce service directly.

## Verification

```powershell
npm test
npm run eval:food
npm run build
npm run typecheck
npm run lint
npm run e2e
npm run test:mcp
# In a second terminal, after npm start
node scripts/smoke.js
```

The latest food-focused run passed 34 cases, identified 5 unavailable requests and skipped 1 security-focused case. Unavailable cases have no eligible dish under the documented city, diet, allergen, quantity and budget checks. They are reported separately and do not count as passes. Results are in `docs/evaluation-food.json`. The earlier full run is preserved in `docs/evaluation.json`. The harness selects the first recommendation when needed and previews and confirms eligible cases. It uses an isolated in-memory database and makes no external AI calls. This assessment does not cover every requested metric.

Strict TypeScript checking covers the web interface and route handlers. Commerce modules remain JavaScript. Five Playwright tests passed using the installed Microsoft Edge browser, including the guided demo, address management and selection of an alternative for an unavailable dish. The browser tests require Edge and use a separate local test database. Voice input requires a compatible browser and microphone and was not tested with live audio.

## Limitations

The browser demo remains a local demo workspace rather than a full account-management interface. Public deployment and hosted PostgreSQL are not yet verified. Group ordering is not implemented. External MCP Inspector compatibility has not been verified. The rule-based assistant is limited to a small set of phrases. Missing allergen information can make recommendations unavailable. The optional provider has not been tested with a live key.

See [Architecture](ARCHITECTURE.md), [API](docs/API.md), [Walkthrough](docs/WALKTHROUGH.md) and [Publishing](docs/PUBLISHING.md). AI assistance was used to build this project. No external model was used for the recorded evaluations.
