import type { HttpQuery, HttpQueryValue } from '../contracts/http-request.js';

export function serializeQuery(
  query: HttpQuery,
  searchParams = new URLSearchParams(),
): URLSearchParams {
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined) {
      return;
    }

    if (value === null) {
      searchParams.append(key, '');
      return;
    }

    if (Array.isArray(value)) {
      (value as readonly (string | number | boolean)[]).forEach((item) => {
        searchParams.append(key, serializeQueryValue(item));
      });
      return;
    }

    searchParams.append(key, serializeQueryValue(value));
  });

  return searchParams;
}

function serializeQueryValue(value: HttpQueryValue): string {
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  return String(value);
}
