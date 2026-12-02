# ContextPilot · three-minute demo

**Audience:** release owners and Codegeist judges. **Category:** Apps for Software Teams. **Target bonuses:** Rovo/Assignable agents and Teamwork Graph integration.

## Preparation

- Run `npm ci`, `npm test`, and `npm run build`.
- Open the installed production app's Jira project page for the full video. A local demo is available with `npm run dev` for rehearsals.
- Start in **Demo data → At-risk release**; close notifications; use a 1440×1000 browser viewport.
- For live proof, prepare one Jira issue with a linked Confluence page, explicit conflicting requirement clauses, a cross-project Blocks relationship, and a connected PR. Grant the graph scopes. Ensure the remote is publicly reachable and its app ID matches the manifest.
- Use demo mode for every write preview unless you intend to post to the prepared test issue. Describe simulated actions accurately.
- Keep the source tree and a terminal showing successful verification ready. Keep credentials out of the recording.

## 0:00–0:20 · The problem

**Screen:** ContextPilot Overview.

**Say:** “A release can look green in Jira while shipping yesterday's decisions. Specifications change, another team's work slips, and nobody sees the whole chain. ContextPilot brings those signals together so release owners can ask: are we shipping what we agreed to build?”

## 0:20–0:45 · Explain the score

**Do:** Point to **74/100 · Needs attention**, two drift alerts, and three cross-team risks. Show the component bars.

**Say:** “Orbit's release is 74 out of 100. This is an explainable readiness heuristic, not a success probability. Spec alignment, dependency health, delivery signals, and evidence coverage all have visible weights. Missing evidence lowers confidence instead of making up certainty.”

## 0:45–1:15 · Follow a decision to a ticket

**Do:** Select **CP-142** in the context graph; inspect its requirements, then close the evidence drawer. Scroll to the conflict rows.

**Say:** “This ticket still says global data residency and 90-day retention. The latest customer export PRD, version seven, requires EU-only residency and 30 days. Both excerpts are right here, with source links. The baseline compares explicit clauses, so the finding is reproducible.”

**Do:** Click **Flag in Jira** once in demo mode.

**Say:** “One action prepares an evidence-backed comment. This is a simulated preview; the live version rechecks the recommendation and writes with my Jira permissions.”

## 1:15–1:40 · Find the hidden blocker

**Do:** Open **Dependencies** and show **CP-145 → CP-144 → CP-142 → CP-148**. Preview a missing transitive blocker link.

**Say:** “Security's encryption-key work blocks the regional migration, which blocks exports, which blocks enterprise rollout. The dependency risk crosses teams and reaches beyond the directly linked ticket. ContextPilot exposes that chain and can link the missing blocker.”

## 1:40–2:00 · Turn analysis into a plan

**Do:** Open **Release checklist**, check a review item, and click **Post checklist to Jira** in demo mode. Return to Overview and choose **Aligned release**.

**Say:** “The generated checklist includes these exact conflicts and blockers. Resolving them is work for the owning teams. This separate aligned scenario shows the same engine reaching 100 when the requirements agree, dependencies are complete, and code checks pass. Posting a comment alone never changes the score.”

## 2:00–2:35 · Show live context and the agent

**Do:** Open the prepared issue panel, select **Live Jira data**, and show real citations and a connected PR. Click **Ask ContextPilot** to show the remote pipeline. Briefly show the Rovo agent or assign the test issue to **ContextPilot Remote** and show its cited response.

**Say:** “These are real Jira and Confluence calls, plus a curated Teamwork Graph traversal for connected PRs. The remote agent verifies Forge's signed invocation token, collects context, analyzes drift, and plans actions using the same engine. It supports A2A 1.0 for assigned work. An optional OpenAI-compatible model can narrate the result; without a key, the full assessment still runs deterministically.”

**If live access is unavailable:** use the Rovo demo action and show `npm test`'s signed-JWT/A2A integration coverage. Say explicitly that live tenant and graph verification is pending; do not present fixture URLs as live evidence or claim a successful assignment you have not recorded.

## 2:35–3:00 · Proof and close

**Do:** Briefly show the passing test/build output, manifest, and README architecture diagram. End on the dashboard.

**Say:** “ContextPilot is a Forge app with a typed React dashboard, Jira and Confluence adapters, a Rovo chat agent, an assignable remote connector, and automated unit and integration tests. Every score is explainable, every conflict has evidence, and every action stays reviewable. Build with context. Ship with confidence.”

## Submission handoff

Record and upload the actual video publicly to YouTube, keep it under five minutes, and include the production Forge installation link in Devpost. Verify the remote endpoint and the link from a second admin account. Submit the source repository, MIT license, category, and demonstrated bonus materials. The script itself is not a recorded video or a deployed app.
