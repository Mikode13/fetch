import type { HttpResponseType } from '../contracts/http-request.js';
import { ParseError } from '../errors/parse-error.js';

export async function parseResponse<T>(
  response: Response,
  responseType?: HttpResponseType,
): Promise<T> {
  if (response.status === 204 || response.status === 205) {
    return undefined as unknown as T;
  }

  const contentTypeHeader = response.headers.get('content-type');
  const contentType = contentTypeHeader?.split(';')[0]?.trim().toLowerCase();

  const type = responseType ?? inferResponseType(contentType);

  try {
    switch (type) {
      case 'json':
        return parseJson(await response.text()) as T;
      case 'text': {
        const body = await response.text();
        return (body.length === 0 ? undefined : body) as unknown as T;
      }
      case 'blob': {
        const body = await response.blob();
        return (body.size === 0 ? undefined : body) as unknown as T;
      }
      default:
        return undefined as unknown as T;
    }
  } catch (error) {
    throw new ParseError('Failed to parse response body.', response, error);
  }
}

function parseJson(body: string): unknown {
  if (body.length === 0) {
    return undefined;
  }

  return JSON.parse(body);
}

function inferResponseType(contentType: string | undefined): HttpResponseType {
  if (!contentType) {
    return 'blob';
  }

  if (contentType === 'application/json' || contentType.endsWith('+json')) {
    return 'json';
  }

  if (contentType.startsWith('text/')) {
    return 'text';
  }

  return 'blob';
}
