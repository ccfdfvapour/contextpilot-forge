import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  jira: vi.fn(),
  confluence: vi.fn(),
  graph: vi.fn(),
  asApp: vi.fn(),
  asUser: vi.fn(),
  remote: vi.fn(),
}));
vi.mock("@forge/api", () => ({
  default: { asApp: mock.asApp, asUser: mock.asUser },
  assumeTrustedRoute: (path: string) => path,
  route: (parts: TemplateStringsArray) => parts.join(""),
  invokeRemote: mock.remote,
  getAppContext: () => ({
    installation: { contexts: [{ cloudId: "test-cloud" }] },
  }),
}));
import { forgeTransport, appHealth } from "../forge-app/src/forge-transport";
import {
  rovoAnalyze,
  rovoAct,
  webtrigger,
  handler,
} from "../forge-app/src/index";

beforeEach(() => {
  const client = {
    requestJira: mock.jira,
    requestConfluence: mock.confluence,
    requestTeamworkGraph: mock.graph,
  };
  mock.asApp.mockReturnValue(client);
  mock.asUser.mockReturnValue(client);
});
describe("Forge runtime wiring", () => {
  it("routes user reads and writes through @forge/api and handles 204 responses", async () => {
    mock.jira.mockResolvedValue({
      ok: true,
      status: 204,
      text: async () => "",
    });
    const t = forgeTransport();
    expect(
      await t.jira("/rest/api/3/issue/CP-1/comment", {
        method: "POST",
        body: "{}",
      }),
    ).toEqual({});
    expect(mock.asUser).toHaveBeenCalled();
    expect(mock.jira).toHaveBeenCalledWith(
      "/rest/api/3/issue/CP-1/comment",
      expect.objectContaining({ method: "POST" }),
    );
  });
  it("supports app-authenticated Jira diagnostics", async () => {
    mock.jira.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"serverTitle":"Jira"}',
    });
    expect(await appHealth()).toEqual({ serverTitle: "Jira" });
    expect(mock.asApp).toHaveBeenCalled();
  });
  it("converts issue IDs into site-specific Teamwork Graph ARIs", async () => {
    mock.graph.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"data":{}}',
    });
    await forgeTransport().graph!("query Test { echo }", { id: "142" });
    expect(mock.graph).toHaveBeenCalledWith("query Test { echo }", {
      id: "ari:cloud:jira:test-cloud:issue/142",
    });
  });
  it("rejects non-product routes and sanitizes API failure details", async () => {
    await expect(forgeTransport().jira("https://evil.test")).rejects.toThrow(
      "Unsupported Jira route",
    );
    mock.jira.mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => "sensitive token",
    });
    await expect(
      forgeTransport().jira("/rest/api/3/issue/CP-1"),
    ).rejects.toThrow("Atlassian request failed (403)");
  });
  it("exposes Rovo analysis and previews recommended actions with no live API calls", async () => {
    const result = await rovoAnalyze({ projectKey: "CP" });
    expect(result.score).toBe(74);
    const action = await rovoAct({
      projectKey: "CP",
      actionId: result.recommendations[0].id,
    });
    expect(action.mode).toBe("demo");
    expect(mock.jira).not.toHaveBeenCalled();
  });
  it("public webtrigger only exposes deterministic fixture data", async () => {
    const result = await webtrigger();
    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body).graph.mode).toBe("demo");
    expect(mock.jira).not.toHaveBeenCalled();
  });
  it("Custom UI resolver definitions include analysis, actions and a real Forge Remote invocation", async () => {
    const request = { payload: {}, context: {} };
    const analysis = await handler({
      ...request,
      call: { functionKey: "analyze" },
    } as any);
    expect((analysis as any).score).toBe(74);
    mock.remote.mockResolvedValue({
      ok: true,
      json: async () => ({ summary: "Remote assessment" }),
    });
    const result = await handler({
      ...request,
      call: { functionKey: "remotePipeline" },
    } as any);
    expect(result).toEqual({ summary: "Remote assessment" });
    expect(mock.remote).toHaveBeenCalledWith(
      "contextpilot-remote",
      expect.objectContaining({ path: "/analyze", method: "POST" }),
    );
  });
});
