/** Base URL of the NestJS API, e.g. http://localhost:4000/api */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request(path: string, init: RequestInit & { json?: unknown } = {}) {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      credentials: "include",
      headers: {
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }

  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = Array.isArray(body?.message) ? body.message.join(", ") : body?.message;
    throw new ApiError(res.status, message ?? "Something went wrong. Please try again.");
  }
  return body as { data: unknown; meta?: unknown } | null;
}

/**
 * Calls the backend and returns the `data` field of the response.
 * Cookies are sent with every request (`credentials: "include"`): the login token lives in an
 * httpOnly cookie that JavaScript cannot read, so there is nothing to attach by hand.
 */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const body = await request(path, init);
  return body?.data as T;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Like `api`, for list endpoints that also return pagination `meta`. */
export async function apiList<T>(path: string): Promise<{ items: T[]; meta: PageMeta }> {
  const body = await request(path);
  return { items: body?.data as T[], meta: body?.meta as PageMeta };
}
