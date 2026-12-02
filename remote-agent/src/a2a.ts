import { randomUUID } from "node:crypto";
import { AgentCard, SendMessageResponse } from "@a2a-js/sdk";
import { z } from "zod";
import type { RequestHandler } from "express";
import type { Invocation } from "./auth";
import { remoteTransport } from "./remote-transport";
import { collectLive } from "../../forge-app/src/adapters/atlassian";
import { runPipeline, type LlmOptions } from "./pipeline";

export const agentCard = AgentCard.fromJSON({
  name: "ContextPilot Remote",
  description:
    "Evidence-grounded spec drift and dependency analysis for Jira releases.",
  version: "1.0.0",
  supportedInterfaces: [
    {
      url: "https://contextpilot-remote.example.com/a2a/json-rpc",
      protocolBinding: "JSONRPC",
      protocolVersion: "1.0",
    },
  ],
  capabilities: { streaming: false },
  securitySchemes: {
    forgeFit: {
      httpAuthSecurityScheme: {
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Atlassian-signed Forge Invocation Token",
      },
    },
  },
  securityRequirements: [{ schemes: { forgeFit: { list: [] } } }],
  defaultInputModes: ["text/plain", "application/json"],
  defaultOutputModes: ["text/plain", "application/json"],
  skills: [
    {
      id: "release-confidence",
      name: "Assess release confidence",
      description:
        "Collect context, detect explicit requirement conflicts, trace blockers, and plan cited actions.",
      tags: ["jira", "confluence", "release"],
    },
  ],
});

const rpcSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]),
  method: z.string(),
  params: z.unknown().optional(),
});
const messageSchema = z.object({
  message: z.object({
    role: z.literal("ROLE_USER"),
    messageId: z.string().min(1),
    contextId: z.string().optional(),
    parts: z
      .array(
        z.object({
          text: z.string().optional(),
          data: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .min(1)
      .max(20),
  }),
});
export function a2aHandler(
  llm: LlmOptions = {},
  fetcher: typeof fetch = fetch,
): RequestHandler {
  return async (req, res) => {
    const parsed = rpcSchema.safeParse(req.body);
    if (!parsed.success) {
      res.json({
        jsonrpc: "2.0",
        id: req.body?.id ?? null,
        error: { code: -32600, message: "Invalid JSON-RPC request" },
      });
      return;
    }
    const rpc = parsed.data;
    const fail = (code: number, message: string) =>
      res.json({ jsonrpc: "2.0", id: rpc.id, error: { code, message } });
    if (rpc.method !== "SendMessage") {
      fail(
        rpc.method === "GetTask" ? -32001 : -32601,
        rpc.method === "GetTask"
          ? "Task not found: this agent returns synchronous messages."
          : "Method not found",
      );
      return;
    }
    const params = messageSchema.safeParse(rpc.params);
    if (!params.success) {
      fail(-32602, "Invalid SendMessage parameters");
      return;
    }
    try {
      const message = params.data.message;
      const supplied = message.parts.find((p) => p.data?.issue)?.data;
      const issue = supplied?.issue as
        { fields?: { key?: string } } | undefined;
      let graph;
      if (issue) {
        const key = z
          .string()
          .regex(/^[A-Z][A-Z0-9_]*-\d+$/)
          .parse(issue.fields?.key);
        const invocation = res.locals.invocation as Invocation;
        const transport = remoteTransport(
          invocation.app.apiBaseUrl,
          req.header("x-forge-oauth-user"),
          fetcher,
        );
        graph = await collectLive(transport, key.split("-")[0], key);
      } else {
        const text = message.parts.map((p) => p.text ?? "").join(" ");
        if (!/\bdemo\b/i.test(text)) {
          const result = SendMessageResponse.fromJSON({
            message: {
              messageId: randomUUID(),
              role: "ROLE_AGENT",
              contextId: message.contextId ?? randomUUID(),
              parts: [
                {
                  text: "Assign a Jira work item to collect live context, or ask for a demo assessment. Live context is never replaced with fixtures silently.",
                },
              ],
            },
          });
          res.json({
            jsonrpc: "2.0",
            id: rpc.id,
            result: SendMessageResponse.toJSON(result),
          });
          return;
        }
      }
      const result = await runPipeline({ graph }, llm);
      const citations = result.analysis.drifts.flatMap((d) =>
        d.evidence.map((e) => `- ${e.label}: ${e.url} — ${e.excerpt}`),
      );
      const paths = result.analysis.risks.map(
        (r) =>
          `- ${r.path.join(" → ")} (${r.crossTeam ? "cross-team" : "same team"})`,
      );
      const text = [
        `ContextPilot · ${result.analysis.graph.mode} assessment`,
        result.summary,
        "",
        "Evidence",
        ...citations,
        "",
        "Dependency paths",
        ...paths,
        "",
        "Recommended next steps",
        ...result.analysis.recommendations.map((a) => `- ${a.title} [${a.id}]`),
        "",
        "Review and apply actions in the ContextPilot issue panel. No Jira writes were executed.",
      ].join("\n");
      const response = SendMessageResponse.fromJSON({
        message: {
          messageId: randomUUID(),
          contextId: message.contextId ?? randomUUID(),
          role: "ROLE_AGENT",
          parts: [{ text }],
        },
      });
      res.json({
        jsonrpc: "2.0",
        id: rpc.id,
        result: SendMessageResponse.toJSON(response),
      });
    } catch {
      fail(
        -32603,
        "Assessment failed. Check installation permissions and linked context, then retry.",
      );
    }
  };
}
