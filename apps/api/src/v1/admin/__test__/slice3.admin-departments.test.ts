import {
  createDepartmentSchema,
  updateDepartmentSchema,
} from "../departments/department.schema";
/**
 * @file Validation and policy checks for Slice 3 admin user & department schemas.
 */
import { describe, expect, it } from "vitest";

import {
  assignRolesSchema,
  createUserSchema,
  setUserStatusSchema,
} from "../users/admin.users.schema";

describe("Slice 3 admin & department schema checks", () => {
  it("normalizes department code to uppercase and validates payload", () => {
    const parsed = createDepartmentSchema.parse({
      code: "land-mgmt",
      name: "Land Management",
      shortName: "  Land Mgmt  ",
      description: "Core land records division",
    });
    expect(parsed.code).toBe("LAND-MGMT");
    expect(parsed.shortName).toBe("Land Mgmt");
    expect(parsed.description).toBe("Core land records division");
    expect(
      createDepartmentSchema.parse({
        code: "land-mgmt",
        name: "Land Management",
        shortName: null,
      }).shortName,
    ).toBeNull();
    expect(updateDepartmentSchema.parse({ shortName: "  LM  " }).shortName).toBe(
      "LM",
    );
    expect(updateDepartmentSchema.parse({ shortName: null }).shortName).toBeNull();
    expect(() => updateDepartmentSchema.parse({ shortName: " ".repeat(1) }))
      .toThrow();
    expect(() =>
      updateDepartmentSchema.parse({ shortName: "x".repeat(41) }),
    ).toThrow();
    expect(() =>
      updateDepartmentSchema.parse({ isActive: "yes" as unknown as boolean }),
    ).toThrow();
  });

  it("validates admin user creation, role assignment, and status transitions", () => {
    const created = createUserSchema.parse({
      username: "jmensah",
      email: "jmensah@lc.gov.gh",
      fullName: "Kwame Mensah",
      phone: "0244555666",
      temporaryPassword: "Strong#Password99",
    });
    expect(created.phone).toBe("+233244555666");

    expect(() => assignRolesSchema.parse({ roleCodes: [] })).toThrow();
    expect(setUserStatusSchema.parse({ status: "SUSPENDED" }).status).toBe(
      "SUSPENDED",
    );
  });
});
