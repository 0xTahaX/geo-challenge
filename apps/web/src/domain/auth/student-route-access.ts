export type StudentRouteDecision = "allow" | "redirect-login";

export function decideStudentRouteAccess(
  pathname: string,
  hasValidStudentSession: boolean,
): StudentRouteDecision {
  const protectedPath =
    pathname === "/home" ||
    pathname.startsWith("/home/") ||
    pathname === "/play" ||
    pathname.startsWith("/play/") ||
    pathname === "/demo" ||
    pathname.startsWith("/demo/") ||
    pathname === "/practice";
  return protectedPath && !hasValidStudentSession ? "redirect-login" : "allow";
}
