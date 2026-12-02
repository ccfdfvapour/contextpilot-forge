import { describe, it, expect, vi, type Mock } from "vitest";
import {
  collectLive,
  normalizeIssue,
  type Transport,
} from "../forge-app/src/adapters/atlassian";
import {
  executeRecommendation,
  getAnalysis,
  querySchema,
} from "../forge-app/src/core/service";

const raw = (key = "CP-142") => ({
  key,
  id: key === "CP-142" ? "142" : "144",
  fields: {
    summary: "Export customer data",
    description: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Data residency: global." }],
        },
      ],
    },
    project: { name: key === "CP-142" ? "Experience" : "Infrastructure" },
    status: { name: "In progress", statusCategory: { key: "indeterminate" } },
    issuelinks:
      key === "CP-142"
        ? [
            {
              type: {
                name: "Blocks",
                outward: "blocks",
                inward: "is blocked by",
              },
              inwardIssue: { key: "INFRA-144" },
            },
          ]
        : [
            {
              type: {
                name: "Blocks",
                outward: "blocks",
                inward: "is blocked by",
              },
              outwardIssue: { key: "CP-142" },
            },
          ],
  },
});
export function mockTransport(): Transport & {
  jira: Mock<Transport["jira"]>;
  confluence: Mock<Transport["confluence"]>;
} {
  return {
    jira: vi.fn(
      async (path: string, init?: { method?: string; body?: string }) => {
        if (init?.method === "POST" && !path.includes("search")) return {};
        if (path.includes("search")) return { issues: [raw()], isLast: true };
        if (path.endsWith("/remotelink"))
          return [
            {
              object: {
                url: "https://demo.atlassian.net/wiki/spaces/CP/pages/1001/PRD",
              },
            },
          ];
        if (path.includes("INFRA-144")) return raw("INFRA-144");
        return raw();
      },
    ),
    confluence: vi.fn(async () => ({
      id: "1001",
      title: "Export PRD",
      version: { number: 7, createdAt: "2026-12-01T00:00:00Z" },
      body: { storage: { value: "<p>Data residency: EU only.</p>" } },
      _links: { webui: "/spaces/CP/pages/1001" },
    })),
  };
}
describe("real Atlassian adapter", () => {
  it("collects Jira, follows cross-project blockers, and retrieves linked latest Confluence content", async () => {
    const t = mockTransport();
    const graph = await collectLive(t, "CP");
    expect(graph.mode).toBe("live");
    expect(graph.issues).toHaveLength(2);
    expect(graph.issues[1].blocks).toEqual(["CP-142"]);
    expect(graph.specs[0].version).toBe(7);
    expect(t.confluence).toHaveBeenCalledTimes(1);
    const report = await getAnalysis({ mode: "live", projectKey: "CP" }, t);
    expect(report.drifts).toHaveLength(1);
    expect(report.risks[0].crossTeam).toBe(true);
  });
  it("normalizes issue completion using status category rather than localized name", () => {
    const issue = raw();
    issue.fields.status = { name: "Terminé", statusCategory: { key: "done" } };
    expect(normalizeIssue(issue, true).done).toBe(true);
  });
  it("handles paginated search and repeated cursors with a visible gap", async () => {
    const t = mockTransport();
    const original = t.jira.getMockImplementation()!;
    t.jira.mockImplementation(async (path: string, init?: any) =>
      path.includes("search")
        ? { issues: [raw()], isLast: false, nextPageToken: "same" }
        : original(path, init),
    );
    const graph = await collectLive(t, "CP");
    expect(graph.issues.filter((i) => i.release)).toHaveLength(1);
    expect(graph.warnings.join(" ")).toContain("repeated cursor");
    expect(
      t.jira.mock.calls.filter((c) => c[0].includes("search")),
    ).toHaveLength(2);
  });
  it("marks partial Confluence and graph failures without fabricating demo data", async () => {
    const t = mockTransport();
    t.confluence.mockRejectedValue(new Error("403"));
    t.graph = vi.fn(async () => ({ errors: [{ message: "not permitted" }] }));
    const graph = await collectLive(t, "CP", "CP-142");
    expect(graph.specs).toEqual([]);
    expect(graph.mode).toBe("live");
    expect(graph.warnings.join(" ")).toContain("unavailable");
    expect(graph.changes).toEqual([]);
  });
  it("keeps unavailable code check state unknown", async () => {
    const t = mockTransport();
    t.graph = vi.fn(async () => ({
      data: {
        jiraWorkItemLinkedExternalPullRequests: {
          edges: [
            {
              node: {
                id: "pr-1",
                title: "Fix",
                url: "https://github.com/acme/app/pull/1",
                status: "MERGED",
              },
            },
          ],
          pageInfo: { hasNextPage: true },
        },
      },
    }));
    const graph = await collectLive(t, "CP", "CP-142");
    expect(graph.changes[0].checks).toBe("unknown");
    expect(graph.changes[0].state).toBe("merged");
    expect(graph.warnings.join()).toContain("25 results");
  });
  it("propagates search authorization failures instead of replacing with demo", async () => {
    const t = mockTransport();
    t.jira.mockRejectedValue(new Error("403"));
    await expect(getAnalysis({ mode: "live" }, t)).rejects.toThrow("403");
  });
});
describe("action boundary", () => {
  it("runs demo analysis and action previews without any product API access", async () => {
    const t = mockTransport();
    const report = await getAnalysis({}, t);
    const result = await executeRecommendation(
      { query: {}, actionId: report.recommendations[0].id },
      t,
    );
    expect(result.mode).toBe("demo");
    expect(result.message).toContain("No Jira data was changed");
    expect(t.jira).not.toHaveBeenCalled();
    expect(t.confluence).not.toHaveBeenCalled();
  });
  it("posts a fresh server-generated ADF evidence comment", async () => {
    const t = mockTransport();
    const query = { mode: "live", projectKey: "CP" };
    const report = await getAnalysis(query, t);
    const result = await executeRecommendation(
      {
        query,
        actionId: report.recommendations[0].id,
        body: "attacker comment",
      },
      t,
    );
    const write = t.jira.mock.calls.find(
      ([path, init]) => path.endsWith("/comment") && init?.method === "POST",
    )!;
    expect(JSON.parse(write[1]!.body!).body.type).toBe("doc");
    expect(write[1]!.body).toContain("EU only");
    expect(write[1]!.body).not.toContain("attacker comment");
    expect(result.mode).toBe("live");
  });
  it("links a missing transitive blocker in the correct direction", async () => {
    const t = mockTransport();
    const original = t.jira.getMockImplementation()!;
    t.jira.mockImplementation(async (path, init) => {
      if (init?.method === "POST" || path.endsWith("/remotelink"))
        return original(path, init);
      if (path.includes("SEC-145"))
        return {
          ...raw("SEC-145"),
          fields: {
            ...raw("SEC-145").fields,
            issuelinks: [
              {
                type: { name: "Blocks", outward: "blocks" },
                outwardIssue: { key: "INFRA-144" },
              },
            ],
          },
        };
      if (path.includes("INFRA-144"))
        return {
          ...raw("INFRA-144"),
          fields: {
            ...raw("INFRA-144").fields,
            issuelinks: [
              ...raw("INFRA-144").fields.issuelinks,
              {
                type: { name: "Blocks", outward: "blocks" },
                inwardIssue: { key: "SEC-145" },
              },
            ],
          },
        };
      return original(path, init);
    });
    const query = { mode: "live", projectKey: "CP" };
    const report = await getAnalysis(query, t);
    const action = report.recommendations.find(
      (a) => a.kind === "link-blocker" && a.blockerKey === "SEC-145",
    )!;
    expect(action).toBeTruthy();
    await executeRecommendation({ query, actionId: action.id }, t);
    const write = t.jira.mock.calls.find(
      ([path]) => path === "/rest/api/3/issueLink",
    )!;
    expect(JSON.parse(write[1]!.body!)).toEqual({
      type: { name: "Blocks" },
      inwardIssue: { key: "SEC-145" },
      outwardIssue: { key: "CP-142" },
    });
  });
  it("posts the generated release checklist as an ADF comment", async () => {
    const t = mockTransport();
    const query = { mode: "live" };
    const report = await getAnalysis(query, t);
    const action = report.recommendations.find((a) => a.kind === "checklist")!;
    await executeRecommendation({ query, actionId: action.id }, t);
    const write = t.jira.mock.calls.find(
      ([path, init]) => path.endsWith("/comment") && init?.method === "POST",
    )!;
    expect(write[1]!.body).toContain("release checklist");
    expect(write[1]!.body).toContain("release owner sign-off");
  });
  it("rejects stale or forged recommendation IDs", async () => {
    await expect(
      executeRecommendation({ query: {}, actionId: "fake" }, mockTransport()),
    ).rejects.toThrow("no longer available");
  });
  it("rejects JQL injection, unknown modes, and malformed issue keys", () => {
    for (const input of [
      { projectKey: "CP OR 1=1" },
      { mode: "production" },
      { issueKey: "../../admin" },
    ])
      expect(() => querySchema.parse(input)).toThrow();
  });
  it("propagates failed Jira writes", async () => {
    const t = mockTransport();
    const report = await getAnalysis({ mode: "live" }, t);
    const original = t.jira.getMockImplementation()!;
    t.jira.mockImplementation(async (path: string, init?: any) => {
      if (path.endsWith("/comment")) throw new Error("Permission denied");
      return original(path, init);
    });
    await expect(
      executeRecommendation(
        { query: { mode: "live" }, actionId: report.recommendations[0].id },
        t,
      ),
    ).rejects.toThrow("Permission denied");
  });
});
