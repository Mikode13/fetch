export type HttpQueryValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly (string | number | boolean)[];

export type HttpQuery = Readonly<Record<string, HttpQueryValue>>;

export type HttpResponseType = 'json' | 'text' | 'blob';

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
