import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { createApp } from "../remote-agent/src/app";
import { runPipeline } from "../remote-agent/src/pipeline";
import { remoteTransport } from "../remote-agent/src/remote-transport";
import { demoGraph } from "../forge-app/src/core/fixtures";

const appId = "ari:cloud:ecosystem::app/11111111-1111-4111-8111-111111111111";
let pair: Awaited<ReturnType<typeof generateKeyPair>>;
let key: ReturnType<typeof createLocalJWKSet>;
beforeAll(async () => {
  pair = await generateKeyPair("RS256");
  key = createLocalJWKSet({
    keys: [
      { ...(await exportJWK(pair.publicKey)), kid: "test-key", alg: "RS256" },
    ],
  });
});
async function token(
  extra: Record<string, unknown> = {},
  aud = appId,
  issuer = "forge/invocation-token",
  expiration: string | number = "2m",
) {
  return new SignJWT({
    app: {
      id: appId,
      installationId: "installation-A",
      apiBaseUrl:
        "https://api.atlassian.com/ex/jira/11111111-1111-4111-8111-111111111111",
    },
    ...extra,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuedAt()
    .setIssuer(issuer)
    .setAudience(aud)
    .setExpirationTime(expiration)
    .sign(pair.privateKey);
}
describe("Forge Remote HTTP boundary", () => {
  it("has public health but requires auth for assessments", async () => {
    const app = createApp({ appId, key });
    expect((await request(app).get("/health")).body.status).toBe("ok");
    expect(
      (await request(app).get("/.well-known/agent-card.json")).body
        .supportedInterfaces[0].protocolVersion,
    ).toBe("1.0");
    expect((await request(app).post("/analyze").send({})).status).toBe(401);
  });
  it("verifies a signed FIT and runs every pipeline step without an LLM key", async () => {
    const response = await request(createApp({ appId, key }))
      .post("/analyze")
      .auth(await token(), { type: "bearer" })
      .send({});
    expect(response.status).toBe(200);
    expect(response.body.reasoning).toBe("deterministic");
    expect(response.body.stages.map((s: any) => s.name)).toEqual([
      "Context collector",
      "Drift analyzer",
      "Action planner",
    ]);
    expect(response.body.analysis.drifts).toHaveLength(2);
  });
  it("rejects expired tokens, wrong audiences, issuers, app IDs, missing installations, and forged signatures", async () => {
    const app = createApp({ appId, key });
    const tokens = [
      await token({}, "wrong"),
      await token({}, appId, "evil"),
      await token({ app: { id: "evil", installationId: "a" } }),
      await token({ app: { id: appId } }),
      await token(
        {},
        appId,
        "forge/invocation-token",
        Math.floor(Date.now() / 1000) - 30,
      ),
      "eyJhbGciOiJub25lIn0.e30.",
    ];
    for (const bearer of tokens)
      expect(
        (
          await request(app)
            .post("/analyze")
            .auth(bearer, { type: "bearer" })
            .send({})
        ).status,
      ).toBe(401);
  });
  it("rejects tampered tokens and never leaks the token in responses", async () => {
    const bearer = await token();
    const parts = bearer.split(".");
    parts[1] = Buffer.from(
      JSON.stringify({ app: { id: appId, installationId: "B" } }),
    ).toString("base64url");
    const response = await request(createApp({ appId, key }))
      .post("/analyze")
      .auth(parts.join("."), { type: "bearer" })
      .send({});
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).not.toContain(parts.join("."));
  });
  it("validates graphs, malformed JSON, payload limits, and unknown routes", async () => {
    const app = createApp({ appId, key });
    const bearer = await token();
    expect(
      (
        await request(app)
          .post("/analyze")
          .auth(bearer, { type: "bearer" })
          .send({ graph: {} })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/analyze")
          .auth(bearer, { type: "bearer" })
          .set("Content-Type", "application/json")
          .send("{broken")
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/analyze")
          .auth(bearer, { type: "bearer" })
          .send({ pad: "x".repeat(1024 * 1024 + 1) })
      ).status,
    ).toBe(413);
    expect(
      (await request(app).get("/missing").auth(bearer, { type: "bearer" }))
        .status,
    ).toBe(404);
  });
  it("returns A2A 1.0 synchronous cited messages for demo chats", async () => {
    const response = await request(createApp({ appId, key }))
      .post("/a2a/json-rpc")
      .auth(await token(), { type: "bearer" })
      .send({
        jsonrpc: "2.0",
        id: "msg-1",
        method: "SendMessage",
        params: {
          message: {
            messageId: "user-1",
            role: "ROLE_USER",
            parts: [{ text: "Show a demo release assessment" }],
          },
        },
      });
    expect(response.status).toBe(200);
    expect(response.body.id).toBe("msg-1");
    expect(response.body.result.message.role).toBe("ROLE_AGENT");
    expect(response.body.result.message.parts[0].text).toContain(
      "Customer export PRD",
    );
  });
  it("requests context for plain chats rather than silently using demo", async () => {
    const response = await request(createApp({ appId, key }))
      .post("/a2a/json-rpc")
      .auth(await token(), { type: "bearer" })
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "SendMessage",
        params: {
          message: {
            messageId: "u",
            role: "ROLE_USER",
            parts: [{ text: "Check our release" }],
          },
        },
      });
    expect(response.body.result.message.parts[0].text).toContain(
      "Assign a Jira work item",
    );
  });
  it("validates JSON-RPC methods and parameters", async () => {
    const app = createApp({ appId, key });
    const bearer = await token();
    expect(
      (
        await request(app)
          .post("/a2a/json-rpc")
          .auth(bearer, { type: "bearer" })
          .send({})
      ).body.error.code,
    ).toBe(-32600);
    for (const [method, params, code] of [
      ["ExecuteShell", {}, -32601],
      ["SendMessage", {}, -32602],
      ["GetTask", {}, -32001],
    ]) {
      const response = await request(app)
        .post("/a2a/json-rpc")
        .auth(bearer, { type: "bearer" })
        .send({ jsonrpc: "2.0", id: 1, method, params });
      expect(response.body.error.code).toBe(code);
    }
  });
  it("collects real context for assigned issues with the verified token API base", async () => {
    const calls: string[] = [];
    const fetcher = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        calls.push(String(url));
        expect((init!.headers as Record<string, string>).Authorization).toBe(
          "Bearer opaque-user-token",
        );
        return new Response(
          JSON.stringify(
            String(url).includes("search")
              ? {
                  issues: [
                    {
                      key: "CP-1",
                      id: "1",
                      fields: { summary: "Assigned issue" },
                    },
                  ],
                  isLast: true,
                }
              : String(url).endsWith("/remotelink")
                ? []
                : { key: "CP-1", id: "1", fields: {} },
          ),
          { status: 200 },
        );
      },
    ) as unknown as typeof fetch;
    const response = await request(createApp({ appId, key, fetcher }))
      .post("/a2a/json-rpc")
      .auth(await token(), { type: "bearer" })
      .set("x-forge-oauth-user", "opaque-user-token")
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "SendMessage",
        params: {
          message: {
            messageId: "u",
            role: "ROLE_USER",
            parts: [
              {
                data: {
                  invocationType: "ISSUE_ASSIGNMENT",
                  issue: { fields: { key: "CP-1" } },
                },
              },
            ],
          },
        },
      });
    expect(response.body.result.message.parts[0].text).toContain(
      "live assessment",
    );
    expect(
      calls.every((url) =>
        url.startsWith("https://api.atlassian.com/ex/jira/"),
      ),
    ).toBe(true);
  });
});
describe("reasoning adapter and deterministic fallback", () => {
  it("uses an OpenAI-compatible chat completion only for optional narration", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: "Review the cited data residency conflict.",
                },
              },
            ],
          }),
          { status: 200 },
        ),
    ) as unknown as typeof fetch;
    const result = await runPipeline(
      { graph: demoGraph() },
      { apiKey: "test", fetcher },
    );
    expect(result.reasoning).toBe("llm-assisted");
    expect(result.summary).toContain("residency");
    expect(result.analysis).toEqual(
      (await runPipeline({ graph: demoGraph() })).analysis,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each(["http-error", "empty", "network"])(
    "falls back safely on %s",
    async (kind) => {
      const fetcher = vi.fn(async () => {
        if (kind === "network") throw new Error("timeout");
        return new Response(JSON.stringify({}), {
          status: kind === "http-error" ? 429 : 200,
        });
      }) as unknown as typeof fetch;
      const result = await runPipeline({}, { apiKey: "test", fetcher });
      expect(result.reasoning).toBe("deterministic");
      expect(result.stages.some((s) => s.name === "LLM fallback")).toBe(true);
    },
  );
  it("rejects unsafe evidence URL schemes", async () => {
    const graph = demoGraph();
    graph.issues[0].url = "javascript:alert(1)";
    await expect(runPipeline({ graph })).rejects.toThrow();
  });
  it("has no production auth bypass and rejects untrusted remote API origins", () => {
    expect(() => createApp({ appId: "" })).toThrow("FORGE_APP_ID");
    for (const url of [
      "http://localhost/ex/jira/1111",
      "https://api.atlassian.com.evil.test/ex/jira/1111",
      "https://evil.test/ex/jira/1111",
    ])
      expect(() => remoteTransport(url, "token")).toThrow();
    expect(() => remoteTransport(undefined, undefined)).toThrow();
  });
});
