/**
 * @file Single source of truth for the staff ID format.
 *
 * Use `staffIdSchema` everywhere a staff ID is accepted (seed, user creation,
 * user update, imports) so IDs are validated the same way.
 *
 * Rules: letters and digits only, at least 10 characters. The value is only
 * trimmed. It is NOT converted to upper or lower case, so IDs are case-sensitive
 * and `AB12345678` and `ab12345678` are two different IDs.
 */
import { z } from "zod";

/** Shortest accepted staff ID. */
export const STAFF_ID_MIN_LENGTH = 10;

/** Longest accepted staff ID. Keep equal to the `staff_id` column length (VarChar). */
export const STAFF_ID_MAX_LENGTH = 20;

/**
 * Staff ID: letters and digits only, trimmed, case preserved.
 *
 * @example
 * staffIdSchema.parse(" LC00012345 "); // "LC00012345"
 * staffIdSchema.parse("lc00012345");   // "lc00012345" (a different ID from the one above)
 * staffIdSchema.parse("LC00012");      // throws: too short
 */
export const staffIdSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(`^[A-Za-z0-9]{${STAFF_ID_MIN_LENGTH},${STAFF_ID_MAX_LENGTH}}$`),
    `must be ${STAFF_ID_MIN_LENGTH} to ${STAFF_ID_MAX_LENGTH} letters or digits only`,
  );
