import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';

const JWT_SECRET = process.env.JWT_SECRET || 'bwc_enterprise_super_secret_jwt_booking_key_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

export interface JwtUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtUserPayload;
    }
  }
}

export function signToken(payload: JwtUserPayload): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): JwtUserPayload {
  return jwt.verify(token, JWT_SECRET) as JwtUserPayload;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      req.user = verifyToken(authHeader.slice(7).trim());
    } catch {
      // ignore invalid optional token
    }
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden. Required role: ${allowedRoles.join(' or ')}. Your role: ${req.user.role}.`,
      });
      return;
    }
    next();
  };
}

/**
 * Multi-tenant guard ensuring the authenticated user owns the Venue, is SUPER_ADMIN,
 * or is an active Staff member assigned to the Venue.
 */
export async function requireVenueAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const venueId = (req.params.venueId ||
      req.params.id ||
      req.body?.venueId ||
      req.query?.venueId) as string | undefined;
    if (!venueId) {
      res.status(400).json({ error: 'Missing venueId for multi-tenant access validation.' });
      return;
    }

    if (req.user.role === 'SUPER_ADMIN') {
      next();
      return;
    }

    const venue = await prisma.venue.findUnique({
      where: { id: venueId },
      select: { id: true, ownerId: true },
    });

    if (!venue) {
      res.status(404).json({ error: 'Venue not found.' });
      return;
    }

    if (venue.ownerId === req.user.userId) {
      next();
      return;
    }

    if (req.user.role === 'STAFF') {
      const staffRecord = await prisma.staff.findFirst({
        where: { venueId, userId: req.user.userId, isActive: true },
      });
      if (staffRecord) {
        next();
        return;
      }
    }

    res
      .status(403)
      .json({ error: 'Multi-tenant access denied: You do not own or manage this venue.' });
  } catch (err) {
    console.error('requireVenueAccess error:', err);
    res.status(500).json({ error: 'Failed to verify venue access.' });
  }
}

export const tenantMiddleware = requireVenueAccess;

