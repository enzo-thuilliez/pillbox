import { env } from "cloudflare:workers";
import { sign } from "hono/jwt";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import app from "../src/index";

const team = "example.cloudflareaccess.com";
const access = { ...env, ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: "pillbox-aud" };
const claims = { iss: `https://${team}`, aud: ["pillbox-aud"], exp: 4102444800 };

let trusted: CryptoKeyPair;
let other: CryptoKeyPair;

const newKeys = () =>
  crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  ) as Promise<CryptoKeyPair>;

async function token(keys: CryptoKeyPair, payload: object) {
  const jwk = (await crypto.subtle.exportKey("jwk", keys.privateKey)) as JsonWebKey;
  return sign({ ...payload }, { ...jwk, kid: "k1", alg: "RS256" }, "RS256");
}

async function status(jwt?: string, bindings = access) {
  const headers = jwt ? { "Cf-Access-Jwt-Assertion": jwt } : undefined;
  return (await app.request("/api/employees", { headers }, bindings)).status;
}

beforeAll(async () => {
  [trusted, other] = await Promise.all([newKeys(), newKeys()]);
});

afterEach(() => vi.restoreAllMocks());

function serveCerts() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    const jwk = (await crypto.subtle.exportKey("jwk", trusted.publicKey)) as JsonWebKey;
    return Response.json({ keys: [{ ...jwk, kid: "k1", alg: "RS256" }] });
  });
}

test("a valid Access token is accepted", async () => {
  const certs = serveCerts();
  expect(await status(await token(trusted, claims))).toBe(200);
  expect(certs.mock.calls[0]?.[0]).toBe(`https://${team}/cdn-cgi/access/certs`);
});

test.each([
  ["another audience", { aud: ["other-app"] }],
  ["another issuer", { iss: "https://evil.cloudflareaccess.com" }],
  ["an expired token", { exp: 1 }],
])("%s is refused", async (_, change) => {
  serveCerts();
  expect(await status(await token(trusted, { ...claims, ...change }))).toBe(401);
});

test("a missing, malformed or wrongly signed token is refused", async () => {
  serveCerts();
  expect(await status()).toBe(401);
  expect(await status("not-a-token")).toBe(401);
  expect(await status(await token(other, claims))).toBe(401);
});

test("nothing is served while Access is not configured", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await status(await token(trusted, claims), env)).toBe(500);
});
