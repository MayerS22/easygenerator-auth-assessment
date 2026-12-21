import { describe, expect, it } from 'vitest';
import { json, mockApi } from '../test/mockApi';
import { ApiError, apiRequest, getErrorMessage } from './api';

describe('apiRequest', () => {
  it('sends JSON with credentials and parses the response', async () => {
    const fetchMock = mockApi({ 'POST /echo': () => json(200, { ok: true }) });
    await expect(apiRequest('/echo', { method: 'POST', body: { a: 1 } })).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/echo',
      expect.objectContaining({
        credentials: 'include',
        body: '{"a":1}',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('refreshes the session once on 401 and retries the request', async () => {
    const fetchMock = mockApi({
      'GET /users/me': [() => json(401, { message: 'Unauthorized' }), () => json(200, { id: '1' })],
      'POST /auth/refresh': () => json(200, {}),
    });
    await expect(apiRequest('/users/me')).resolves.toEqual({ id: '1' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not loop when the refresh fails', async () => {
    const fetchMock = mockApi({
      'GET /users/me': () => json(401, { message: 'Unauthorized' }),
      'POST /auth/refresh': () => json(401, { message: 'Session expired' }),
    });
    await expect(apiRequest('/users/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shares a single refresh between concurrent 401 responses', async () => {
    let refreshCalls = 0;
    mockApi({
      'GET /a': [() => json(401), () => json(200, 'a')],
      'GET /b': [() => json(401), () => json(200, 'b')],
      'POST /auth/refresh': async () => {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, {});
      },
    });
    await expect(Promise.all([apiRequest('/a'), apiRequest('/b')])).resolves.toEqual(['a', 'b']);
    expect(refreshCalls).toBe(1);
  });

  it('exposes API validation messages on ApiError', async () => {
    mockApi({
      'POST /auth/signup': () =>
        json(400, { message: ['Email must be a valid email address', 'Name too short'] }),
    });
    const error = await apiRequest('/auth/signup', { method: 'POST', body: {} }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      message: 'Email must be a valid email address',
      details: ['Email must be a valid email address', 'Name too short'],
    });
  });

  it('turns network failures into a friendly ApiError', async () => {
    mockApi({ 'GET /x': () => Promise.reject(new TypeError('Failed to fetch')) });
    await expect(apiRequest('/x')).rejects.toMatchObject({ status: 0 });
  });

  it('returns undefined for 204 responses', async () => {
    mockApi({ 'POST /auth/logout': () => json(204) });
    await expect(apiRequest('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });
});

describe('getErrorMessage', () => {
  it('maps rate limiting and server errors to friendly text', () => {
    expect(getErrorMessage(new ApiError(429, 'ThrottlerException'))).toMatch(/Too many attempts/);
    expect(getErrorMessage(new ApiError(500, 'boom'))).toMatch(/on our side/);
    expect(getErrorMessage(new ApiError(401, 'Invalid email or password'))).toBe(
      'Invalid email or password',
    );
    expect(getErrorMessage(new Error('x'))).toMatch(/Something went wrong/);
  });
});
