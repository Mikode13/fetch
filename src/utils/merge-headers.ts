export function mergeHeaders(baseHeaders?: HeadersInit, requestHeaders?: HeadersInit): Headers {
  const result = new Headers(baseHeaders);

  if (!requestHeaders) {
    return result;
  }

  const override = new Headers(requestHeaders);
  override.forEach((value, key) => {
    result.set(key, value);
  });

  return result;
}
