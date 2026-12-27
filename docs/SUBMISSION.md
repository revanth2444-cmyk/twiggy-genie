# Twiggy Genie Submission

## Entry overview

Twiggy Genie is a conversational food-discovery and simulated ordering application. It connects a browser Genie and an authenticated MCP endpoint to a shared commerce service.

## Three-line description

Twiggy Genie lets people explore food and build a meal through an authenticated MCP commerce layer.
It uses dietary preferences, budget and delivery estimates to guide recommendations and order previews.
Each evaluation user receives an isolated cart and order history, with secure order previews and simulated tracking.

## Links

- GitHub: https://github.com/revanth2444-cmyk/twiggy-genie
- Production: https://twiggy-genie-henna-beta.vercel.app/

## Demonstration

1. Open the browser workspace and guided demo.
2. Explore restaurants and menus.
3. Apply dietary preferences and budget constraints.
4. Add a dish and review the calculated cart.
5. Preview the order and explicitly confirm the simulated purchase.
6. Show order progress and the MCP tool workflow.

For external MCP evaluation, create an evaluator using `POST /api/eval/token` and send its bearer token to the `/mcp` endpoint.

## Evidence

- Dataset: 120 restaurants and 3,000 dishes.
- Automated tests: 19 passed.
- Configured full evaluation: 40/40 cases passed.
- Food-focused evaluation: 34 passed, 5 unavailable, 1 skipped.
- Five Playwright tests passed.
- Typecheck, lint and production build passed.
- All eight MCP tools passed local HTTP integration testing.
- Production smoke test passed: application health, PostgreSQL health, evaluator authentication, 120 restaurants and eight MCP tool names.

The evaluation results represent the configured test fixtures, not a guarantee of hidden evaluator performance.

## Scope and limitations

This is a simulated food-ordering prototype. It does not process real payments or fulfill restaurant deliveries. Delivery times are estimates. The browser demo uses a local demo workspace rather than a full customer account-management interface. Optional external AI-provider calls and external MCP Inspector compatibility have not been verified.

See `README.md`, `ARCHITECTURE.md`, `docs/API.md` and `AI_USAGE.md` for technical details.