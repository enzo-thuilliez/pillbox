import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { verifyWithJwks } from "hono/jwt";
import type { AppEnv } from "./env";

/** Checks the token Cloudflare Access adds to each request, in case Access is bypassed (ADR-006). */
export const requireAccess = createMiddleware<AppEnv>(async (c, next) => {
  const { AUTH, ACCESS_TEAM_DOMAIN, ACCESS_AUD } = c.env;
  if (AUTH === "none") return next();
  if (!ACCESS_TEAM_DOMAIN || !ACCESS_AUD) {
    throw new Error("ACCESS_TEAM_DOMAIN and ACCESS_AUD must be set");
  }

  const token = c.req.header("Cf-Access-Jwt-Assertion");
  if (!token) throw new HTTPException(401);

  const issuer = `https://${ACCESS_TEAM_DOMAIN}`;
  try {
    await verifyWithJwks(token, {
      jwks_uri: `${issuer}/cdn-cgi/access/certs`,
      allowedAlgorithms: ["RS256"],
      verification: { iss: issuer, aud: ACCESS_AUD },
    });
  } catch (cause) {
    throw new HTTPException(401, { cause });
  }
  return next();
});
