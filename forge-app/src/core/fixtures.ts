import type { ContextGraph, Issue, Scenario, Spec } from "./types";
import { extractRequirements } from "./requirements";

export const DEMO_TIME = "2026-12-02T09:00:00.000Z";
const site = "https://contextpilot-demo.atlassian.net";
function issue(
  key: string,
  title: string,
  team: string,
  status: string,
  description: string,
  extra: Partial<Issue> = {},
): Issue {
  return {
    key,
    id: key.replace(/\D/g, ""),
    title,
    team,
    status,
    description,
    done: status === "Done",
    updated: "2026-11-28T12:00:00Z",
    url: `${site}/browse/${key}`,
    requirements: extractRequirements(description),
    specIds: [],
    blocks: [],
    release: true,
    ...extra,
  };
}
function spec(id: string, title: string, version: number, text: string): Spec {
  return {
    id,
    title,
    version,
    text,
    requirements: extractRequirements(text),
    updated: "2026-12-01T15:30:00Z",
    url: `${site}/wiki/spaces/CP/pages/${id}`,
  };
}
export function demoGraph(scenario: Scenario = "at-risk"): ContextGraph {
  const graph: ContextGraph = {
    projectKey: "CP",
    releaseName: "Orbit · v2.4",
    collectedAt: DEMO_TIME,
    mode: "demo",
    issues: [
      issue(
        "CP-142",
        "Ship customer data export",
        "Experience",
        "In progress",
        "Data residency: global. Retention: 90 days. Authentication: OAuth 2.0.",
        { specIds: ["1001"], blocks: ["CP-148"] },
      ),
      issue(
        "CP-143",
        "Add export audit trail",
        "Platform",
        "Done",
        "Retention: 30 days. Authentication: OAuth 2.0.",
        { specIds: ["1001"] },
      ),
      issue(
        "CP-144",
        "Regional storage migration",
        "Infrastructure",
        "Blocked",
        "Data residency: EU only.",
        { specIds: ["1002"], blocks: ["CP-142"], release: false },
      ),
      issue(
        "CP-145",
        "Provision EU encryption keys",
        "Security",
        "In progress",
        "Authentication: OAuth 2.0.",
        { blocks: ["CP-144"], specIds: ["1002"], release: false },
      ),
      issue(
        "CP-146",
        "Export contract tests",
        "Quality",
        "Done",
        "API version: v2.",
        { specIds: ["1003"] },
      ),
      issue(
        "CP-147",
        "Publish migration guide",
        "Experience",
        "Done",
        "API version: v2.",
        { specIds: ["1003"] },
      ),
      issue(
        "CP-148",
        "Enable enterprise rollout",
        "Growth",
        "To do",
        "Data residency: EU only.",
        { specIds: ["1001"] },
      ),
    ],
    specs: [
      spec(
        "1001",
        "Customer export PRD",
        7,
        "Decision accepted by Product and Security. Data residency: EU only. Retention: 30 days. Authentication: OAuth 2.0.",
      ),
      spec(
        "1002",
        "ADR-024 · Regional data boundary",
        3,
        "Data residency: EU only. Authentication: OAuth 2.0.",
      ),
      spec(
        "1003",
        "Export API contract",
        4,
        "API version: v2. Latency budget: 200ms.",
      ),
    ],
    changes: [
      {
        id: "pr-87",
        title: "CP-142 Export orchestration",
        url: "https://github.com/contextpilot-demo/orbit/pull/87",
        issueKeys: ["CP-142"],
        state: "open",
        checks: "failing",
        commit: "a84f29c",
      },
      {
        id: "pr-84",
        title: "CP-143 Immutable audit log",
        url: "https://github.com/contextpilot-demo/orbit/pull/84",
        issueKeys: ["CP-143"],
        state: "merged",
        checks: "passing",
        commit: "d72e51b",
      },
      {
        id: "pr-81",
        title: "CP-146 Export contract coverage",
        url: "https://github.com/contextpilot-demo/orbit/pull/81",
        issueKeys: ["CP-146"],
        state: "merged",
        checks: "passing",
        commit: "c09e12f",
      },
    ],
    warnings: [],
  };
  if (scenario === "aligned") {
    graph.issues = graph.issues.map((i) => ({
      ...i,
      done: true,
      status: "Done",
      requirements:
        i.key === "CP-142"
          ? extractRequirements(
              "Data residency: EU only. Retention: 30 days. Authentication: OAuth 2.0.",
            )
          : i.requirements,
    }));
    graph.changes = graph.changes.map((c) => ({
      ...c,
      state: "merged",
      checks: "passing",
    }));
  }
  if (scenario === "no-context") {
    graph.specs = [];
    graph.changes = [];
    graph.warnings = ["No linked specification or code evidence is available."];
  }
  return structuredClone(graph);
}
