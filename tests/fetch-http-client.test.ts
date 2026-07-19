import { describe, expect, it, vi } from 'vitest';
import { FetchHttpClient, NetworkError, ParseError, TimeoutError } from '../src/index';

describe('FetchHttpClient', () => {
  it('resolves relative paths against a baseUrl when the path is relative', async () => {
    const fetchMock = vi.fn(
      async (_, init) =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com/v1',
      fetch: fetchMock as typeof globalThis.fetch,
    });
    const response = await client.get<{ success: boolean }>('users');

    expect(response.data).toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.com/v1/users', expect.any(Object));
    expect(response.status).toBe(200);
  });

  it('serializes plain objects as JSON and sets content-type when missing', async () => {
    const fetchMock = vi.fn(
      async (_, init) =>
        new Response(JSON.stringify({ id: 1 }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });
    const response = await client.post<{ id: number }, { name: string }>('/users', {
      name: 'alice',
    });

    expect(response.data).toEqual({ id: 1 });
    const requestHeaders = new Headers(
      (fetchMock.mock.calls[0] as unknown[])[1]?.headers as HeadersInit,
    );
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
      fetch: fetchMock as typeof globalThis.fetch,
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
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });

    await client.put('/x', { a: 1 });
    await client.patch('/x', { a: 1 });
    await client.delete('/x');

    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({ method: 'PUT' });
    expect((fetchMock.mock.calls[1] as unknown[])[1]).toMatchObject({ method: 'PATCH' });
    expect((fetchMock.mock.calls[2] as unknown[])[1]).toMatchObject({ method: 'DELETE' });
  });

  it('overrides a default header with a per-request header while keeping the rest', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      headers: { 'X-App': 'default', 'X-Common': 'base' },
      fetch: fetchMock as typeof globalThis.fetch,
    });

    await client.get('/x', { headers: { 'X-App': 'override' } });

    const requestHeaders = new Headers(
      (fetchMock.mock.calls[0] as unknown[])[1]?.headers as HeadersInit,
    );
    expect(requestHeaders.get('x-app')).toBe('override');
    expect(requestHeaders.get('x-common')).toBe('base');
  });

  it('passes native body types through without JSON serialization or a content-type header', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });
    const form = new FormData();
    form.append('file', 'content');

    await client.post('/upload', form);

    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init.body).toBe(form);
    expect(new Headers(init.headers as HeadersInit).has('content-type')).toBe(false);
  });

  it('returns undefined data for an empty 204 response', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });

    const response = await client.delete('/x');

    expect(response.data).toBeUndefined();
    expect(response.status).toBe(204);
  });

  it('honors an explicit responseType override instead of sniffing content-type', async () => {
    const fetchMock = vi.fn(async () => new Response('plain text body', { status: 200 }));
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
    });

    const response = await client.get<string>('/x', { responseType: 'text' });

    expect(response.data).toBe('plain text body');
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
      fetch: fetchMock as typeof globalThis.fetch,
    });

    await expect(client.get('/x')).rejects.toBeInstanceOf(ParseError);
  });

  it('wraps a non-abort fetch rejection as a NetworkError', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const client = new FetchHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchMock as typeof globalThis.fetch,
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

    const pending = expect(client.get('/slow', { signal: controller.signal })).rejects.toMatchObject(
      { name: 'AbortError' },
    );
    controller.abort();
    await pending;
  });
});
