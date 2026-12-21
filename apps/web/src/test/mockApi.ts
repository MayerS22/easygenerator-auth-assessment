import { vi } from 'vitest';

type Handler = (init: RequestInit) => Response | Promise<Response>;

export const json = (status: number, body?: unknown): Response =>
  new Response(body === undefined || status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * Replaces global fetch with a tiny in-memory API keyed by "METHOD /path".
 * Handlers can be arrays to return a different response on each call.
 */
export function mockApi(handlers: Record<string, Handler | Handler[]>) {
  const calls: Record<string, number> = {};
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input.toString();
    const key = `${init.method ?? 'GET'} ${url.replace(/^\/api/, '')}`;
    const handler = handlers[key];
    if (!handler) return json(404, { message: `No mock for ${key}` });
    const index = calls[key] ?? 0;
    calls[key] = index + 1;
    const h = Array.isArray(handler) ? handler[Math.min(index, handler.length - 1)] : handler;
    return h(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export const requestBody = (init: RequestInit | undefined): unknown =>
  JSON.parse((init?.body as string | undefined) ?? 'null');

export const testUser = {
  id: '665f1c2e8b3e4a0012345678',
  email: 'jane@example.com',
  name: 'Jane Doe',
  createdAt: '2026-01-01T00:00:00.000Z',
};
