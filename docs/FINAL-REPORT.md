# Verification report

## Baseline checks executed before authentication changes

| Check | Result |
| --- | --- |
| Node tests | 13 passed, 0 failed |
| Playwright browser tests | 5 passed, 0 failed |
| MCP HTTP workflow | All 8 tools called successfully |
| TypeScript | Passed |
| ESLint | Passed |
| Next.js production build | Passed |
| PostgreSQL-compatible test | Passed using local PGlite |
| Food-focused evaluation | 34 passed, 5 unavailable, 1 skipped |

The skipped evaluation is the security-focused case. Unavailable requests are recorded separately with dataset evidence and do not count as passes. The evaluation report is in `docs/evaluation-food.json`. MCP HTTP timings and tool names are in `docs/mcp-http-results.json`.

## Remaining limitations

This report records the pre-authentication baseline and is not evidence of the current implementation. Evaluation-token issuance, MCP bearer authentication, tenant-scoped commerce tables and single-use confirmation IDs have since been added in the working copy. The complete test suite could not be rerun because npm dependency installation was blocked by a registry DNS error. A live Neon connection, external LLM provider and public Vercel deployment remain unverified. The project must not be described as fully compliant until those checks pass.

No hidden judge tests were available. The application should not be publicly deployed in its current form.
