import type { HttpRequestOptions } from './http-request.js';
import type { HttpResponse } from './http-response.js';

export interface HttpClient {
  request<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  get<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- TBody enables explicit request-body inference for callers.
  post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- TBody enables explicit request-body inference for callers.
  put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- TBody enables explicit request-body inference for callers.
  patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  delete<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;
}
