import type { HttpHandler, HttpInterceptor } from '../contracts/http-interceptor.js';

export function composeInterceptors(
  interceptors: readonly HttpInterceptor[],
  terminal: HttpHandler,
): HttpHandler {
  return interceptors.reduceRight<HttpHandler>(
    (next, interceptor) => (request) => interceptor.intercept(request, next),
    terminal,
  );
}
