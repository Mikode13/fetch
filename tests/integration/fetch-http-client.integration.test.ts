import { describe, expect, it, vi } from 'vitest';
import { FetchHttpClient, NetworkError, ParseError, TimeoutError } from '../../src/index.js';

describe('FetchHttpClient', () => {
  it('resolves relative paths against a baseUrl when the path is relative', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com/v1',
      fetch: fetchMock,
    });
    const response = await client.get<{ success: boolean }>('users');

    expect(response.data).toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.com/v1/users', expect.any(Object));
    expect(response.status).toBe(200);
  });

  it('serializes plain objects as JSON and sets content-type when missing', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(JSON.stringify({ id: 1 }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });
    const response = await client.post<{ id: number }, { name: string }>('/users', {
      name: 'alice',
    });

    expect(response.data).toEqual({ id: 1 });
    const firstCall = fetchMock.mock.calls[0];
    if (!firstCall) throw new Error('Expected fetch to be called.');
    const requestInit = firstCall[1];
    if (!requestInit) throw new Error('Expected fetch request options.');
    const requestHeaders = new Headers(requestInit.headers);
    expect(requestHeaders.get('content-type')).toBe('application/json');
    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({ method: 'POST' });
  });

  it('throws HttpError for non-success responses and preserves parsed error data', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'INVALID' }), {
          status: 400,
          statusText: 'Bad Request',
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    await expect(client.get('/bad')).rejects.toEqual(
      expect.objectContaining({
        name: 'HttpError',
        status: 400,
        statusText: 'Bad Request',
        data: { code: 'INVALID' },
      }),
    );
  });

  it('sends put, patch, and delete with the correct HTTP method', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(
      async () => new Response(null, { status: 204 }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    await client.put('/x', { a: 1 });
    await client.patch('/x', { a: 1 });
    await client.delete('/x');

    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({ method: 'PUT' });
    expect((fetchMock.mock.calls[1] as unknown[])[1]).toMatchObject({ method: 'PATCH' });
    expect((fetchMock.mock.calls[2] as unknown[])[1]).toMatchObject({ method: 'DELETE' });
  });

  it('overrides a default header with a per-request header while keeping the rest', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(
      async () => new Response(null, { status: 204 }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      headers: { 'X-App': 'default', 'X-Common': 'base' },
      fetch: fetchMock,
    });

    await client.get('/x', { headers: { 'X-App': 'override' } });

    const firstCall = fetchMock.mock.calls[0];
    if (!firstCall) throw new Error('Expected fetch to be called.');
    const requestInit = firstCall[1];
    if (!requestInit) throw new Error('Expected fetch request options.');
    const requestHeaders = new Headers(requestInit.headers);
    expect(requestHeaders.get('x-app')).toBe('override');
    expect(requestHeaders.get('x-common')).toBe('base');
  });

  it('passes native body types through without JSON serialization or a content-type header', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });
    const form = new FormData();
    form.append('file', 'content');

    await client.post('/upload', form);

    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init.body).toBe(form);
    expect(new Headers(init.headers).has('content-type')).toBe(false);
  });

  it('returns undefined data for an empty 204 response', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    const response = await client.delete('/x');

    expect(response.data).toBeUndefined();
    expect(response.status).toBe(204);
  });

  it('returns undefined for an empty JSON response and a 205 response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 205 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });

    await expect(client.get('/empty-json')).resolves.toMatchObject({ data: undefined });
    await expect(client.get('/reset-content')).resolves.toMatchObject({ data: undefined });
  });

  it('returns undefined for empty text and binary response bodies', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('', { status: 200, headers: { 'Content-Type': 'text/plain' } }),
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });

    await expect(client.get('/empty-text')).resolves.toMatchObject({ data: undefined });
    await expect(client.get('/empty-binary')).resolves.toMatchObject({ data: undefined });
  });

  it('honors an explicit responseType override instead of sniffing content-type', async () => {
    const fetchMock = vi.fn(async () => new Response('plain text body', { status: 200 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    const response = await client.get<string>('/x', { responseType: 'text' });

    expect(response.data).toBe('plain text body');
  });

  it('parses structured JSON suffixes and falls back to Blob for binary content', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ title: 'Invalid' }), {
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });

    await expect(client.get('/problem')).resolves.toMatchObject({ data: { title: 'Invalid' } });
    const binary = await client.get<Blob>('/binary');
    expect(binary.data).toBeInstanceOf(Blob);
    expect(binary.data.size).toBe(3);
  });

  it('throws ParseError when the body cannot be parsed as declared', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response('not json', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    await expect(client.get('/x')).rejects.toBeInstanceOf(ParseError);
  });

  it('wraps a non-abort fetch rejection as a NetworkError', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    await expect(client.get('/x')).rejects.toBeInstanceOf(NetworkError);
  });

  it('rejects with TimeoutError when the configured timeout elapses', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(
      (_: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const error = new Error('The operation was aborted.');
            error.name = 'AbortError';
            reject(error);
          });
        }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      timeout: 50,
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    });

    const pending = expect(client.get('/slow')).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(50);
    await pending;

    vi.useRealTimers();
  });

  it('rejects with the original AbortError, not TimeoutError, on manual cancellation', async () => {
    const fetchMock = vi.fn(
      (_: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const error = new Error('The operation was aborted.');
            error.name = 'AbortError';
            reject(error);
          });
        }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    });
    const controller = new AbortController();

    const pending = expect(
      client.get('/slow', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await pending;
  });

  it('preserves a caller-provided custom abort reason', async () => {
    const fetchMock = vi.fn(
      (_: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const reason: unknown = init.signal?.reason;
            reject(reason instanceof Error ? reason : new Error('aborted'));
          });
        }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    });
    const controller = new AbortController();
    const reason = new Error('user cancelled');

    const pending = expect(client.get('/slow', { signal: controller.signal })).rejects.toBe(reason);
    controller.abort(reason);
    await pending;
  });

  it('does not reclassify caller cancellation when the timeout elapses later', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(
      () =>
        new Promise((_resolve, reject) => {
          setTimeout(() => {
            reject(new Error('transport settled late'));
          }, 100);
        }),
    );
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      timeout: 50,
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    });
    const controller = new AbortController();
    const reason = new Error('user cancelled');

    const pending = expect(client.get('/slow', { signal: controller.signal })).rejects.toBe(reason);
    controller.abort(reason);
    await vi.advanceTimersByTimeAsync(100);
    await pending;

    vi.useRealTimers();
  });

  it('applies the timeout while the response body is being consumed', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(async (_: string, init: RequestInit) => {
      const body = new ReadableStream({
        start(controller) {
          init.signal?.addEventListener('abort', () => {
            controller.error(init.signal?.reason);
          });
        },
      });
      return new Response(body, { headers: { 'Content-Type': 'application/json' } });
    });
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      timeout: 50,
      fetch: fetchMock as typeof globalThis.fetch,
    });

    const pending = expect(client.get('/slow-body')).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(50);
    await pending;

    vi.useRealTimers();
  });

  it('passes credentials through for requests to the configured origin', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com/v1',
      fetch: fetchMock,
    });

    await client.get('/users', { credentials: 'include' });

    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({ credentials: 'include' });
  });

  it('removes sensitive headers and credentials from cross-origin absolute URLs by default', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      headers: {
        Authorization: 'Bearer secret',
        Cookie: 'session=secret',
        'X-App': 'safe',
      },
      fetch: fetchMock,
    });

    await client.get('https://uploads.example.net/file', {
      headers: { 'Proxy-Authorization': 'Basic secret' },
      credentials: 'include',
    });

    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.has('authorization')).toBe(false);
    expect(headers.has('proxy-authorization')).toBe(false);
    expect(headers.has('cookie')).toBe(false);
    expect(headers.get('x-app')).toBe('safe');
    expect(init.credentials).toBeUndefined();
  });

  it('allows cross-origin credentials only through explicit client opt-in', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      headers: { Authorization: 'Bearer secret' },
      allowCrossOriginCredentials: true,
      fetch: fetchMock,
    });

    await client.get('https://uploads.example.net/file', { credentials: 'include' });

    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer secret');
    expect(init.credentials).toBe('include');
  });

  it('requires credential opt-in when an absolute-URL client has no trusted baseUrl', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      headers: { Authorization: 'Bearer secret' },
      fetch: fetchMock,
    });

    await client.get('https://api.example.com/users', { credentials: 'include' });

    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(new Headers(init.headers).has('authorization')).toBe(false);
    expect(init.credentials).toBeUndefined();
  });

  it.each([401, 404, 500])('preserves HTTP status %s in HttpError', async (status) => {
    const fetchMock = vi.fn(async () => new Response('failure', { status }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock,
    });

    await expect(client.get('/failure')).rejects.toMatchObject({ name: 'HttpError', status });
  });
});
