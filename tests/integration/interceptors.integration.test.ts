import { describe, expect, it, vi } from 'vitest';
import { FetchHttpClient, NetworkError } from '../../src/index.js';
import type { HttpHandler, HttpInterceptor, HttpResponse } from '../../src/index.js';

function jsonResponse(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json' },
	});
}

function syntheticResponse(data: unknown): HttpResponse<unknown> {
	const raw = jsonResponse(data);
	return { data, status: raw.status, statusText: raw.statusText, headers: raw.headers, raw };
}

describe('FetchHttpClient interceptors', () => {
	it('runs interceptor before and after hooks in configured nesting order', async () => {
		const events: string[] = [];
		const interceptor = (name: string): HttpInterceptor => ({
			async intercept(request, next) {
				events.push(`${name}:before`);
				const response = await next(request);
				events.push(`${name}:after`);
				return response;
			},
		});
		const fetchMock = vi.fn(async () => {
			events.push('fetch');
			return jsonResponse({ ok: true });
		});
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock,
			interceptors: [interceptor('a'), interceptor('b'), interceptor('c')],
		});

		await client.get('/users');

		expect(events).toEqual([
			'a:before',
			'b:before',
			'c:before',
			'fetch',
			'c:after',
			'b:after',
			'a:after',
		]);
	});

	it('allows interceptors to modify the immutable request and returned response', async () => {
		const fetchMock = vi.fn(async () => jsonResponse({ source: 'transport' }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com/v1',
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						const response = await next(
							request
								.clone({ path: 'changed', query: { source: 'interceptor' } })
								.withHeader('X-Trace', 'yes'),
						);
						return { ...response, data: { ...(response.data as object), changed: true } };
					},
				},
			],
		});

		const response = await client.get<{ source: string; changed: boolean }>('/original');

		expect(fetchMock).toHaveBeenCalledWith(
			'https://api.example.com/v1/changed?source=interceptor',
			expect.objectContaining({
				// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- Vitest matcher placeholders are intentionally dynamic.
				headers: expect.any(Headers),
			}),
		);
		const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
		expect(new Headers(init.headers).get('x-trace')).toBe('yes');
		expect(response.data).toEqual({ source: 'transport', changed: true });
	});

	it('allows interceptors to catch transport errors', async () => {
		const fetchMock = vi.fn(async () => {
			throw new TypeError('offline');
		});
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						try {
							return await next(request);
						} catch (error) {
							expect(error).toBeInstanceOf(NetworkError);
							return syntheticResponse({ recovered: true });
						}
					},
				},
			],
		});

		await expect(client.get('/users')).resolves.toMatchObject({ data: { recovered: true } });
	});

	it('supports a bounded retry without re-entering upstream middleware', async () => {
		const events: string[] = [];
		let attempt = 0;
		const fetchMock = vi.fn(async () => {
			attempt += 1;
			events.push(`fetch:${String(attempt)}`);
			if (attempt === 1) {
				throw new TypeError('offline');
			}
			return jsonResponse({ attempt });
		});
		const retry: HttpInterceptor = {
			async intercept(request, next) {
				events.push('retry');
				try {
					return await next(request);
				} catch (error) {
					if (error instanceof NetworkError && request.metadata.retried !== true) {
						return next(request.withMetadata({ retried: true }));
					}
					throw error;
				}
			},
		};
		const downstream: HttpInterceptor = {
			async intercept(request, next) {
				events.push(`downstream:${request.metadata.retried === true ? 'true' : 'false'}`);
				return next(request);
			},
		};
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						events.push('upstream');
						return next(request);
					},
				},
				retry,
				downstream,
			],
		});

		await expect(client.get('/users')).resolves.toMatchObject({ data: { attempt: 2 } });

		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(events).toEqual([
			'upstream',
			'retry',
			'downstream:false',
			'fetch:1',
			'downstream:true',
			'fetch:2',
		]);
	});

	it('allows a synthetic response to short-circuit transport', async () => {
		const fetchMock = vi.fn(async () => jsonResponse({ unexpected: true }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock,
			interceptors: [
				{
					async intercept() {
						return syntheticResponse({ cached: true });
					},
				},
			],
		});

		await expect(client.get('/users')).resolves.toMatchObject({ data: { cached: true } });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('preserves metadata through clones without serializing it', async () => {
		let observedMetadata: Readonly<Record<string, unknown>> | undefined;
		const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
			expect(url).not.toContain('retryAttempt');
			expect(new Headers(init.headers).has('retryAttempt')).toBe(false);
			expect(init.body).toBeUndefined();
			return jsonResponse({ ok: true });
		});
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock as typeof globalThis.fetch,
			interceptors: [
				{
					async intercept(request, next) {
						observedMetadata = request.withMetadata({ retryAttempt: 1 }).metadata;
						return next(request.withMetadata({ retryAttempt: 1 }));
					},
				},
			],
		});

		await client.get('/users', { metadata: { requestId: 'abc' } });

		expect(observedMetadata).toEqual({ requestId: 'abc', retryAttempt: 1 });
	});

	it('preserves metadata when clone receives an explicit undefined value', async () => {
		const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						expect(request.clone({ metadata: undefined }).metadata).toEqual({ requestId: 'abc' });
						return next(request);
					},
				},
			],
		});

		await client.get('/users', { metadata: { requestId: 'abc' } });
	});

	it('retains headers when clone receives no changes', async () => {
		const fetchMock = vi.fn<typeof globalThis.fetch>(async () => jsonResponse({ ok: true }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			headers: { 'X-Default': 'default' },
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						return next(request.clone({}));
					},
				},
			],
		});

		await client.get('/users');

		const firstCall = fetchMock.mock.calls[0];
		if (!firstCall) throw new Error('Expected fetch to be called.');
		const requestInit = firstCall[1];
		if (!requestInit) throw new Error('Expected fetch request options.');
		expect(new Headers(requestInit.headers).get('x-default')).toBe('default');
	});

	it('clears headers for an explicit undefined clone value without changing the source', async () => {
		const fetchMock = vi.fn<typeof globalThis.fetch>(async () => jsonResponse({ ok: true }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			headers: { 'X-Default': 'default' },
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						expect(request.headers.get('x-default')).toBe('default');
						const clearedRequest = request.clone({ headers: undefined });
						expect(clearedRequest.headers.has('x-default')).toBe(false);
						expect(request.headers.get('x-default')).toBe('default');
						return next(clearedRequest);
					},
				},
			],
		});

		await client.get('/users');

		const firstCall = fetchMock.mock.calls[0];
		if (!firstCall) throw new Error('Expected fetch to be called.');
		const requestInit = firstCall[1];
		if (!requestInit) throw new Error('Expected fetch request options.');
		expect(new Headers(requestInit.headers).has('x-default')).toBe(false);
	});

	it('defensively isolates caller inputs and interceptor header access', async () => {
		const callerHeaders = new Headers({ 'X-Caller': 'before' });
		const callerMetadata: Record<string, unknown> = { attempt: 0 };
		let secondRead: Headers | undefined;
		const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			headers: { 'X-Default': 'default' },
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next: HttpHandler) {
						request.headers.set('X-Leak', 'no');
						secondRead = request.headers;
						expect(request.metadata).toEqual({ attempt: 0 });
						return next(request);
					},
				},
			],
		});

		const pending = client.get('/users', { headers: callerHeaders, metadata: callerMetadata });
		callerHeaders.set('X-Caller', 'after');
		callerMetadata.attempt = 1;
		await pending;

		expect(secondRead?.has('x-leak')).toBe(false);
		const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
		const sentHeaders = new Headers(init.headers);
		expect(sentHeaders.get('x-caller')).toBe('before');
		expect(sentHeaders.has('x-leak')).toBe(false);
	});

	it('freezes interceptor-facing requests so runtime mutation cannot alter transport', async () => {
		let requestWasFrozen = false;
		const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
		const client = new FetchHttpClient({
			baseUrl: 'https://api.example.com',
			fetch: fetchMock,
			interceptors: [
				{
					async intercept(request, next) {
						requestWasFrozen = Object.isFrozen(request);
						expect(Reflect.set(request, 'path', '/tampered')).toBe(false);
						return next(request);
					},
				},
			],
		});

		await client.get('/users');

		expect(requestWasFrozen).toBe(true);
		expect(fetchMock).toHaveBeenCalledWith('https://api.example.com/users', expect.any(Object));
	});
});
