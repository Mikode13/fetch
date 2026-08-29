export class NetworkError extends Error {
  public override readonly cause?: unknown;

  constructor(message = 'Network request failed.', cause?: unknown) {
    super(message);
    this.name = 'NetworkError';
    this.cause = cause;
  }
}
