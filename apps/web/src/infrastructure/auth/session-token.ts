import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";

export const SESSION_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
export const SESSION_COOKIE_NAME = "gc_session";

export interface StudentSession {
  pid: string;
  role: "student";
  iat: number;
  exp: number;
}

const sessionClaimsSchema = z.object({
  pid: z.string().min(1).max(128),
  role: z.literal("student"),
  iat: z.number().int(),
  exp: z.number().int(),
});

export class SessionSecretError extends Error {
  constructor() {
    super("SESSION_SECRET must contain at least 32 UTF-8 bytes.");
    this.name = "SessionSecretError";
  }
}

function secretKey(secret: string | undefined): Uint8Array {
  if (typeof secret !== "string") throw new SessionSecretError();
  const bytes = new TextEncoder().encode(secret);
  if (bytes.byteLength < 32) throw new SessionSecretError();
  return bytes;
}

export async function createSessionToken(
  profileId: string,
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const pid = z.string().min(1).max(128).parse(profileId);
  const key = secretKey(secret);
  return new SignJWT({ pid, role: "student" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + SESSION_LIFETIME_SECONDS)
    .sign(key);
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<StudentSession | null> {
  if (!token) return null;
  try {
    const key = secretKey(secret);
    const { payload, protectedHeader } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      currentDate: new Date(nowSeconds * 1000),
    });
    if (protectedHeader.alg !== "HS256") return null;
    const parsed = sessionClaimsSchema.safeParse(payload);
    if (!parsed.success) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
