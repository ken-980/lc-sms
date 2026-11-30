/**
 * @file Standard success-response helpers.
 *
 * Controllers must use these instead of calling `res.json` directly, so every
 * success body has the same shape:
 *  - single resource: `{ data }`
 *  - paginated list:  `{ data: [...], meta: { page, pageSize, total, totalPages } }`
 *
 * Error responses are NOT built here. Throw an `HttpError` and let the global
 * error handler respond.
 */
import type { Response } from "express";
import { z } from "zod";

/**
 * Success body for a single resource.
 * @template T
 * @typedef {{ data: T }} ApiSuccess
 */
export type ApiSuccess<T> = { data: T };

/**
 * Pagination details returned with every list.
 * @typedef {object} PaginationMeta
 * @property {number} page Current page, starting at 1.
 * @property {number} pageSize Items per page.
 * @property {number} total Total items across all pages.
 * @property {number} totalPages Total number of pages.
 */
export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

/**
 * Success body for a paginated list.
 * @template T
 * @typedef {{ data: T[], meta: PaginationMeta }} ApiList
 */
export type ApiList<T> = { data: T[]; meta: PaginationMeta };

/**
 * Validates the `?page=&pageSize=` query string. Defaults to page 1, 20 items,
 * with a maximum of 100 items per page.
 *
 * @example
 * const { page, pageSize } = paginationQuerySchema.parse(req.query);
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * Converts page/pageSize into Prisma `skip`/`take`.
 *
 * @param {{ page: number, pageSize: number }} pagination Parsed pagination query.
 * @returns {{ skip: number, take: number }}
 *
 * @example
 * const rows = await prisma.user.findMany({ ...toSkipTake({ page, pageSize }) });
 */
export function toSkipTake(pagination: { page: number; pageSize: number }): {
  skip: number;
  take: number;
} {
  return {
    skip: (pagination.page - 1) * pagination.pageSize,
    take: pagination.pageSize,
  };
}

/**
 * Sends `{ data }` with the given status.
 *
 * @template T
 * @param {Response} res Express response.
 * @param {T} data A DTO. Never pass a raw Prisma row (it may contain secrets).
 * @param {number} [status=200] HTTP status code.
 * @returns {void}
 */
export function sendOk<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ data } satisfies ApiSuccess<T>);
}

/**
 * Sends `201 { data }` for a newly created resource.
 *
 * @template T
 * @param {Response} res Express response.
 * @param {T} data The created resource as a DTO.
 * @returns {void}
 */
export function sendCreated<T>(res: Response, data: T): void {
  sendOk(res, data, 201);
}

/**
 * Sends `200 { data: [...], meta }` for a paginated list.
 *
 * @template T
 * @param {Response} res Express response.
 * @param {T[]} data The items on this page, as DTOs.
 * @param {{ page: number, pageSize: number, total: number }} meta Pagination
 * values. `totalPages` is calculated here.
 * @returns {void}
 *
 * @example
 * const [rows, total] = await Promise.all([
 *   prisma.user.findMany({ ...toSkipTake({ page, pageSize }) }),
 *   prisma.user.count(),
 * ]);
 * sendList(res, rows.map(toUserDto), { page, pageSize, total });
 */
export function sendList<T>(
  res: Response,
  data: T[],
  meta: { page: number; pageSize: number; total: number },
): void {
  res.status(200).json({
    data,
    meta: { ...meta, totalPages: Math.ceil(meta.total / meta.pageSize) },
  } satisfies ApiList<T>);
}

/**
 * Sends `204 No Content` with an empty body (e.g. logout).
 *
 * @param {Response} res Express response.
 * @returns {void}
 */
export function sendNoContent(res: Response): void {
  res.status(204).end();
}
