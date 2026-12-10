import {
  createDepartmentSchema,
  updateDepartmentSchema,
} from "./../department/department.schema";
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
      description: "Core land records division",
    });
    expect(parsed.code).toBe("LAND-MGMT");
    expect(parsed.description).toBe("Core land records division");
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
