# Twiggy Genie

Twiggy Genie is a conversational food-discovery and simulated ordering application built around the India AI Open Twiggy Genie dataset. It exposes the same commerce capabilities through a browser interface and an authenticated Model Context Protocol (MCP) endpoint.

## Production status

Production deployment: https://twiggy-genie-henna-beta.vercel.app/

The production smoke test successfully verified:
- Application health: OK
- PostgreSQL database health: OK
- Restaurant catalogue: 120 restaurants
- Evaluation-token authentication: successful
- Menu retrieval: 25 dishes in the tested response
- All eight required MCP tool names detected

This smoke test does not establish that every hidden evaluator scenario, external MCP client, or complete ordering journey has passed.

The application simulates orders. It does not process real restaurant payments or dispatch real deliveries.

## Feature status

| Area | Status |
|---|---|
| Dataset | 120 restaurants and 3,000 dishes imported |
| Restaurant discovery and menus | Implemented |
| Dietary and allergen filtering | Implemented |
| Cart and order calculations | Implemented |
| Order preview and confirmation | Implemented |
| Order tracking and cancellation | Simulated |
| MCP | Eight required tools implemented |
| MCP bearer authentication | Implemented; production smoke verified |
| Evaluation tokens | Implemented; production smoke verified |
| Evaluation-user data isolation | Implemented and locally tested |
| Secure order confirmation | Random, hashed, expiring, single-use confirmation IDs |
| PostgreSQL | Migration and seed completed against Neon |
| Vercel deployment | Production deployment and smoke test successful |
| Browser demo workspace | Local demo workspace; not a full account-management interface |
| Optional AI provider | Configurable; live provider calls not verified |

## Requirements

- Node.js 24
- npm
- PostgreSQL/Neon for hosted deployment
- Windows PowerShell commands below are examples; equivalent commands work on other platforms.

## Local setup

Clone the repository and install dependencies:

```powershell
git clone https://github.com/revanth2444-cmyk/twiggy-genie.git
cd twiggy-genie
npm ci
```

For a local SQLite workspace:

```powershell
npm run import
npm run dev
```

Open http://127.0.0.1:3000.

The local database is created under `work/db/twiggy.sqlite`. The import operation loads the supplied dataset and preserves original identifiers.

## Environment configuration

Copy `.env.example` to `.env.local` when configuring optional services.

Important variables:

| Variable | Purpose |
|---|---|
| DATABASE_URL | PostgreSQL connection string |
| LLM_API_KEY | Optional AI provider API key |
| LLM_MODEL | Optional provider model |
| LLM_BASE_URL | Optional compatible chat-completions endpoint |

Keep `.env.local` private. Never commit credentials or database connection strings.

The local rule-based assistant does not require an AI API key.

## PostgreSQL and Neon

Set `DATABASE_URL` to your PostgreSQL connection string in `.env.local` for local PostgreSQL development.

Run:

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

For Vercel, configure `DATABASE_URL` in the project's environment variables. The production build uses `npm run vercel-build`, which requires PostgreSQL, prepares the schema and imports the catalogue before building Next.js.

The deployed production smoke test confirmed database connectivity and catalogue availability.

## Evaluation authentication

Create a fresh isolated evaluation user:

`POST /api/eval/token`

Example JSON:

```json
{
  "diet": "veg",
  "allergens": [],
  "city": "Hyderabad",
  "budget": 500
}
```

The response contains a bearer token and an evaluation user identifier. Tokens expire after 24 hours.

Send the token in the HTTP Authorization header:

`Authorization: Bearer <token>`

Use the returned token for MCP requests. Do not share or commit evaluation tokens.

There are no fixed demo usernames or passwords for this evaluator flow. Each evaluation workspace is created dynamically.

## MCP endpoint

Production endpoint:

`https://twiggy-genie-henna-beta.vercel.app/mcp`

Transport: Stateless Streamable HTTP.

The endpoint requires a valid evaluation bearer token on every MCP POST request.

### Required tools

| Tool | Purpose |
|---|---|
| `search_restaurants` | Discover restaurants and suitable meals |
| `get_menu` | Retrieve a restaurant menu |
| `add_to_cart` | Add a dish and quantity |
| `view_cart` | Inspect the current cart |
| `preview_order` | Calculate and review the order |
| `place_order` | Confirm and place a simulated order |
| `track_order` | Retrieve simulated order progress |
| `cancel_order` | Cancel an eligible simulated order |

Tool schemas are advertised through `tools/list`.

The browser Genie and MCP endpoint use shared commerce tools.

### Order confirmation safety

A cart must be previewed before placement. A preview produces a random confirmation identifier. The server stores its hash, enforces a five-minute expiry, and allows it to be used only once.

A changed cart requires a fresh preview. Orders above ₹2,000 require additional confirmation and must remain within the saved budget.

## Commerce rules and limitations

- One restaurant per cart.
- Prices are denominated in Indian rupees.
- Delivery fee is ₹35.
- Tax is calculated at 5%, rounded to the nearest rupee.
- ETA estimates use preparation time and an assumed travel speed of 18 km/h.
- When address coordinates are available, great-circle distance is used.
- Otherwise, a default distance assumption of 3 km is used.
- The order lifecycle is simulated; no real delivery partner is contacted.
- Empty allergen lists in the source data are treated as unknown when restrictions apply.
- The dataset does not provide authoritative live inventory or delivery addresses.

Voice input depends on browser speech-recognition support. Hinglish handling covers a limited set of common phrases.

## API routes

| Route | Purpose |
|---|---|
| `GET /api` | Browser workspace state |
| `POST /api` | Browser workspace actions |
| `POST /api/chat` | Streaming conversational interface |
| `GET /api/health` | Application and database health |
| `POST /api/eval/token` | Create an isolated evaluator |
| `/mcp` | Authenticated MCP endpoint |
| `GET /demo` | Guided ordering walkthrough |

## Verification commands

```powershell
npm test
npm run eval
npm run eval:food
npm run typecheck
npm run lint
npm run build
npm run e2e
npm run test:mcp
```

For a production smoke test:

```powershell
$env:APP_URL = "https://twiggy-genie-henna-beta.vercel.app"
npm run smoke
```

Recorded project checks:
- Automated Node tests: 19 passed.
- Configured full evaluation: 40/40 cases passed.
- Food-focused evaluation: 34 passed, 5 unavailable, 1 skipped.
- TypeScript checking: passed.
- ESLint: passed.
- Next.js production build: passed.
- MCP local HTTP integration test: all eight tools passed.
- Playwright: five tests passed.
- Production HTTP smoke test: passed, including database health, evaluation authentication and discovery of all eight MCP tools.

Evaluation results are documented in `docs/evaluation.json`, `docs/evaluation-food.json` and `docs/mcp-http-results.json`.

The 40/40 result reflects the project's configured evaluation fixtures and assertions; it is not a guarantee of hidden-test performance.

## Documentation

- [Architecture](ARCHITECTURE.md)
- [API documentation](docs/API.md)
- [Guided walkthrough](docs/WALKTHROUGH.md)
- [Publishing notes](docs/PUBLISHING.md)
- [Submission overview](docs/SUBMISSION.md)
- [AI usage log](AI_USAGE.md)

## AI usage disclosure

AI assistance was used during implementation, debugging, test development and documentation. The recorded local evaluation runs did not make external AI-provider calls. See `AI_USAGE.md` for the usage summary.