# ContextPilot

**Build with context. Ship with confidence.**

ContextPilot connects Jira work items, Confluence decisions, and code signals so release owners can answer: **“Are we shipping what we agreed to build, and what could still block us?”** It finds explicit spec-to-ticket conflicts, traces dependencies across project boundaries, and explains a Release Confidence Score from 0 to 100. Every recommendation carries the evidence behind it.

Built for **Codegeist 2026 · Apps for Software Teams**. Start the interactive demo with no Atlassian account, enterprise data, or LLM API key.

## Run locally

Use **Node.js 22.12+ or Node.js 24**, npm, and a normal terminal (PowerShell is supported). Run from this repository's root:

```powershell
npm ci
```

```powershell
npm run dev
```

Open **http://127.0.0.1:5173**. The local dashboard uses the same TypeScript engine and fixtures as the Forge backend. In an installed Jira iframe, it uses Forge bridge resolvers instead.

```powershell
npm test
```

```powershell
npm run build
```

`npm test` runs domain, API adapter, action, signed-JWT HTTP integration, A2A, Forge runtime wiring, and React interaction tests. It needs no credentials or network services. `npm run build` checks TypeScript, creates the Vite Custom UI bundle and remote server bundle, then validates the manifest with **Atlassian's official `@forge/manifest` validator**. `npm run verify` runs both. `npm run test:watch` is available during development.

## What to explore

| Surface | What works |
| --- | --- |
| Overview | Weighted score, drift and cross-team risk counters, interactive context graph, evidence drawer, source gaps |
| Drift alerts | Exact conflicting clauses, latest Confluence version, ticket and decision citations, one-click evidence comments |
| Dependencies | Multi-hop blocker paths, impacted release items, cycle detection, missing transitive blocker links |
| Release checklist | Generated evidence-specific checklist, local review checkboxes, one-click Jira checklist comment |
| Rovo chat | Read analysis action and explicitly requested write action with server-generated recommendation IDs |
| Assignable remote agent | `rovo:agentConnector` with synchronous **A2A 1.0 `SendMessage`**; live collection for assigned issues |
| Remote pipeline | Context collector → drift analyzer → action planner; optional LLM narration; authenticated Forge invocation |
| Webtrigger | Public read-only deterministic demo snapshot; no live data or writes |

**Demo scenarios** are isolated fixtures, not cached live data:

- **At-risk release:** Orbit v2.4; 7 issues, 3 Confluence decisions, 3 PRs with commit identifiers; 2 conflicts on CP-142; 3 dependency paths; **74/100, Needs attention**.
- **Aligned release:** requirements reconciled, upstream work complete, linked code merged with passing checks; **100/100, Ready**.
- **Missing context:** no readable specs or code; **Insufficient context**, with visible collection gaps.

Demo action buttons return a simulated result and never call Jira. They do not silently resolve findings or inflate the score. Switching to “Aligned release” loads a separate what-if fixture. Refresh resets session-only action and checklist state. Demo URLs identify fictional source artifacts.

## Architecture

```mermaid
flowchart LR
  User[Release owner] --> UI[React + TypeScript Custom UI]
  UI -->|Forge bridge invoke| Resolver[Forge resolvers]
  Chat[Rovo chat agent] --> Actions[Rovo actions]
  Actions --> Resolver
  Resolver --> Engine[Shared deterministic analysis engine]
  Engine --> Drift[Spec-to-ticket drift]
  Engine --> Risk[Transitive dependency risks]
  Engine --> Score[Weighted confidence + cited actions]
  Resolver -->|asUser REST reads| Jira[Jira issues + links]
  Resolver -->|asUser REST reads| Confluence[Confluence latest page versions]
  Resolver -->|asUser curated traversal| TWG[Teamwork Graph linked PRs]
  Demo[Deterministic demo fixtures] --> Engine
  UI -->|Explicit action click| Write[Recompute recommendation + asUser Jira write]
  Resolver -->|invokeRemote + signed FIT| Remote[Companion Express service]
  Assign[Jira assignment or mention] -->|A2A 1.0 + signed FIT| Remote
  Remote --> JWT[Verify signature, issuer, audience, app, installation]
  JWT --> Context[Context collector]
  Context --> RemoteEngine[Same shared analysis engine]
  RemoteEngine --> Plan[Action planner]
  Plan --> Fallback[Deterministic summary]
  Plan -->|Optional configured API key| LLM[OpenAI-compatible narration]
  Plan -->|Read-only recommendations| UI
```

```text
forge-app/
  manifest.yml                  Forge modules, scopes, resources, remote
  src/core/                     Types, clauses, fixtures, scoring and actions
  src/adapters/atlassian.ts      Jira/Confluence + Teamwork Graph collector
  src/forge-transport.ts         @forge/api authentication and product routes
  src/index.ts                  Custom UI resolvers, Rovo actions, webtrigger
  static/dashboard/             React + TS + Vite + Tailwind Custom UI
remote-agent/
  src/auth.ts                   RS256 FIT verification against Atlassian JWKS
  src/pipeline.ts               Shared-engine pipeline + optional LLM adapter
  src/a2a.ts                    Synchronous A2A 1.0 messages and cited replies
  src/remote-transport.ts        Verified FIT API base + opaque user token
  src/app.ts                    Express factory, validation and HTTP boundaries
tests/                          Automated unit and integration suites
scripts/check-manifest.ts        Official Forge manifest validation
```

## How the analysis works

### Explicit, reproducible drift

Write requirement clauses in a Jira description and its linked Confluence PRD/ADR:

```text
Data residency: EU only.
Retention: 30 days.
Authentication: OAuth 2.0.
API version: v2.
Latency budget: 200ms.
[CP:retry-budget]=3
```

The collector extracts readable Jira ADF and Confluence storage HTML. The engine selects the highest retrieved version per Confluence page ID, matches requirement keys, and compares normalized values. A mismatch produces both source excerpts and URLs. Residency, retention, and authentication conflicts are marked critical. Missing clauses are not asserted to contradict a decision.

This baseline detects explicit clauses, **not unrestricted natural-language semantic entailment**. Equivalent paraphrases can require human reconciliation. An LLM can narrate the analysis but cannot change findings, scores, target keys, or action bodies. Do not treat an absence of detected conflicts as proof of full specification compliance.

### Dependency analysis

Jira “blocks” edges form a directed context graph. The engine walks unresolved downstream edges from each incomplete issue, reports impacted release items and paths, identifies cross-team/project boundaries, and detects reachable cycles. Completed issues stop unresolved-path propagation. Transitive links are recommended only when a direct blocker link is missing.

Live team labels currently use **Jira project names as a team proxy**. The fixture includes more granular named teams. This is explicit rather than pretending to resolve organization-specific custom team fields.

### Score contract

Each component is rounded and clamped to 0–100. The final score is the rounded weighted sum.

| Component | Weight | Component calculation |
| --- | ---: | --- |
| Spec alignment | 35% | `100 × (1 − unique drifting release tickets / release tickets)`; zero without readable requirement-bearing specs |
| Dependency health | 30% | `100 × (1 − uniquely impacted release tickets / release tickets)` |
| Delivery signals | 20% | `50 × completed ticket fraction + 50 × merged-and-passing PR fraction`; absent PR evidence contributes zero to the PR half |
| Evidence coverage | 15% | `100 × fraction of release tickets linked to readable requirement clauses / (1 + 0.25 × warning count)` |

An empty release scope scores zero. No readable specification coverage yields **Insufficient context** regardless of the arithmetic score. Otherwise: **Ready ≥85**, **Needs attention 65–84**, **At risk <65**. This is a transparent readiness heuristic, **not a calibrated probability or an automated release gate**. The checklist always requires release-owner sign-off.

## Connect real Jira and Confluence data

1. Install ContextPilot in Jira and connect Confluence on the **same site**. The manifest declares Jira required and Confluence optional. Demo mode works without Confluence; live spec comparison needs it.
2. Add the relevant Confluence pages as **remote links on Jira issues** (URLs containing `/wiki/.../pages/12345` or Confluence `pageId=12345`). The collector requests each page's current version via `/wiki/api/v2/pages/{id}?body-format=storage`.
3. Author comparable requirement clauses as above. Link dependency issues with the Jira **Blocks** link type.
4. Open **Project → ContextPilot** or **Issue → ContextPilot**; select **Live Jira data**. Issue panels start with the issue's context. The project input's **Load** button switches to a project-wide assessment.
5. Project scope includes issues in unreleased fix versions **or** unresolved issues. The collector uses enhanced Jira search `/rest/api/3/search/jql`, follows upstream/downstream issue links across projects, and keeps dependency-only nodes outside the release denominator.
6. For connected code, configure your organization's GitHub/Bitbucket connector and grant Teamwork Graph scopes. The Forge collector calls `api.asUser().requestTeamworkGraph` with the curated `jiraWorkItemLinkedExternalPullRequests` traversal and site-specific Jira issue ARIs. Project mode enriches up to 10 release tickets; issue mode enriches its focused issue.

New Teamwork Graph apps use curated queries rather than raw Cypher. Missing admin-granted graph scopes can yield empty results; review the site configuration when expected PRs are missing. [Atlassian curated query documentation](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/)

The live adapter retrieves PR identity/title/URL and the graph's merge status. It keeps check status **unknown** rather than inventing CI results; commit hashes and CI states are demonstrated by fixtures and accepted by the normalized pipeline schema. An organization-specific connector adapter can supply richer verified code signals later.

Collection is bounded: Jira search at 500 tickets/5 pages, dependency expansion at 100 nodes, 10 Confluence links per issue, 25 PRs per graph traversal, and a cooperative 14-second collection budget. Truncation and unreadable sources reduce confidence through visible warnings. REST failures never silently switch live mode to demo mode. A slow upstream call can still reach Forge's invocation timeout; use a focused issue for a large project.

**Writes:** comment/checklist actions post Atlassian Document Format to `/rest/api/3/issue/{key}/comment`; blocker actions post `/rest/api/3/issueLink`. Recommendations are recomputed on the server and matched by ID; clients cannot provide arbitrary comment bodies. User-facing operations use `api.asUser()`, letting Jira enforce permissions. `api.asApp().requestJira` is also implemented for app health diagnostics, not for bypassing user write access. No persistent action deduplication is claimed; refresh and retries should be reviewed before repeating a write.

## Deploy the Forge app

The manifest is schema-valid, including `rovo:agent`, `rovo:agentConnector`, **`action`**, issue panel, project page, webtrigger, endpoint, remote, and Jira/Confluence/graph permissions. Atlassian documents Rovo action modules as `modules.action`; the conceptual name “rovo:action” is not the manifest key. [Rovo action reference](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/)

You need an Atlassian developer account, an admin-access Jira/Confluence Cloud test site, and Rovo enabled to demonstrate the chat/assignable surfaces. **Forge CLI 16 additionally requires Node.js 22.23.4+, 24.22.1+, or a supported newer major**; the app's local test/build toolchain works on Node.js 22.12+ and was verified on 24.20.0. Use a CLI-supported Node version for deployment. Commands below are PowerShell-compatible and run without elevation. Replace the site hostname with your own.

Install the Forge CLI:

```powershell
npm install -g @forge/cli@latest
```

```powershell
forge login
```

Register this source tree **once** from the Forge app directory. Choose your developer space when prompted. This replaces the placeholder app ARI in `manifest.yml`.

```powershell
Set-Location forge-app
```

```powershell
forge register ContextPilot
```

Do not repeatedly register the same app: each registration creates a new identity. [Forge registration reference](https://developer.atlassian.com/platform/forge/cli-reference/register/)

Before deploying, host the remote service using the instructions below. Replace **`remotes[0].baseUrl`** in `forge-app/manifest.yml` with that service's public HTTPS origin. Copy the newly registered **full app ARI** into the remote's `FORGE_APP_ID`. The checked-in zero UUID and `example.com` origin are development placeholders, not registered or hosted services. You may inspect and use the local demo before either is configured.

Build from the repository root, then return to `forge-app`:

```powershell
Set-Location ..
```

```powershell
npm run verify
```

```powershell
Set-Location forge-app
```

```powershell
forge lint
```

```powershell
forge deploy --environment development
```

```powershell
forge install --environment development --site your-site.atlassian.net --product Jira
```

Connect optional Confluence from the installed app's **Connected apps** administration settings on the same site (or follow the CLI's compatible-app installation prompts). Grant the Confluence and graph scopes. Do not install a second independent app identity for Confluence. [Multi-app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/)

After a scope change, deploy and upgrade the Jira installation:

```powershell
forge install --upgrade --environment development --site your-site.atlassian.net --product Jira
```

For local Forge development:

```powershell
forge tunnel
```

The assignable connector uses **A2A 1.0**, not a bespoke webhook. Assignment requests collect live context using the opaque `x-forge-oauth-user` header and the API base in the verified FIT. Plain remote chat asks for an assignment or an explicit demo request. The remote returns synchronous cited messages and does not maintain background tasks or execute Jira writes. The bundled Rovo chat agent can apply user-requested recommendations through Forge actions. [Atlassian remote agent contract](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent-connector/)

For non-production remote-agent testing, add the invoking user as an app contributor if Atlassian requires it. Check the connector deployment prompt: Atlassian changes app system-user mention behavior when an agent connector is added. The connector's user is the assignable/mentionable identity.

### Deploy and share with judges

From `forge-app`:

```powershell
forge deploy --environment production
```

```powershell
forge install --environment production --site your-site.atlassian.net --product Jira
```

Open [Atlassian Developer Console](https://developer.atlassian.com/console/myapps/), choose **ContextPilot → Distribution → Distribution controls → Edit → Sharing**, complete the app details, and save. Select Jira and optional Confluence as appropriate, then copy the generated **installation link** into your Devpost submission. There is no `forge share` command. Have a separate site admin verify that link and the production remote service before submitting. [Official distribution instructions](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

To get the optional public demo snapshot URL, run this from `forge-app` and choose `contextpilot-demo-snapshot` when prompted:

```powershell
forge webtrigger --environment development
```

This webtrigger intentionally ignores request input and only returns public fictional fixtures. Its URL is not a live-data API.

## Run and host the remote companion

From the repository root, create the remote environment file:

```powershell
Copy-Item remote-agent/.env.example remote-agent/.env
```

Set `FORGE_APP_ID` to the full registered app ARI, including `ari:cloud:ecosystem::app/`. For local development, the placeholder ARI can start the service, but it will not authenticate a real registered Forge installation.

```powershell
npm run dev:remote
```

```powershell
Invoke-RestMethod http://127.0.0.1:8787/health
```

`POST /analyze` and `POST /a2a/json-rpc` **always** require a signed FIT. Public health and the agent card reveal no project data. There is no development authentication bypass. The integration tests generate an ephemeral RSA keypair and use an injected local JWKS verifier to exercise the real authentication path without requesting Atlassian tokens.

To exercise the full zero-key pipeline directly without bypassing HTTP authentication:

```powershell
npx tsx scripts/demo-pipeline.ts
```

Production hosting needs a reachable HTTPS service. Build with `npm run build`; run `npm run start -w @contextpilot/remote` with deployment environment variables. Keep the repository workspaces and installed dependencies available; `remote-agent/dist/index.js` bundles the shared engine and externalizes npm dependencies. A container definition is included for hosts supporting Docker:

```powershell
docker build -f remote-agent/Dockerfile -t contextpilot-remote .
```

Set these on your host (secrets belong in its secret manager):

| Variable | Value |
| --- | --- |
| `FORGE_APP_ID` | Full app ARI from the registered manifest |
| `HOST` | `0.0.0.0` for a hosted container; local default `127.0.0.1` |
| `PORT` | Host-assigned port; default `8787` |
| `PUBLIC_BASE_URL` | Remote's public HTTPS origin, also configured in Forge `remotes` |
| `OPENAI_API_KEY` | Optional; leave unset for deterministic mode |
| `OPENAI_BASE_URL` | Optional OpenAI-compatible `/v1` base; default `https://api.openai.com/v1` |
| `OPENAI_MODEL` | Optional model name; default `gpt-4.1-mini` |

FIT verification checks RS256 signatures against Atlassian's fixed JWKS URL, issuer, audience, expiry, required timestamp claims, trusted configured app ID, and installation presence. It never derives trust from a request's app ID. Live remote API calls accept only `https://api.atlassian.com/ex/{jira|confluence}/{cloudId}` from the verified FIT; user-supplied URLs cannot redirect credentials. Tokens are not logged or returned. Request JSON is limited to 1 MB. [Forge Remote verification contract](https://developer.atlassian.com/platform/forge/remote/essentials/)

With an LLM key configured, only a compact computed assessment is sent to the selected provider for narration. An 8-second timeout, HTTP error, network error, or empty completion falls back to the deterministic summary. The authoritative analysis remains identical. No graph or task state is persisted by the service, and no tenant data is reused between requests. Hosting logs, provider retention, TLS, rate limits, and production operational policies remain deployment responsibilities.

## Judging alignment and submission

| Codegeist criterion | Demonstrable evidence |
| --- | --- |
| Technological implementation · 20% | Shared analysis engine, real product API calls, Forge resolvers and Remote, signed JWT/A2A tests, deterministic scenarios |
| Design · 20% | Complete navigable Custom UI, citations, source gaps, loading/error/empty states, graph inspection, one-click actions |
| Potential impact · 20% | Release owners catch stale acceptance criteria and upstream work before shipping contradictory behavior |
| Innovation/idea · 20% | Connect decision drift to dependency blast radius and explain each confidence component |
| Presentation · 20% | [Three-minute demo script](DEMO_SCRIPT.md), repeatable fixtures, documented setup |

Target bonuses: **Best Agents — Rovo/Assignable agents** and **Teamwork Graph integration**. Demonstrate a real graph response on an enabled installation when claiming the graph bonus; fixtures alone are not proof of a live integration. No Atlassian MCP or Marketplace publication claim is made. The official submission requires an installation link and a public demo video under five minutes. [Codegeist 2026 requirements and rubric](https://codegeist2026.devpost.com/)

Local automated checks do not prove a real-site installation or competition eligibility. This source delivery has no registered app, deployed remote URL, judge installation link, or recorded video until you complete the account-dependent steps above.

## License

[MIT](LICENSE). Atlassian, Jira, Confluence, Rovo, and Forge are trademarks of their respective owners. ContextPilot is an independent competition project.
