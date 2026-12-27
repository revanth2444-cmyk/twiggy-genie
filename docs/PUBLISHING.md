# Publishing the source

Create a repository under your own GitHub account. The current working copy includes evaluation-token issuance, bearer-authenticated MCP requests and per-user commerce data. Public deployment remains unverified.

From PowerShell, review and commit the project files:

```powershell
Set-Location 'C:\\Users\\VARAKALA PRABHAKAR\\Documents\\Codex\\2026-12-26\\new-chat'
git status --short
git add -A -- app lib types data scripts tests browser-tests docs README.md ARCHITECTURE.md package.json package-lock.json tsconfig.json next-env.d.ts next.config.mjs eslint.config.mjs postcss.config.mjs playwright.config.js .gitignore .env.example AGENTS.md
git commit -m "Improve Twiggy Genie ordering and submission package"
```

For a new repository without an existing remote:

```powershell
$repo = Read-Host 'Paste your GitHub repository HTTPS URL'
git remote add origin $repo
git push -u origin HEAD
```

If `origin` already exists, use the existing remote only if it points to the intended repository. Do not rewrite commit dates or history.

## Deployment status

The build uses Next.js on Node.js and supports PostgreSQL through `DATABASE_URL`. The local migration and seed commands are documented in the README. A live Neon connection and a Vercel deployment have not been verified.

Before publishing, run the full test, typecheck, lint and production build commands. Configure persistent PostgreSQL, run migrations and import the catalogue, then verify the live evaluation-token endpoint and authenticated MCP flow. Do not publish a deployment as ready until cross-user isolation and the evaluator workflow have passed against the hosted database.
