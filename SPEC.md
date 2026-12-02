# Competition: Codegeist 2026 ($120,000 Prize Pool, Deadline: Dec 22, 2026)
URL: https://codegeist2026.devpost.com/
Theme: "Build with context. Ship with confidence." — Atlassian Forge + Rovo / Teamwork Graph + Forge Remote Agents (Assignable Agents bonus category).

## Product Blueprint: ContextPilot — Teamwork-Graph Drift & Release Confidence Agent for Jira + Confluence
Build a complete, production-structured Atlassian Forge application (Node.js / TypeScript) with a companion external Remote Agent server ready for judges to inspect, test locally, and deploy via `forge deploy`:

1. **Atlassian Forge App (`forge-app/`)**:
   - Valid `manifest.yml` conforming to modern Atlassian Forge schema (`rovo:agent`, `rovo:action`, `jira:issuePanel`, `jira:projectPage`, `webtrigger`, `remotes`, `permissions` for Jira/Confluence/Teamwork Graph).
   - **Rovo Assignable Agent (`ContextPilot`)**: Analyzes Jira issues, linked Confluence PRDs/ADRs, and PR/commit metadata to detect:
     - *Spec-to-Ticket Drift* (ticket requirements contradicting latest Confluence decision)
     - *Hidden Cross-Team Dependency Risks* (blocked upstream/downstream epics)
     - *Release Readiness Score (0-100)* with concrete evidence citations & one-click recommended actions (comment, link blocker, generate release checklist).
   - **Jira Issue Panel & Project Dashboard UI** (React + TypeScript Custom UI with crisp, modern visualization of context graph, drift alerts, and confidence breakdown).
   - **Deterministic Demo / Mock Teamwork Graph Mode** + real Jira/Confluence REST API resolvers (`api.asApp().requestJira(...)`) so judges can run full interactive demos immediately even without live enterprise data.

2. **Forge Remote Agent Service (`remote-agent/`)**:
   - Clean TypeScript/Node (Express/Fastify) external agent endpoint implementing Forge Remote JWT verification hook + multi-step reasoning pipeline (Context Collector -> Drift Analyzer -> Action Planner) with OpenAI-compatible LLM integration + zero-key deterministic fallback mode.

3. **Verification & Submission Kit**:
   - Comprehensive automated unit & integration tests (`npm test`) and build checks (`npm run build`) — ALL MUST PASS!
   - `README.md` with architecture diagram (Mermaid), exact `forge register / forge deploy / forge install` commands, judging rubric alignment, and a 3-minute demo video script (`DEMO_SCRIPT.md`).
   - Open-source `LICENSE` (MIT).
