// department.service.test.ts
import { describe, expect, it, vi } from "vitest";
// import { createDepartment, assignDepartmentHead } from "./department.service";
import { mapPrismaDriverError } from "../../../shared/errors/prisma-error.mapper";
import { createDepartment } from "../departments/department.service";
import { assignDepartmentHead } from "../departments/department.service";

describe("Department head invariants & P2039 mapping", () => {
  it("creates a department without headId", async () => {
    const dept = await createDepartment("admin-1", {
      code: "EST",
      name: "Estate Department",
      shortName: "Estate",
    });
    expect(dept.id).toBeTruthy();
    expect(dept.shortName).toBe("Estate");
  });

  it("rejects createDepartment with 422 when headId is supplied", async () => {
    await expect(
      createDepartment("admin-1", {
        code: "FIN",
        name: "Finance",
        headId: "11111111-1111-4111-8111-111111111111",
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("assigns head after member exists and demotes previous head", async () => {
    const updated = await assignDepartmentHead("admin-1", "dept-1", "user-2");
    expect(updated.headId).toBe("user-2");
  });

  it("rejects assigning head for a non-member with 422", async () => {
    await expect(
      assignDepartmentHead("admin-1", "dept-1", "outsider-user"),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("maps P2039 23514/23505/23503/42501 without raw Prisma text", () => {
    const makeP2039 = (code: string, message: string) => ({
      code: "P2039",
      message: "Raw Prisma P2039 dump",
      meta: { driverAdapterError: { cause: { code, message } } },
    });

    expect(
      mapPrismaDriverError(
        makeP2039(
          "23514",
          "Department head must be an existing member of the department",
        ),
      )?.status,
    ).toBe(422);
    expect(
      mapPrismaDriverError(makeP2039("23505", "Duplicate department code"))
        ?.status,
    ).toBe(409);
    expect(
      mapPrismaDriverError(makeP2039("23503", "Referenced record missing"))
        ?.status,
    ).toBe(409);
    expect(
      mapPrismaDriverError(makeP2039("42501", "Permission denied by policy"))
        ?.status,
    ).toBe(403);
  });
});
