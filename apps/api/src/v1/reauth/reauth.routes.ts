/**
 * @file Express router for re-authentication endpoint (`POST /auth/reauthenticate`).
 */
import { Router } from "express";
import { authenticate } from "../../shared/middleware/authenticate";
import { reauthSchema, reauthenticateSession } from "./reauth.service";
import { HttpError } from "../../shared/errors/http.errors";

const router = Router();

router.post("/reauthenticate", authenticate, async (req, res, next) => {
  try {
    if (!req.user || !req.user.sessionId) {
      throw HttpError.unauthorized();
    }

    const validation = reauthSchema.safeParse(req.body);
    if (!validation.success) {
      throw HttpError.badRequest(
        "Invalid re-authentication payload",
        validation.error.format(),
      );
    }

    const result = await reauthenticateSession(
      req.user.id,
      req.user.sessionId,
      validation.data,
      req.ip,
    );

    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
