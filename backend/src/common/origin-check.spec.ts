import type { NextFunction, Request, Response } from 'express';
import { normalizeOrigin, originCheck } from './origin-check.js';

function run(method: string, origin: string | undefined, allowed = 'http://localhost:3000') {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const next = vi.fn();
  originCheck(allowed)(
    { method, headers: origin === undefined ? {} : { origin } } as unknown as Request,
    { status } as unknown as Response,
    next as NextFunction,
  );
  return { status, json, next };
}

describe('originCheck', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('blocks a %s from another origin (403)', (method) => {
    const r = run(method, 'https://evil.example');
    expect(r.status).toHaveBeenCalledWith(403);
    expect(r.next).not.toHaveBeenCalled();
  });

  it('blocks the opaque "null" origin and look-alike origins', () => {
    expect(run('POST', 'null').status).toHaveBeenCalledWith(403);
    expect(run('POST', 'http://localhost:3000.evil.example').status).toHaveBeenCalledWith(403);
    expect(run('POST', 'http://localhost:3001').status).toHaveBeenCalledWith(403);
    expect(run('POST', 'https://localhost:3000').status).toHaveBeenCalledWith(403);
  });

  it('allows the frontend origin, with or without a trailing slash in the setting', () => {
    expect(run('POST', 'http://localhost:3000').next).toHaveBeenCalled();
    expect(run('POST', 'http://localhost:3000', 'http://localhost:3000/').next).toHaveBeenCalled();
  });

  it('allows requests with no Origin header (not a browser cross-site request)', () => {
    expect(run('POST', undefined).next).toHaveBeenCalled();
  });

  it.each(['GET', 'HEAD', 'OPTIONS'])('does not check safe %s requests', (method) => {
    expect(run(method, 'https://evil.example').next).toHaveBeenCalled();
  });

  it('normalizes origins', () => {
    expect(normalizeOrigin('https://shop.example.com/')).toBe('https://shop.example.com');
    expect(normalizeOrigin('https://shop.example.com/some/path')).toBe('https://shop.example.com');
  });
});
