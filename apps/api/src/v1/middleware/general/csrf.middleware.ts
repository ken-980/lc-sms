import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

// Endpoint to issue / refresh the CSRF token
export const getCsrfToken = (req: Request, res: Response) => {
  let token = req.cookies['csrf-token'];
  if (!token) {
    token = crypto.randomBytes(32).toString('hex');
    res.cookie('csrf-token', token, {
      httpOnly: false, // Must be readable by frontend JS to attach to headers
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
    });
  }
  res.json({ csrfToken: token });
};

// Middleware to validate CSRF token on mutating requests
export const verifyCsrfToken = (req: Request, res: Response, next: NextFunction) => {
  // Skip check for safe methods
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const cookieToken = req.cookies['csrf-token'];
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ message: 'Invalid or missing CSRF token' });
  }

  next();
};