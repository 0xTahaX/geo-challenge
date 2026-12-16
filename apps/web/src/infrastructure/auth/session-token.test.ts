import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  SESSION_LIFETIME_SECONDS,
  SessionSecretError,
  verifySessionToken,
} from "./session-token";

const secret = "test-only-secret-with-at-least-32-bytes";
const now = 1_800_000_000;

describe("student session JWT", () => {
  it("signs and verifies the expected role, profile claim, issue and expiry times", async () => {
    const token = await createSessionToken("synthetic-profile", secret, now);
    const claims = await verifySessionToken(token, secret, now + 1);
    expect(claims).toMatchObject({
      pid: "synthetic-profile",
      role: "student",
      iat: now,
      exp: now + SESSION_LIFETIME_SECONDS,
    });
  });

  it("rejects expired tokens, wrong secrets, missing tokens and missing/short secrets", async () => {
    const token = await createSessionToken("synthetic-profile", secret, now);
    expect(
      await verifySessionToken(
        token,
        secret,
        now + SESSION_LIFETIME_SECONDS + 1,
      ),
    ).toBeNull();
    expect(
      await verifySessionToken(token, `${secret}-wrong`, now + 1),
    ).toBeNull();
    expect(await verifySessionToken(undefined, secret, now)).toBeNull();
    await expect(
      createSessionToken("p", undefined, now),
    ).rejects.toBeInstanceOf(SessionSecretError);
    await expect(createSessionToken("p", "short", now)).rejects.toBeInstanceOf(
      SessionSecretError,
    );
  });
});
