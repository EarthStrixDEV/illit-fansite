import { describe, expect, it } from "vitest";
import { hasRole } from "@/lib/roles";

describe("hasRole", () => {
  it("lets admins and editors in as editors, and only admins in as admins", () => {
    expect(hasRole({ role: "admin", isBanned: false }, "editor")).toBe(true);
    expect(hasRole({ role: "editor", isBanned: false }, "editor")).toBe(true);
    expect(hasRole({ role: "editor", isBanned: false }, "admin")).toBe(false);
    expect(hasRole({ role: "admin", isBanned: false }, "admin")).toBe(true);
  });

  it("keeps fans out", () => {
    expect(hasRole({ role: "fan", isBanned: false }, "editor")).toBe(false);
  });

  it("keeps banned users out whatever their role", () => {
    expect(hasRole({ role: "admin", isBanned: true }, "editor")).toBe(false);
  });
});
