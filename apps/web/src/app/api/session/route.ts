import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/infrastructure/auth/session-token";
import { sessionCookieOptions } from "@/infrastructure/auth/session-cookie";

export const runtime = "nodejs";

const requestSchema = z.strictObject({
  profileId: z.string().min(1).max(128),
});

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success)
    return Response.json({ error: "invalid_request" }, { status: 400 });

  try {
    const token = await createSessionToken(
      parsed.data.profileId,
      process.env.SESSION_SECRET,
    );
    const response = NextResponse.json({ ok: true });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      sessionCookieOptions(process.env.NODE_ENV === "production"),
    );
    return response;
  } catch {
    return Response.json({ error: "session_unavailable" }, { status: 503 });
  }
}

export async function GET(): Promise<Response> {
  const cookieStore = await cookies();
  const session = await verifySessionToken(
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
    process.env.SESSION_SECRET,
  );
  if (!session)
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  return Response.json({ profileId: session.pid, role: session.role });
}

export async function DELETE(): Promise<Response> {
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(process.env.NODE_ENV === "production"),
    maxAge: 0,
  });
  return response;
}
