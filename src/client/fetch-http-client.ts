import type { HttpClient } from '../contracts/http-client.js';
import type { HttpInterceptor } from '../contracts/http-interceptor.js';
import type { HttpRequest, HttpRequestOptions } from '../contracts/http-request.js';
import type { HttpResponse } from '../contracts/http-response.js';
import { HttpError } from '../errors/http-error.js';
import { NetworkError } from '../errors/network-error.js';
import { TimeoutError } from '../errors/timeout-error.js';
import { buildUrl } from '../utils/build-url.js';
import { mergeHeaders } from '../utils/merge-headers.js';
import { parseResponse } from '../utils/parse-response.js';
import { composeInterceptors } from './compose-interceptors.js';
import { ImmutableHttpRequest } from './http-request.js';

export interface FetchHttpClientConfig {
  baseUrl?: string;
  headers?: HeadersInit;
  timeout?: number;
  interceptors?: readonly HttpInterceptor[];
  allowCrossOriginCredentials?: boolean;
  fetch?: typeof globalThis.fetch;
}

export class FetchHttpClient implements HttpClient {
  private readonly baseUrl?: string;
  private readonly defaultHeaders: Headers;
  private readonly defaultTimeout?: number;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly interceptors: readonly HttpInterceptor[];
  private readonly allowCrossOriginCredentials: boolean;

  constructor(config: FetchHttpClientConfig = {}) {
    const fetchImpl = config.fetch ?? (globalThis as { fetch?: typeof globalThis.fetch }).fetch;

    if (!fetchImpl) {
      throw new Error('Fetch API is not available. Provide a fetch implementation.');
    }

    this.baseUrl = config.baseUrl;
    this.defaultHeaders = new Headers(config.headers);
    this.defaultTimeout = config.timeout;
    this.fetchImpl = fetchImpl;
    this.interceptors = Object.freeze([...(config.interceptors ?? [])]);
    this.allowCrossOriginCredentials = config.allowCrossOriginCredentials ?? false;
  }

  public request<TResponse>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<TResponse>> {
    return this.executeRequest(path, options);
  }

  public get<TResponse>(
    path: string,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>> {
    return this.executeRequest(path, { ...options, method: 'GET' });
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- TBody enables explicit request-body inference for callers.
  public post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<TResponse>> {
    return this.executeRequest(path, { ...options, method: 'POST', body });
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- TBody enables explicit request-body inference for callers.
  public put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<TResponse>> {
    return this.executeRequest(path, { ...options, method: 'PUT', body });
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- TBody enables explicit request-body inference for callers.
  public patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<TResponse>> {
    return this.executeRequest(path, { ...options, method: 'PATCH', body });
  }

  public delete<TResponse>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<TResponse>> {
    return this.executeRequest(path, { ...options, method: 'DELETE' });
  }

  private async executeRequest<TResponse>(
    path: string,
    options: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>> {
    const request = new ImmutableHttpRequest({
      path,
      method: options.method ?? 'GET',
      headers: mergeHeaders(this.defaultHeaders, options.headers),
      query: options.query,
      body: options.body,
      signal: options.signal,
      timeout: options.timeout ?? this.defaultTimeout,
      credentials: options.credentials,
      responseType: options.responseType,
      metadata: options.metadata,
    });
    const pipeline = composeInterceptors(this.interceptors, (nextRequest) =>
      this.sendRequest(nextRequest),
    );

    return (await pipeline(request)) as HttpResponse<TResponse>;
  }

  private async sendRequest(request: HttpRequest): Promise<HttpResponse<unknown>> {
    const url = buildUrl(this.baseUrl, request.path, request.query);
    const headers = request.headers;
    const credentials = this.protectCrossOriginCredentials(url, headers, request.credentials);
    const body = this.prepareBody(headers, request.body);
    const { signal, cleanup, timedOut } = this.createTimeoutSignal(request.signal, request.timeout);

    const init: RequestInit = {
      method: request.method,
      headers,
      credentials,
      signal,
    };

    if (body !== undefined) {
      init.body = body;
    }

    let responseReceived = false;

    try {
      const response = await this.fetchImpl(url.toString(), init);
      responseReceived = true;

      if (!response.ok) {
        const errorData = await this.tryParseErrorBody(response);
        throw new HttpError(
          'Request failed with a non-success status code.',
          response.status,
          response.statusText,
          response.headers,
          response,
          errorData,
        );
      }

      const data = await parseResponse<unknown>(response, request.responseType);

      return {
        data,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        raw: response,
      };
    } catch (error) {
      if (signal.aborted) {
        if (timedOut()) {
          throw new TimeoutError();
        }

        throw request.signal?.reason ?? signal.reason ?? error;
      }

      if (!responseReceived && !isAbortError(error)) {
        throw new NetworkError('Network request failed.', error);
      }

      throw error;
    } finally {
      cleanup();
    }
  }

  private protectCrossOriginCredentials(
    url: URL,
    headers: Headers,
    credentials: RequestCredentials | undefined,
  ): RequestCredentials | undefined {
    if (
      this.allowCrossOriginCredentials ||
      (this.baseUrl !== undefined && new URL(this.baseUrl).origin === url.origin)
    ) {
      return credentials;
    }

    headers.delete('authorization');
    headers.delete('proxy-authorization');
    headers.delete('cookie');
    return undefined;
  }

  private prepareBody(headers: Headers, body: unknown): BodyInit | null | undefined {
    if (body === undefined) {
      return undefined;
    }

    if (body === null) {
      return null;
    }

    if (isNativeBody(body)) {
      return body as BodyInit;
    }

    if (typeof body === 'object') {
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json');
      }
      return JSON.stringify(body);
    }

    if (typeof body === 'string') {
      return body;
    }

    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- primitive body values use the platform's string conversion.
    return String(body);
  }

  private createTimeoutSignal(requestSignal: AbortSignal | undefined, timeout: number | undefined) {
    const controller = new AbortController();
    const cleanupTasks: (() => void)[] = [];
    let didTimeout = false;

    if (requestSignal) {
      if (requestSignal.aborted) {
        controller.abort(requestSignal.reason);
      } else {
        const onAbort = () => {
          controller.abort(requestSignal.reason);
        };
        requestSignal.addEventListener('abort', onAbort, { once: true });
        cleanupTasks.push(() => {
          requestSignal.removeEventListener('abort', onAbort);
        });
      }
    }

    if (timeout !== undefined) {
      const timer = setTimeout(() => {
        if (!controller.signal.aborted) {
          didTimeout = true;
          controller.abort();
        }
      }, timeout);

      cleanupTasks.push(() => {
        clearTimeout(timer);
      });
    }

    return {
      signal: controller.signal,
      cleanup: () => {
        cleanupTasks.forEach((task) => {
          task();
        });
      },
      timedOut: () => didTimeout,
    };
  }

  private async tryParseErrorBody(response: Response): Promise<unknown> {
    try {
      return await parseResponse<unknown>(response);
    } catch {
      return undefined;
    }
  }
}

function isNativeBody(value: unknown): boolean {
  if (value instanceof FormData) {
    return true;
  }

  if (value instanceof URLSearchParams) {
    return true;
  }

  if (value instanceof Blob) {
    return true;
  }

  if (value instanceof ArrayBuffer) {
    return true;
  }

  if (typeof ReadableStream !== 'undefined' && value instanceof ReadableStream) {
    return true;
  }

  return false;
}

function isAbortError(error: unknown): error is Error {
  return error instanceof Error && error.name === 'AbortError';
}
