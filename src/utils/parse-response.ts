import { HttpResponseType } from '../contracts/http-request.js';
import { ParseError } from '../errors/parse-error.js';

export async function parseResponse<T>(
  response: Response,
  responseType?: HttpResponseType,
): Promise<T> {
  if (response.status === 204) {
    return undefined as unknown as T;
  }

  const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();

  const type = responseType ?? inferResponseType(contentType);

  try {
    switch (type) {
      case 'json':
        return (await response.json()) as T;
      case 'text':
        return (await response.text()) as unknown as T;
      case 'blob':
        return (await response.blob()) as unknown as T;
      default:
        return undefined as unknown as T;
    }
  } catch (error) {
    throw new ParseError('Failed to parse response body.', response, error);
  }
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
