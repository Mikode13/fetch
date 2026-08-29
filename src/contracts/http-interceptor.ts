import type { HttpRequest } from './http-request.js';
import type { HttpResponse } from './http-response.js';

export type HttpHandler = (request: HttpRequest) => Promise<HttpResponse<unknown>>;

export interface HttpInterceptor {
  intercept(request: HttpRequest, next: HttpHandler): Promise<HttpResponse<unknown>>;
}
