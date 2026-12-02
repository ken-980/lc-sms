import { z } from "zod";
import { USER_ROLE_CODES, type UserRoleCode } from "../auth/role.constants";

export const roleCodeSchema = z.enum(USER_ROLE_CODES);

export type RoleCodeInput = z.infer<typeof roleCodeSchema>;
