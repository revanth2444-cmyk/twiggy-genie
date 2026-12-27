# Local API and MCP

Start the app with `npm run dev`. The browser UI uses a local demo workspace. MCP evaluation users must obtain bearer tokens and receive isolated commerce state.

## MCP

Connect an MCP client to `http://127.0.0.1:3000/mcp` using Streamable HTTP. The MCP Inspector can be started separately with `npx @modelcontextprotocol/inspector`; select Streamable HTTP and enter the local URL.

The server requires `Authorization: Bearer <token>` on every MCP POST. Obtain a fresh isolated evaluation workspace with `POST /api/eval/token` and JSON `{ "diet":"veg", "allergens":[], "city":"Hyderabad", "budget":500 }` (also accepts the same object nested under `profile`). The response contains a bearer `token`; tokens expire after 24 hours. The `place_order` tool requires the opaque `confirmationId` returned by `preview_order`; only its hash is stored, it expires after five minutes and it can be used once. The server advertises schemas through `tools/list`. The tools are:

| Name | Arguments |
| --- | --- |
| `search_restaurants` | Optional city, cuisine, diet, budget, rating, spice, maxSpice, maxEta, query, dishQuery, allergens |
| `get_menu` | restaurantId, optional compatibleOnly |
| `add_to_cart` | dishId, quantity |
| `view_cart` | Empty object |
| `preview_order` | Empty object |
| `place_order` | confirmationId returned by preview_order, optional confirmed and extra |
| `track_order` | orderId |
| `cancel_order` | orderId |

The local HTTP integration test starts an isolated SQLite workspace and calls all eight tools. Run `npm run build` followed by `npm run test:mcp`. Results are written to `docs/mcp-http-results.json`.

## Web routes

* `GET /api` returns the local profile, cart, history, addresses and preference summary.
* `POST /api` accepts an action such as search, menu, quantity, profile, address_save or tool.
* `POST /api/chat` streams chat events as server-sent events.
* `GET /api/health` checks the database and restaurant table.
* `GET /demo` opens the guided ordering walkthrough.

Evaluation users have isolated profiles, carts, addresses, previews and order histories. Restaurant and dish catalogue data is shared and read-only.
