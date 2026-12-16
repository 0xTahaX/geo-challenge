import { describe, expect, it } from "vitest";
import { decideStudentRouteAccess } from "./student-route-access";

describe("student route access decision", () => {
  it("redirects missing/invalid sessions from student routes only", () => {
    expect(decideStudentRouteAccess("/home", false)).toBe("redirect-login");
    expect(decideStudentRouteAccess("/home/progress", false)).toBe(
      "redirect-login",
    );
    expect(decideStudentRouteAccess("/play/level-clouds", false)).toBe(
      "redirect-login",
    );
    expect(decideStudentRouteAccess("/demo", false)).toBe("redirect-login");
    expect(decideStudentRouteAccess("/demo/play/level-clouds", false)).toBe(
      "redirect-login",
    );
    expect(decideStudentRouteAccess("/practice", false)).toBe("redirect-login");
    for (const route of [
      "/",
      "/login",
      "/profile/new",
      "/map",
      "/teacher/login",
    ]) {
      expect(decideStudentRouteAccess(route, false)).toBe("allow");
    }
  });

  it("allows a valid student session through protected routes", () => {
    expect(decideStudentRouteAccess("/home", true)).toBe("allow");
  });
});
