import { describe, expect, it } from "vitest";
import { sessionCookieOptions } from "./session-cookie";
import { SESSION_LIFETIME_SECONDS } from "./session-token";

describe("session cookie policy", () => {
  it("sets required flags and production-only Secure", () => {
    expect(sessionCookieOptions(false)).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_LIFETIME_SECONDS,
    });
    expect(sessionCookieOptions(true)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 604800,
    });
  });
});
