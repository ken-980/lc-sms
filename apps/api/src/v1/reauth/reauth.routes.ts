/**
 * @file Express router for re-authentication endpoint (`POST /auth/reauthenticate`).
 */
import { Router } from "express";
import { loadSession } from "../../shared/middleware/authenticate";
import { reauthSchema, reauthenticateSession } from "./reauth.service";
import { HttpError } from "../../shared/errors/http.errors";

const reauthRouter = Router();

reauthRouter.post("/reauthenticate", loadSession, async (req, res, next) => {
  try {
    if (!req.user || !req.user.sessionId || !req.sessionToken) {
      throw HttpError.unauthorized();
    }

    const validation = reauthSchema.safeParse(req.body);
    if (!validation.success) {
      throw HttpError.badRequest(
        "Invalid re-authentication payload",
        validation.error.format(),
      );
    }

    const result = await reauthenticateSession({
      userId: req.user.id,
      sessionToken: req.sessionToken,
      sessionRef: req.user.sessionId,
      input: validation.data,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      requestId: req.requestId,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default reauthRouter;
