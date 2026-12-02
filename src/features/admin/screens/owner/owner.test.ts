import { describe, expect, it } from "vitest";
import { visibleNavGroups } from "../../components/admin-nav";
import { buildAuditListInput } from "./audit-view";
import { flagSourceLabel } from "./flags-view";

describe("admin owner screens helpers", () => {
  it("builds audit list filters and ignores invalid UUIDs or non-integer row ids", () => {
    expect(
      buildAuditListInput({
        from: "2026-11-01",
        to: "2026-11-20",
        actorId: "not-a-uuid",
        action: "staff.revoke",
        targetId: "user-2",
        result: "ok",
        idFilter: "42",
      }),
    ).toEqual({
      from: "2026-11-01",
      to: "2026-11-20",
      action: "staff.revoke",
      targetId: "user-2",
      result: "ok",
      id: 42,
    });
  });

  it("formats flag value sources cleanly", () => {
    expect(flagSourceLabel("global_config")).toBe("Global Config");
    expect(flagSourceLabel("env_override")).toBe("FEATURE_FLAGS_OVERRIDE");
    expect(flagSourceLabel("default")).toBe("Safe default");
  });

  it("shows Owner navigation links only to super_admin", () => {
    expect(visibleNavGroups("staff").some((g) => g.key === "owner")).toBe(false);
    const ownerGroup = visibleNavGroups("super_admin").find((g) => g.key === "owner");
    expect(ownerGroup?.items.map((i) => i.href)).toEqual([
      "/admin/staff",
      "/admin/audit",
      "/admin/payments",
      "/admin/flags",
    ]);
  });
});
