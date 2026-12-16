import { NextResponse, type NextRequest } from "next/server";
import { decideStudentRouteAccess } from "@/domain/auth/student-route-access";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/infrastructure/auth/session-token";

export async function proxy(request: NextRequest) {
  const session = await verifySessionToken(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
    process.env.SESSION_SECRET,
  );
  const decision = decideStudentRouteAccess(
    request.nextUrl.pathname,
    session?.role === "student",
  );
  if (decision === "redirect-login") {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/home/:path*", "/play/:path*"],
};
