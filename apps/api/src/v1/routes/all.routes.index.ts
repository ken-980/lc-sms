/**
 * @file Defines the API v1 Express router and mounts all v1 route groups.
 *
 * CSRF and session middleware apply to v1 routes after the CSRF token endpoint.
 * @module v1/routes/all
 */

import { Router } from "express";
import adminRoutes from "../admin/admin.routes.index";
import departmentRoutes from "../departments/department.routes.index";
import {
  getCsrfToken,
  verifyCsrfToken,
} from "../middleware/general/csrf.middleware";
import storesRoutesIndex from "../stores/stores.routes.index";
import { loadSession } from "../../shared/middleware/load.session";
import procurementRoutsIndex from "../procurement/procurement.routes.index.";
import notificationRouter from "../notification/notification.routes";
import accountRouter from "../account/account.routes";
import reauthRouter from "../reauth/reauth.routes";

/**
 * Express router for the complete API v1 route tree.
 *
 * @constant
 * @type {import("express").Router}
 */
const v1Router = Router();

/**
 * Serves a CSRF token to clients.
 *
 * @route GET /v1/csrf
 */
v1Router.get("/csrf", getCsrfToken);

/**
 * Verifies CSRF tokens for requests handled by subsequent v1 routes.
 */
v1Router.use(verifyCsrfToken);

/**
 * Loads the authenticated session for subsequent v1 routes.
 */
v1Router.use(loadSession);

/**
 * Mounts administrative routes.
 *
 * @route /v1/admin/*
 */
v1Router.use("/admin", adminRoutes);

/**
 * Mounts department routes.
 *
 * @route /v1/department/*
 */
v1Router.use("/department", departmentRoutes);

/**
 * Mounts notification routes.
 *
 * @route /v1/notifications/*
 */
v1Router.use("/notifications", notificationRouter);

/**
 * Mounts procurement routes.
 *
 * @route /v1/procurement/*
 */
v1Router.use("/procurement", procurementRoutsIndex);

/**
 * Mounts stores routes.
 *
 * Stores are also organized as a department in the application.
 *
 * @route /v1/stores/*
 */
v1Router.use("/stores", storesRoutesIndex);

/**
 * Mounts account-management routes.
 *
 * @route /v1/account/*
 */
v1Router.use("/account", accountRouter);

/**
 * Mounts re-authentication routes.
 *
 * @route /v1/reauth/*
 */
v1Router.use("/reauth", reauthRouter);

/**
 * API v1 router exported for mounting by the application server.
 *
 * @type {import("express").Router}
 */
export default v1Router;
