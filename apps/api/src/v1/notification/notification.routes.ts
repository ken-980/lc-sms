/**
 * @file Express router for in-app notification endpoints.
 */
import { Router } from "express";
import { authenticate } from "../../shared/middleware/authenticate";
import {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
} from "./notification.service";
import { HttpError } from "../../shared/errors/http.errors";

const notificationRouter = Router();

notificationRouter.use(authenticate);

/**
 * GET /api/v1/notifications
 * Query params: page, limit, unreadOnly ("true" | "false")
 */
notificationRouter.get("/", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);
    const unreadOnly = req.query.unreadOnly === "true";

    const result = await getUserNotifications(
      req.user.id,
      page,
      limit,
      unreadOnly,
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/notifications/unread-count
 */
notificationRouter.get("/unread-count", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const result = await getUnreadCount(req.user.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/v1/notifications/:id/read
 */
notificationRouter.patch("/:id/read", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const updated = await markAsRead(req.user.id, req.params.id);
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/v1/notifications/mark-all-read
 */
notificationRouter.patch("/mark-all-read", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const result = await markAllAsRead(req.user.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default notificationRouter;
