import type {
	HttpQuery,
	HttpQueryValue,
	HttpRequest,
	HttpRequestChanges,
	HttpResponseType,
} from '../contracts/http-request.js';

interface HttpRequestValues {
	path: string;
	method: string;
	headers: HeadersInit;
	query?: HttpQuery;
	body: unknown;
	signal?: AbortSignal;
	timeout?: number;
	credentials?: RequestCredentials;
	responseType?: HttpResponseType;
	metadata?: Readonly<Record<string, unknown>>;
}

export class ImmutableHttpRequest implements HttpRequest {
	public readonly path: string;
	public readonly method: string;
	public readonly body: unknown;
	public readonly signal?: AbortSignal;
	public readonly timeout?: number;
	public readonly credentials?: RequestCredentials;
	public readonly responseType?: HttpResponseType;

	private readonly storedHeaders: Headers;
	private readonly storedQuery?: HttpQuery;
	private readonly storedMetadata: Readonly<Record<string, unknown>>;

	public constructor(values: HttpRequestValues) {
		this.path = values.path;
		this.method = values.method;
		this.body = values.body;
		this.signal = values.signal;
		this.timeout = values.timeout;
		this.credentials = values.credentials;
		this.responseType = values.responseType;
		this.storedHeaders = new Headers(values.headers);
		this.storedQuery = cloneQuery(values.query);
		this.storedMetadata = cloneMetadata(values.metadata);
		Object.freeze(this);
	}

	public get headers(): Headers {
		return new Headers(this.storedHeaders);
	}

	public get query(): HttpQuery | undefined {
		return this.storedQuery;
	}

	public get metadata(): Readonly<Record<string, unknown>> {
		return this.storedMetadata;
	}

	public clone(changes: HttpRequestChanges = {}): HttpRequest {
		return new ImmutableHttpRequest({
			// eslint-disable-next-line @typescript-eslint/non-nullable-type-assertion-style -- `hasOwn` intentionally distinguishes omitted values from explicit undefined clone values.
			path: hasOwn(changes, 'path') ? (changes.path as string) : this.path,
			// eslint-disable-next-line @typescript-eslint/non-nullable-type-assertion-style -- `hasOwn` intentionally distinguishes omitted values from explicit undefined clone values.
			method: hasOwn(changes, 'method') ? (changes.method as string) : this.method,
			// eslint-disable-next-line @typescript-eslint/non-nullable-type-assertion-style -- an own undefined headers value intentionally clears inherited headers through `Headers`.
			headers: hasOwn(changes, 'headers') ? (changes.headers as HeadersInit) : this.storedHeaders,
			query: hasOwn(changes, 'query') ? changes.query : this.storedQuery,
			body: hasOwn(changes, 'body') ? changes.body : this.body,
			signal: hasOwn(changes, 'signal') ? changes.signal : this.signal,
			timeout: hasOwn(changes, 'timeout') ? changes.timeout : this.timeout,
			credentials: hasOwn(changes, 'credentials') ? changes.credentials : this.credentials,
			responseType: hasOwn(changes, 'responseType') ? changes.responseType : this.responseType,
			metadata: changes.metadata ?? this.storedMetadata,
		});
	}

	public withHeader(name: string, value: string): HttpRequest {
		const headers = this.headers;
		headers.set(name, value);
		return this.clone({ headers });
	}

	public withMetadata(entries: Readonly<Record<string, unknown>>): HttpRequest {
		return this.clone({ metadata: { ...this.storedMetadata, ...entries } });
	}
}

function cloneQuery(query: HttpQuery | undefined): HttpQuery | undefined {
	if (!query) {
		return undefined;
	}

	const result: Record<string, HttpQueryValue> = {};
	for (const [key, value] of Object.entries(query)) {
		if (Array.isArray(value)) {
			const items = value as readonly (string | number | boolean)[];
			result[key] = Object.freeze([...items]);
		} else {
			result[key] = value;
		}
	}
	return Object.freeze(result);
}

function cloneMetadata(
	metadata: Readonly<Record<string, unknown>> | undefined,
): Readonly<Record<string, unknown>> {
	return Object.freeze({ ...(metadata ?? {}) });
}

function hasOwn(object: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(object, key);
}
