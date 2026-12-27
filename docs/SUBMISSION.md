# Entry overview

Twiggy Genie is a local food-ordering prototype that connects a conversational workspace and an MCP endpoint to the same commerce tools. The interface shows real tool activity, dish preferences, calculated totals and simulated order progress.

## Three-line description

Twiggy Genie lets people explore food and build a meal through an authenticated MCP commerce layer.
It uses dietary preferences, budget and delivery estimates to guide recommendations and order previews.
Each evaluation user receives an isolated cart and order history, with secure order previews and simulated tracking.

## Demonstration

1. Start the app with `npm run dev` and open the Guided demo link.
2. Select a spicy preference and find matching meals for the saved profile.
3. Add a dish, review the calculated total and explicitly confirm the simulated order.
4. Refresh its status and show the tool trace.
5. Return to the workspace, open Genie and demonstrate a quantity change or an unavailable request.

## Evidence

The dataset contains 120 restaurants, 3,000 dishes and 40 intents. The latest food-focused evaluation reports 34 passes, 5 unavailable requests and 1 skipped case. See `docs/evaluation-food.json` for the criteria and evidence. Five browser tests passed. Typecheck, lint and the production build passed.

## Scope

The current working copy adds evaluation-token issuance, bearer-authenticated MCP access, per-user commerce data and secure single-use order confirmation IDs. Full automated verification is pending because dependency installation was blocked by a registry DNS failure. Remote Neon and public Vercel deployment are not yet verified. Do not describe the entry as fully compliant or publicly deployed until those checks pass.
