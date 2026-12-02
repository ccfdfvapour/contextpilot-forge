import { describe, expect, it } from "vitest";
import { analyze } from "../forge-app/src/core/analyze";
import { demoGraph } from "../forge-app/src/core/fixtures";
import {
  extractRequirements,
  plainText,
} from "../forge-app/src/core/requirements";

describe("explicit requirement extraction", () => {
  it("extracts natural clauses and custom markers without inventing requirements", () => {
    expect(
      extractRequirements(
        "Data residency: EU only. Retention: 30 days. [CP:retry-budget]=3\nAuthentication: OAuth 2.0.",
      ).map((r) => [r.key, r.value]),
    ).toEqual([
      ["data-residency", "eu only"],
      ["retention", "30 days"],
      ["retry-budget", "3"],
      ["authentication", "oauth 2.0"],
    ]);
    expect(
      extractRequirements("We should talk about data residency someday"),
    ).toEqual([]);
  });
  it("flattens ADF and HTML into readable clauses", () => {
    expect(
      plainText({
        type: "doc",
        content: [{ content: [{ text: "Retention: 30 days." }] }],
      }),
    ).toBe("Retention: 30 days.");
    expect(
      plainText("<p>Data residency: EU only.</p><p>Retention: 30 days.</p>"),
    ).toContain("EU only.\n");
    expect(plainText(null)).toBe("");
  });
  it("preserves inline styled ADF text and decimal version differences", () => {
    const text = plainText({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { text: "Authentication: ", marks: [{ type: "strong" }] },
            { text: "OAuth 2.1." },
          ],
        },
        { type: "paragraph", content: [{ text: "Retention: 30 days." }] },
      ],
    });
    expect(extractRequirements(text).map((r) => r.value)).toEqual([
      "oauth 2.1",
      "30 days",
    ]);
  });
});
describe("release analysis", () => {
  it("returns deterministic evidence-backed drift with latest decision version", () => {
    const result = analyze(demoGraph());
    expect(result).toEqual(analyze(demoGraph()));
    expect(result.drifts).toHaveLength(2);
    expect(
      result.drifts.every(
        (d) => d.issueKey === "CP-142" && d.evidence.length === 2,
      ),
    ).toBe(true);
    expect(result.drifts[0].evidence[1].label).toContain("v7");
    // round(35*.80 + 30*.60 + 20*.63 + 15*1.00) = 74.
    expect(result.score).toBe(74);
    expect(result.breakdown.reduce((n, p) => n + p.weight, 0)).toBe(100);
  });
  it("traces indirect cross-team dependencies and proposes only missing links", () => {
    const result = analyze(demoGraph());
    const risk = result.risks.find((r) => r.blocker === "CP-145")!;
    expect(risk.path).toEqual(["CP-145", "CP-144", "CP-142", "CP-148"]);
    expect(risk.crossTeam).toBe(true);
    expect(risk.impacted).toEqual(["CP-142", "CP-148"]);
    expect(
      result.recommendations.some(
        (a) => a.kind === "link-blocker" && a.blockerKey === "CP-145",
      ),
    ).toBe(true);
    expect(
      result.recommendations.some(
        (a) => a.kind === "link-blocker" && a.blockerKey === "CP-142",
      ),
    ).toBe(false);
  });
  it("improves when requirements, dependencies, and CI are resolved", () => {
    const result = analyze(demoGraph("aligned"));
    expect(result.score).toBe(100);
    expect(result.verdict).toBe("Ready");
    expect(result.drifts).toEqual([]);
    expect(result.risks).toEqual([]);
  });
  it("does not claim readiness with no context or no release items", () => {
    const graph = demoGraph("no-context");
    expect(analyze(graph).verdict).toBe("Insufficient context");
    graph.issues = [];
    const result = analyze(graph);
    expect(result.score).toBe(0);
    expect(result.recommendations).toEqual([]);
  });
  it("terminates on a dependency cycle and marks it explicitly", () => {
    const graph = demoGraph();
    graph.issues[6].blocks = ["CP-145"];
    expect(analyze(graph).risks.some((r) => r.cycle)).toBe(true);
  });
  it("selects the most recent spec version even if old versions arrive later", () => {
    const graph = demoGraph();
    graph.specs.push({
      ...graph.specs[0],
      version: 1,
      requirements: extractRequirements(
        "Retention: 90 days. Data residency: global.",
      ),
    });
    expect(analyze(graph).drifts).toHaveLength(2);
  });
  it("does not infer a contradiction from an omitted requirement", () => {
    const graph = demoGraph();
    graph.issues[0].requirements = [];
    expect(analyze(graph).drifts).toHaveLength(0);
  });
  it("does not mutate caller state and bounds the score", () => {
    const graph = demoGraph();
    const before = structuredClone(graph);
    const result = analyze(graph);
    expect(graph).toEqual(before);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
    graph.warnings = Array(50).fill("Unavailable source");
    expect(analyze(graph).score).toBeLessThan(result.score);
  });
  it("returns fresh isolated fixture objects", () => {
    const a = demoGraph();
    a.issues[0].title = "mutated";
    expect(demoGraph().issues[0].title).not.toBe("mutated");
  });
});
