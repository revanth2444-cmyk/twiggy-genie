# Twiggy Genie Architecture

## Overview

Twiggy Genie provides a browser-based conversational workspace and an authenticated MCP interface over a shared commerce service.

```mermaid
flowchart TD
    Browser[Next.js browser UI] --> API[Next.js API routes]
    MCPClient[External MCP client] --> MCP[Stateless Streamable HTTP MCP]
    API --> Genie[Genie conversation engine]
    Genie --> Registry[Shared tool registry]
    MCP --> Registry
    API --> Commerce[Commerce service]
    Registry --> Commerce
    Commerce --> DB[(SQLite or PostgreSQL)]
    Genie --> Provider[Optional AI provider]
    DB --> Catalogue[Restaurant and dish catalogue]
```

## Components

| Component | Responsibility |
|---|---|
| Next.js UI | Browser workspace and guided demonstration |
| API routes | Browser actions, chat streaming, health and evaluator token issuance |
| `lib/genie.js` | Rule-based conversational assistant and multi-turn handling |
| `lib/tools.js` | Eight MCP tool schemas and shared dispatch |
| `app/mcp/route.js` | Stateless MCP HTTP transport |
| `lib/store.js` | Restaurant search, menus, dietary matching, pricing, carts and orders |
| `lib/database.js` | SQLite and PostgreSQL database adapters |
| `lib/provider.js` | Optional OpenAI-compatible provider integration |

The browser Genie and MCP endpoint call the shared commerce capabilities rather than maintaining separate ordering implementations.

## Conceptual data model

The following diagram represents the logical relationships and ownership boundaries. It is a conceptual model, not a verbatim SQL migration listing.

```mermaid
erDiagram
    EVALUATION_USER ||--|| PROFILE : owns
    EVALUATION_USER ||--o{ ADDRESS : saves
    EVALUATION_USER ||--o{ CART_ITEM : owns
    EVALUATION_USER ||--o{ ORDER : places
    EVALUATION_USER ||--o{ ORDER_PREVIEW : creates
    EVALUATION_USER ||--o{ AUTH_TOKEN : receives
    RESTAURANT ||--o{ DISH : offers
    RESTAURANT ||--o{ CART_ITEM : contains
    DISH ||--o{ CART_ITEM : selected_as
    ORDER ||--|{ ORDER_ITEM : contains
    DISH ||--o{ ORDER_ITEM : ordered_as

    EVALUATION_USER {
        string id
    }
    PROFILE {
        string user_id
        string diet
        string city
        number budget
        json allergens
    }
    AUTH_TOKEN {
        string user_id
        string token_hash
        datetime expires_at
    }
    ADDRESS {
        string user_id
        string address_id
        number latitude
        number longitude
    }
    RESTAURANT {
        string id
        json data
    }
    DISH {
        string id
        string restaurant_id
        json data
    }
    CART_ITEM {
        string user_id
        string dish_id
        number quantity
    }
    ORDER_PREVIEW {
        string user_id
        string confirmation_hash
        datetime expires_at
    }
    ORDER {
        string id
        string user_id
        string status
        number total
    }
    ORDER_ITEM {
        string order_id
        string dish_id
        number quantity
        number price
    }
```

## Authentication and isolation

Evaluation users are created through `POST /api/eval/token`.

The server issues a high-entropy bearer token and stores its hash rather than the raw token. Authentication resolves the owning evaluator identity and establishes request-scoped user context.

Profiles, addresses, carts, previews and orders are scoped to the authenticated evaluator. Restaurant and dish catalogue records are shared, read-only reference data.

The browser demonstration workspace is separate from the evaluator account flow.

## Order lifecycle

1. The user searches restaurants and menus.
2. The user adds compatible dishes to a cart.
3. The commerce service calculates subtotal, delivery fee, tax and total.
4. `preview_order` records a snapshot and returns a random confirmation identifier.
5. Only the identifier hash is stored.
6. `place_order` validates ownership, expiry, cart snapshot and confirmation state.
7. The confirmation is claimed once and the simulated order is created.
8. The cart is cleared for that evaluator.
9. Tracking derives simulated progress from the order record and timestamps.

A preview expires after five minutes. Reuse is rejected. A changed cart requires a new preview.

## Persistence and deployment

SQLite supports local development and testing.

PostgreSQL is used when `DATABASE_URL` is configured. The Vercel build requires PostgreSQL, applies the schema and imports the supplied restaurant and dish catalogue.

The production deployment is hosted on Vercel and connected to Neon PostgreSQL. Its health, database connectivity, evaluator authentication and MCP tool discovery were verified through the production smoke test.

## Trade-offs and limitations

| Decision | Benefit | Trade-off |
|---|---|---|
| Shared commerce service | Browser and MCP behavior stay consistent | Changes to shared business logic affect both interfaces |
| Stateless MCP HTTP transport | No persistent MCP session storage required | Clients must send authentication on each applicable request |
| Hashed bearer tokens | Raw evaluator tokens are not stored | Lost tokens cannot be recovered; a new token must be issued |
| Single-use expiring previews | Reduces replay and stale-cart confirmation risk | Users must preview again after changes or expiry |
| SQLite for local development | Simple setup and portable local testing | Hosted multi-instance deployment requires PostgreSQL |
| PostgreSQL for hosted deployment | Persistent database shared by serverless instances | Requires connection configuration and database operations |
| Rule-based assistant fallback | Works without paid model credentials | Natural-language coverage is limited |
| Optional external AI provider | Can improve conversational flexibility | Adds external dependency, latency and API cost |
| Simulated ordering | Demonstrates the commerce workflow without real payments | Does not fulfill real restaurant orders |
| Estimated delivery time | Demonstrates location-aware estimation | Not a live delivery-partner estimate |

## Evaluation

The project includes unit/integration tests, configured conversational evaluation fixtures, browser tests and MCP HTTP tests.

Local evaluation results are evidence for the tested fixtures, not a guarantee of performance against hidden evaluator scenarios.

Production smoke verification established database health, evaluator authentication and detection of all eight required MCP tool names. It does not replace complete hidden-test or external-client verification.