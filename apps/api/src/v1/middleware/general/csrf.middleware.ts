import { Request, Response, NextFunction } from "express";
import crypto from "crypto";

export const getCsrfToken = (req: Request, res: Response) => {
  let token = req.cookies?.["csrf-token"];

  if (!token) {
    token = crypto.randomBytes(32).toString("hex");
    res.cookie("csrf-token", token, {
      httpOnly: false, // Frontend JS reads this to attach X-CSRF-Token
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax", // Use 'lax' in local dev if frontend/backend run on different ports
    });
  }

  res.json({ csrfToken: token });
};

export const verifyCsrfToken = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }

  const cookieToken = req.cookies?.["csrf-token"];
  const headerToken = req.headers["x-csrf-token"];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ message: "Invalid or missing CSRF token" });
  }

  next();
};
