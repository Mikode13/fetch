import { HttpRequestOptions } from './http-request.js';
import { HttpResponse } from './http-response.js';

export interface HttpClient {
  request<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  get<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  delete<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;
}
