import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTVerifyGetKey,
  type JWTPayload,
} from "jose";
import type { RequestHandler } from "express";

const jwks = createRemoteJWKSet(
  new URL("https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json"),
);
export interface Invocation extends JWTPayload {
  app: { id: string; installationId: string; apiBaseUrl?: string };
  context?: Record<string, unknown>;
}
export type AuthOptions = { appId: string; key?: JWTVerifyGetKey };
export function forgeAuth(options: AuthOptions): RequestHandler {
  if (!/^ari:cloud:ecosystem::app\/[a-f0-9-]{36}$/i.test(options.appId))
    throw new Error("FORGE_APP_ID must be the full Forge app ARI.");
  return async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!token) {
      res
        .status(401)
        .json({ error: "A valid Forge invocation token is required." });
      return;
    }
    try {
      const { payload } = await jwtVerify(token, options.key ?? jwks, {
        audience: options.appId,
        issuer: "forge/invocation-token",
        algorithms: ["RS256"],
        requiredClaims: ["exp", "iat", "iss", "aud"],
        clockTolerance: 5,
      });
      const app = payload.app as Invocation["app"] | undefined;
      if (
        app?.id !== options.appId ||
        !app?.installationId ||
        typeof app.installationId !== "string"
      )
        throw new Error("Invalid installation");
      res.locals.invocation = payload as Invocation;
      next();
    } catch {
      res
        .status(401)
        .json({ error: "Forge invocation token verification failed." });
    }
  };
}
