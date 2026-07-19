export class HttpError<TError = unknown> extends Error {
  public readonly status: number;
  public readonly statusText: string;
  public readonly headers: Headers;
  public readonly raw: Response;
  public readonly data: TError | undefined;

  constructor(
    message: string,
    status: number,
    statusText: string,
    headers: Headers,
    raw: Response,
    data?: TError,
  ) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.statusText = statusText;
    this.headers = headers;
    this.raw = raw;
    this.data = data;
  }
}
