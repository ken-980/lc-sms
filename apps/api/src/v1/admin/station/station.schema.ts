import { z } from "zod";

export const STATION_CODE_REGEX = /^[A-Z0-9]{2,16}$/;

export const stationStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);

export const townSchema = z
  .string()
  .trim()
  .max(100, "Town must be at most 100 characters.")
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional();

export const listStationsQuerySchema = z.object({
  q: z.string().trim().optional(),
  regionId: z.string().uuid().optional(),
  status: stationStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const createStationSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .pipe(
      z
        .string()
        .regex(
          STATION_CODE_REGEX,
          "Station code must be 2 to 16 uppercase letters or digits.",
        ),
    ),
  name: z
    .string()
    .trim()
    .min(2, "Station name must be at least 2 characters.")
    .max(120, "Station name must be at most 120 characters."),
  regionId: z.string().uuid("regionId must be a valid UUID."),
  town: townSchema,
  // Ignored if absent so DB default applies; only ACTIVE or INACTIVE allowed on create.
  status: stationStatusSchema.optional(),
});

// Intentionally omits `code` and does NOT use `.strict()` so any incoming `code`
// property is silently stripped rather than throwing a 400 validation error.
export const updateStationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Station name must be at least 2 characters.")
    .max(120, "Station name must be at most 120 characters.")
    .optional(),
  regionId: z.string().uuid("regionId must be a valid UUID.").optional(),
  town: townSchema,
});

export const stationIdParamSchema = z.object({
  id: z.string().uuid("Invalid station ID."),
});

export type ListStationsQuery = z.infer<typeof listStationsQuerySchema>;
export type CreateStationInput = z.infer<typeof createStationSchema>;
export type UpdateStationInput = z.infer<typeof updateStationSchema>;
