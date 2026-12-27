# Architecture

```mermaid
flowchart TD
  UI[Next.js workspace] --> API[Local API and chat stream]
  MCP[MCP client] --> HTTP[Stateless MCP endpoint]
  API --> Agent[Genie]
  Agent --> Tools[Shared tool registry]
  HTTP --> Tools
  API --> Commerce[Commerce service]
  Tools --> Commerce
  Commerce --> DB[(SQLite or PostgreSQL)]
  Agent --> Provider[Optional AI provider]
```

## Components

`lib/store.js` owns menu queries, dietary matching, pricing, cart, previews and simulated orders. `lib/database.js` provides asynchronous SQLite and PostgreSQL adapters and schema creation. The source data is imported into shared, read-only restaurant and dish tables, with original IDs preserved. MCP evaluation users receive opaque user IDs and high-entropy bearer tokens; only token hashes are stored. Async request context scopes profiles, carts, addresses, previews and orders to the authenticated user.

`lib/tools.js` defines the eight tool schemas and dispatches to the commerce service. `app/mcp/route.js` uses the official SDK's stateless HTTP transport. `lib/genie.js` supplies the deterministic assistant. `lib/provider.js` optionally streams an OpenAI-compatible completion and executes shared tools. The chat route streams events to the browser.

## Order flow

The user adds dishes from one restaurant. Preview recalculates the current cart and stores its summary. Preview creates a random confirmation ID and stores only its SHA-256 hash. Confirming requires that ID, claims it once inside a transaction, creates the order and clears the user cart. A preview expires after five minutes and cannot be replayed. The simulator derives status from the order timestamp, so no background worker is required.

## Data and estimates

Restaurant descriptions and menu names are displayed as data. Dietary classification and allergen lists come from the source dataset. Empty allergen lists are unknown for restricted profiles. The ETA uses great-circle distance from a selected address when coordinates are available, at an assumed 18 km/h. Without coordinates it assumes 3 km. Delivery and tax are local assumptions.

## Deployment scope

SQLite is intended for local use. PostgreSQL is selected when `DATABASE_URL` is configured and requires the migration and seed commands. MCP evaluation authentication and tenant-scoped commerce records are implemented. The browser demo retains a local demo workspace. Vercel builds require persistent PostgreSQL through `DATABASE_URL`; live Neon and Vercel deployment still require verification.

## Evaluation

The evaluation script runs the supplied intents against the local assistant and commerce service. It records elapsed time, tool calls, checks and failures. When the assistant presents options, the harness chooses the first option. Results do not establish production readiness.
