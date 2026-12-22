import { prisma } from "../../../lib/prisma";

export interface RegionDto {
  id: string;
  name: string;
  code: string;
  capital: string | null;
}

export async function listRegions(): Promise<RegionDto[]> {
  return prisma.region.findMany({
    select: {
      id: true,
      name: true,
      code: true,
      capital: true,
    },
    orderBy: {
      name: "asc",
    },
  });
}
