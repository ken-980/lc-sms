// import { Prisma } from "@prisma/client";
// import { prisma } from "../../../shared/db/prisma";
// import { ApiError, HttpError } from "../../../shared/errors/http.errors";

import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError } from "../../../shared/errors/http.errors";

import {
  CreateStationInput,
  ListStationsQuery,
  UpdateStationInput,
} from "./station.schema";

export interface AuditActorMeta {
  actorId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string;
}

export async function listStations(query: ListStationsQuery) {
  const where: Prisma.StationWhereInput = {
    ...(query.regionId ? { regionId: query.regionId } : {}),
    ...(query.status
      ? { isActive: query.status === "ACTIVE" }
      : {}),
    ...(query.q
      ? {
          OR: [
            { code: { contains: query.q, mode: "insensitive" } },
            { name: { contains: query.q, mode: "insensitive" } },
            { town: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prisma.station.count({ where }),
    prisma.station.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ name: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        town: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        region: {
          select: {
            id: true,
            name: true,
            code: true,
            capital: true,
          },
        },
        _count: {
          select: {
            users: { where: { status: "ACTIVE", deletedAt: null } },
            departments: { where: { status: "ACTIVE" } },
          },
        },
      },
    }),
  ]);

  const data = rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    town: row.town,
    isActive: row.isActive,
    status: row.isActive ? "ACTIVE" : "INACTIVE",
    region: row.region,
    regionName: row.region?.name ?? null,
    regionCode: row.region?.code ?? null,
    activeUsersCount: row._count.users,
    activeDepartmentsCount: row._count.departments,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  return {
    data,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

/**
 * Retrieves station details and setup checklist inputs.
 *
 * @remarks
 * TODO: When ledger year, expected book-type, and SIV starting-number models are
 * added to Prisma, replace the `null` placeholders below with live queries.
 */
export async function getStationById(id: string) {
  const station = await prisma.station.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      town: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      region: {
        select: {
          id: true,
          name: true,
          code: true,
          capital: true,
        },
      },
      _count: {
        select: {
          departments: true,
          users: { where: { deletedAt: null } },
        },
      },
    },
  });

  if (!station) {
    throw HttpError.notFound(`Station ${id} was not found.`);
  }

  const seniorStorekeeper = await prisma.user.findFirst({
    where: {
      stationId: id,
      deletedAt: null,
      userRoles: {
        some: {
          status: "ACTIVE",
          role: { code: "SENIOR_STORE_KEEPER" },
        },
      },
    },
    select: { id: true },
  });

  return {
    id: station.id,
    code: station.code,
    name: station.name,
    town: station.town,
    isActive: station.isActive,
    status: station.isActive ? "ACTIVE" : "INACTIVE",
    region: station.region,
    counts: {
      departments: station._count.departments,
      staff: station._count.users,
    },
    checklist: {
      departmentsAssigned: station._count.departments,
      staffAssigned: station._count.users,
      seniorStorekeeperAssigned: Boolean(seniorStorekeeper),
      ledgerBooksCreated: null as number | null,
      ledgerYearOpen: null as boolean | null,
      sivStartingNumberSet: null as boolean | null,
    },
    createdAt: station.createdAt,
    updatedAt: station.updatedAt,
  };
}

export async function createStation(input: CreateStationInput) {
  const existing = await prisma.station.findUnique({
    where: { code: input.code },
    select: { id: true, code: true },
  });

  if (existing) {
    throw HttpError.conflict(
      `Station code ${existing.code} is already in use.`,
    );
  }

  const region = await prisma.region.findUnique({
    where: { id: input.regionId },
    select: { id: true, name: true, code: true, capital: true },
  });

  if (!region) {
    throw HttpError.badRequest("Referenced region does not exist.");
  }

  try {
    const created = await prisma.station.create({
      data: {
        code: input.code,
        name: input.name,
        regionId: input.regionId,
        town: input.town ?? null,
        isActive: input.status !== "INACTIVE",
      },
      select: {
        id: true,
        code: true,
        name: true,
        town: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        region: {
          select: { id: true, name: true, code: true, capital: true },
        },
      },
    });
    return {
      ...created,
      status: created.isActive ? ("ACTIVE" as const) : ("INACTIVE" as const),
    };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw HttpError.conflict(
        `Station code ${input.code} is already in use.`,
      );
    }
    throw err;
  }
}

export async function updateStation(id: string, input: UpdateStationInput) {
  const existing = await prisma.station.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      town: true,
      isActive: true,
      regionId: true,
      region: { select: { id: true, name: true, code: true, capital: true } },
    },
  });

  if (!existing) {
    throw HttpError.notFound(`Station ${id} was not found.`);
  }

  let nextRegion = existing.region;
  if (input.regionId && input.regionId !== existing.regionId) {
    const foundRegion = await prisma.region.findUnique({
      where: { id: input.regionId },
      select: { id: true, name: true, code: true, capital: true },
    });
    if (!foundRegion) {
      throw HttpError.badRequest("Referenced region does not exist.");
    }
    nextRegion = foundRegion;
  }

  const updated = await prisma.station.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.town !== undefined ? { town: input.town } : {}),
      ...(input.regionId !== undefined ? { regionId: input.regionId } : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      town: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      region: { select: { id: true, name: true, code: true, capital: true } },
    },
  });

  const regionChanged = existing.region?.id !== nextRegion?.id;

  return {
    before: {
      name: existing.name,
      town: existing.town,
      regionId: existing.region?.id ?? null,
      regionName: existing.region?.name ?? null,
    },
    after: {
      name: updated.name,
      town: updated.town,
      regionId: updated.region?.id ?? null,
      regionName: updated.region?.name ?? null,
    },
    regionChanged,
    station: {
      ...updated,
      status: updated.isActive ? "ACTIVE" : "INACTIVE",
    },
  };
}

export async function deactivateStation(id: string) {
  const station = await prisma.station.findUnique({
    where: { id },
    select: { id: true, code: true, isActive: true },
  });

  if (!station) {
    throw HttpError.notFound(`Station ${id} was not found.`);
  }

  const [activeUsers, activeDepartments] = await Promise.all([
    prisma.user.count({
      where: { stationId: id, status: "ACTIVE", deletedAt: null },
    }),
    prisma.department.count({
      where: { stationId: id, status: "ACTIVE" },
    }),
  ]);

  const openLedgerYears = await prisma.ledgerYear.count({
    where: { stationId: id, status: "OPEN" },
  });

  if (activeUsers > 0 || activeDepartments > 0 || openLedgerYears > 0) {
    throw HttpError.conflict(
      "Cannot deactivate station while active users, active departments, or open ledger years exist.",
      {
        details: {
          stationId: id,
          activeUsers,
          activeDepartments,
          openLedgerYears,
        },
      },
    );
  }

  const updated = await prisma.station.update({
    where: { id },
    data: { isActive: false },
    select: {
      id: true,
      code: true,
      name: true,
      town: true,
      isActive: true,
      region: { select: { id: true, name: true, code: true, capital: true } },
    },
  });

  return { ...updated, status: "INACTIVE" as const };
}

export async function reactivateStation(id: string) {
  const station = await prisma.station.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!station) {
    throw HttpError.notFound(`Station ${id} was not found.`);
  }

  const updated = await prisma.station.update({
    where: { id },
    data: { isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      town: true,
      isActive: true,
      region: { select: { id: true, name: true, code: true, capital: true } },
    },
  });

  return { ...updated, status: "ACTIVE" as const };
}
