export class ParseError extends Error {
  public readonly response: Response;
  public readonly cause?: unknown;

  constructor(message: string, response: Response, cause?: unknown) {
    super(message);
    this.name = 'ParseError';
    this.response = response;
    this.cause = cause;
  }
}
