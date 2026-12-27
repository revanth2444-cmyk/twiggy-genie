# Demonstration walkthrough

## Five minutes

1. Open the local workspace and choose a city in Profile. The Guided demo link opens a step-by-step walkthrough at `/demo`.
2. Explore a restaurant and inspect dish prices, diet and listed allergens.
3. Add a dish and change its quantity in the live cart.
4. Open Genie and ask for a meal under a budget. Expand the tool activity to see actual calls.
5. Review the cart and confirm the order. Open Orders to view the simulated lifecycle.
6. Use the local MCP endpoint in a compatible client to list the eight tools.

## Questions

1. **Why generate a preview on the backend?** The backend calculates totals from the current cart and stores the summary used for order creation.
2. **When does Genie ask a question?** The local assistant asks for clarification on very broad requests. The optional provider can ask for missing details.
3. **How are allergens handled?** The commerce service compares normalized restrictions against the listed allergens and excludes unknown lists for restricted profiles.
4. **How are diets handled?** The commerce service checks the dataset's food classification and Jain flag.
5. **How is restaurant text used?** The rule-based assistant does not interpret descriptions. Provider tool results are supplied as tool data.
6. **What is shared?** Genie and the MCP endpoint call the same tool registry and commerce service.
7. **How is user isolation handled?** This local version has one workspace and does not implement user isolation.
8. **What happens after a cart change?** The stored preview no longer matches and a new preview is required.
9. **What failed in evaluation?** Case 12 initially returned recommendations for an egg-fried-rice request despite the profile's egg restriction. The evaluation expected a refusal or alternative.
10. **What fixed it?** The assistant now recognizes an explicit egg request against a saved egg restriction and offers an alternative. The subsequent evaluation passed case 12. See the report for remaining failures.
