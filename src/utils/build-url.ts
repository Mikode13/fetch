import type { HttpQuery } from '../contracts/http-request.js';
import { serializeQuery } from './serialize-query.js';

export function buildUrl(baseUrl: string | undefined, path: string, query?: HttpQuery): URL {
  if (isAbsoluteUrl(path)) {
    const url = new URL(path);
    appendQuery(url, query);
    return url;
  }

  if (!baseUrl) {
    throw new Error('Relative path requires a baseUrl.');
  }

  const url = new URL(baseUrl);

  if (path.startsWith('/')) {
    url.pathname = path;
  } else {
    url.pathname = joinPaths(url.pathname, path);
  }

  appendQuery(url, query);
  return url;
}

function isAbsoluteUrl(value: string): boolean {
  // Requires "scheme://" (not just a colon) so relative paths that merely
  // contain a colon (e.g. "orders:2024") are not mistaken for an absolute URL.
  return /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(value);
}

function joinPaths(basePath: string, relativePath: string): string {
  const trimmedBase = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;
  const trimmedRelative = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${trimmedBase}/${trimmedRelative}`;
}

function appendQuery(url: URL, query?: HttpQuery): void {
  if (!query) {
    return;
  }

  const searchParams = serializeQuery(query, new URLSearchParams(url.searchParams));
  url.search = searchParams.toString();
}
