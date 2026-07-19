export interface HttpResponse<TData> {
  readonly data: TData;
  readonly status: number;
  readonly statusText: string;
  readonly headers: Headers;
  readonly raw: Response;
}
