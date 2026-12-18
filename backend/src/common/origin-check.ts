import type { NextFunction, Request, Response } from 'express';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** "http://localhost:3000/" and "http://localhost:3000" are the same origin. */
export function normalizeOrigin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

/**
 * CSRF defence in depth. The auth cookie is SameSite=Lax, which already stops other sites from
 * sending it on POST requests. If a deployment has to use SameSite=None (frontend and API on
 * different sites) that protection is gone, so state-changing requests that arrive from a browser
 * must come from the frontend origin.
 *
 * Browsers always attach `Origin` to cross-site POST/PUT/PATCH/DELETE requests. A request without
 * `Origin` (curl, server-to-server, tests) cannot be a cross-site browser request, and carries no
 * browser cookie it did not already own, so it is allowed. Safe methods (GET/HEAD/OPTIONS) never
 * change data and are not checked.
 */
export function originCheck(allowedOrigin: string) {
  const allowed = normalizeOrigin(allowedOrigin);
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    if (
      UNSAFE_METHODS.has(req.method) &&
      origin !== undefined &&
      normalizeOrigin(origin) !== allowed
    ) {
      res.status(403).json({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Cross-site request blocked',
      });
      return;
    }
    next();
  };
}
