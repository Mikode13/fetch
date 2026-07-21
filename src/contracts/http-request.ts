export type HttpQueryValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly (string | number | boolean)[];

export type HttpQuery = Readonly<Record<string, HttpQueryValue>>;

export type HttpResponseType = 'json' | 'text' | 'blob';

/**
 * The immutable request passed through interceptor middleware.
 *
 * Accessors that expose mutable platform values return defensive copies.
 */
export interface HttpRequest {
  readonly path: string;
  readonly method: string;
  readonly headers: Headers;
  readonly query?: HttpQuery;
  readonly body: unknown;
  readonly signal?: AbortSignal;
  readonly timeout?: number;
  readonly credentials?: RequestCredentials;
  readonly responseType?: HttpResponseType;
  readonly metadata: Readonly<Record<string, unknown>>;

  clone(changes?: HttpRequestChanges): HttpRequest;
  withHeader(name: string, value: string): HttpRequest;
  withMetadata(entries: Readonly<Record<string, unknown>>): HttpRequest;
}

/** Changes applied when cloning an interceptor request. */
export interface HttpRequestChanges {
  path?: string;
  method?: string;
  headers?: HeadersInit;
  query?: HttpQuery;
  body?: unknown;
  signal?: AbortSignal;
  timeout?: number;
  credentials?: RequestCredentials;
  responseType?: HttpResponseType;
  metadata?: Readonly<Record<string, unknown>>;
}

export interface HttpRequestOptions {
  method?: string;
  headers?: HeadersInit;
  query?: HttpQuery;
  body?: unknown;
  signal?: AbortSignal;
  timeout?: number;
  credentials?: RequestCredentials;
  responseType?: HttpResponseType;
  metadata?: Readonly<Record<string, unknown>>;
}
