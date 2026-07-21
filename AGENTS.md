# AGENTS.md

## Project purpose

This repository contains a small, framework-agnostic HTTP client built on top of the native `fetch` API.

The project is designed primarily for applications that follow ports and adapters / hexagonal architecture. Its public contracts must allow consuming applications to depend on abstractions instead of depending directly on `fetch`, Axios, a specific backend, or a frontend framework.

The client must support multiple independently configured backend clients. Domain-specific API services and adapters should receive an `HttpClient` instance and make relative requests without knowing the backend's absolute URL.

Example:

```ts
const usersClient = new FetchHttpClient({
  baseUrl: 'https://users.example.com/api',
});

const billingClient = new FetchHttpClient({
  baseUrl: 'https://billing.example.com/api',
});

const usersApi = new UsersApi(usersClient);
const billingApi = new BillingApi(billingClient);
```

A service should only use relative paths:

```ts
await this.httpClient.get<UserDto>(`/users/${userId}`);
```

It must not know or construct the backend origin.

---

## Core architectural direction

Follow dependency inversion:

```text
Application or domain adapter
          |
          v
      HttpClient port
          |
          v
   FetchHttpClient adapter
          |
          v
      Native fetch
```

The central abstraction is the `HttpClient` port.

The native `fetch` implementation is an outbound adapter.

Business concepts such as users, orders, authentication, token refresh, analytics, or repositories do not belong in this package.

---

## Repository scope

This repository is responsible for:

- HTTP client contracts.
- A `fetch`-based implementation.
- Relative URL resolution against a configured `baseUrl`.
- Request and response types.
- Query parameter serialization.
- Header composition.
- JSON request serialization.
- Response parsing.
- Consistent HTTP and network errors.
- Request cancellation.
- Request timeouts.
- A generic interceptor pipeline.
- Testability through dependency injection.
- Browser and modern Node.js compatibility.

This repository is not responsible for:

- Domain-specific API services.
- Authentication policies.
- Token storage.
- Token refresh rules.
- Login or logout behavior.
- React hooks or framework integration.
- Server-state caching.
- Request deduplication.
- Automatic background refetching.
- Global application state.
- Dependency injection containers.
- Service locators.
- Dates or temporal utilities.
- WebSockets or Server-Sent Events.
- An ORM or backend SDK.
- Business DTOs or domain models.

A dependency injection container may be created later as a separate project. Do not add one here.

---

## Design principles

### 1. Interface first

Public behavior must be defined through explicit TypeScript contracts before being tied to `fetch`.

Prefer:

```ts
export interface HttpClient {
  request<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  get<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;
}
```

Do not expose `fetch` as the main application-facing abstraction.

### 2. One client instance per backend configuration

Each `FetchHttpClient` instance owns its own:

- `baseUrl`.
- Default headers.
- Timeout.
- Interceptors.
- Fetch implementation.
- Future transport policies.

Do not create a mandatory global singleton.

Do not store backend configuration in global mutable state.

### 3. Relative requests

Services consuming `HttpClient` should normally use relative paths.

```ts
httpClient.get('/users');
```

The client is responsible for resolving the path against its configured `baseUrl`.

Absolute URLs may be supported deliberately, but their behavior must be documented and tested.

### 4. Framework agnostic

The core package must not depend on:

- React.
- Vue.
- Angular.
- Next.js.
- NestJS.
- Browser-only global state libraries.

### 5. No domain knowledge

The package must not know what a token, user, order, session, tenant, or account is.

It may expose generic mechanisms that a consuming project can use to implement those concepts.

### 6. Prefer explicit behavior over magic

Avoid decorators, runtime metadata, implicit global registration, and hidden mutation.

Public APIs should remain small and predictable.

### 7. Preserve native platform semantics where useful

The library wraps `fetch`; it should not obscure the platform unnecessarily.

Types such as these may be reused when appropriate:

- `Headers`.
- `HeadersInit`.
- `AbortSignal`.
- `RequestCredentials`.
- `RequestCache`.
- `RequestMode`.

Only add custom abstractions where they provide meaningful consistency or architectural decoupling.

---

## Proposed public API

The exact API may evolve, but changes must preserve the architectural direction.

### HttpClient

```ts
export interface HttpClient {
  request<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  get<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;

  post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<TResponse>>;

  delete<TResponse>(path: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;
}
```

All convenience methods should delegate to one internal request pipeline. Do not implement duplicated HTTP behavior separately in every method.

### Client configuration

```ts
export interface FetchHttpClientConfig {
  baseUrl?: string;
  headers?: HeadersInit;
  timeout?: number;
  interceptors?: readonly HttpInterceptor[];
  fetch?: typeof globalThis.fetch;
}
```

Injecting `fetch` is required for testability and compatibility.

The implementation should default to `globalThis.fetch` only when no implementation is provided.

### Request options

```ts
export interface HttpRequestOptions {
  headers?: HeadersInit;
  query?: HttpQuery;
  signal?: AbortSignal;
  timeout?: number;
  credentials?: RequestCredentials;
  responseType?: HttpResponseType;
  metadata?: Readonly<Record<string, unknown>>;
}
```

Do not add arbitrary options without a concrete use case and tests.

### Response

```ts
export interface HttpResponse<TData> {
  readonly data: TData;
  readonly status: number;
  readonly statusText: string;
  readonly headers: Headers;
  readonly raw: Response;
}
```

The parsed response should be available through `data`.

The native response may remain available through `raw` for advanced use cases.

### Errors

At minimum, distinguish these situations:

```text
HttpError     -> A response was received with a non-success status.
NetworkError  -> The request could not obtain a response.
TimeoutError  -> The configured timeout elapsed.
ParseError    -> The response body could not be parsed as expected.
```

Cancellation initiated by the caller must remain distinguishable from a timeout.

Never reduce every failure to a generic `Error`.

---

## Interceptor model

The package must provide a generic interceptor pipeline.

It must not implement authentication logic itself.

Recommended contract:

```ts
export interface HttpInterceptor {
  intercept(request: HttpRequest, next: HttpHandler): Promise<HttpResponse<unknown>>;
}

export type HttpHandler = (request: HttpRequest) => Promise<HttpResponse<unknown>>;
```

A generic alternative with carefully designed type parameters is acceptable, but avoid a type system so complex that normal interceptors become difficult to write.

### Interceptor capabilities

An interceptor may:

- Inspect a request.
- Return a modified request.
- Add headers.
- Measure request duration.
- Log requests and responses.
- Catch transport or HTTP errors.
- Retry a request.
- Return a synthetic response.
- Add tracing information.
- Coordinate token refresh in the consuming application.

### Authentication remains external

The consuming project may implement:

```ts
class AuthInterceptor implements HttpInterceptor {
  constructor(
    private readonly tokenStore: TokenStore,
    private readonly tokenRefresher: TokenRefresher,
  ) {}

  async intercept(request: HttpRequest, next: HttpHandler): Promise<HttpResponse<unknown>> {
    // Application-specific authentication behavior.
  }
}
```

The HTTP package must not define:

- How tokens are stored.
- Whether a `401` should trigger refresh.
- Which endpoint refreshes a token.
- Whether the session should be cleared.
- Whether a failed refresh redirects the user.
- Which requests should be authenticated.

### Interceptor execution order

Interceptors execute as an ordered middleware chain.

For:

```ts
[authInterceptor, loggingInterceptor, retryInterceptor];
```

The conceptual order is:

```text
auth before
  logging before
    retry before
      fetch
    retry after
  logging after
auth after
```

The order must be deterministic, documented, and tested.

### Request immutability

Prefer immutable request objects inside the interceptor pipeline.

Prefer:

```ts
const nextRequest = request.withHeader('Authorization', `Bearer ${token}`);
```

Avoid mutating shared request state in place.

If helper methods such as `withHeader` are not implemented initially, clone all mutable native structures before modification.

### Retry-loop protection

The package should permit request metadata so consuming interceptors can prevent infinite retry loops:

```ts
metadata: {
  authenticationRetried: true,
}
```

Metadata is transport-adjacent context. It must never be serialized automatically into headers, query parameters, or request bodies.

---

## URL behavior

URL composition is security-sensitive and must be centralized.

Required cases:

```text
baseUrl: https://api.example.com
path:    /users
result:  https://api.example.com/users
```

```text
baseUrl: https://api.example.com/
path:    users
result:  https://api.example.com/users
```

Define and test the behavior of base paths:

```text
baseUrl: https://api.example.com/v1/
path:    users
```

Do not rely on casual string concatenation.

Use the platform `URL` API where possible, but account for the fact that leading slashes can replace an existing base path.

The chosen behavior must be explicit and documented.

---

## Query parameters

Support common primitive values:

```ts
export type HttpQueryValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly (string | number | boolean)[];

export type HttpQuery = Readonly<Record<string, HttpQueryValue>>;
```

Recommended behavior:

- Omit `undefined`.
- Define whether `null` is omitted or serialized as an empty value.
- Serialize booleans as `true` and `false`.
- Serialize arrays as repeated keys.

Example:

```ts
{
  page: 2,
  active: true,
  roles: ["admin", "editor"],
}
```

Result:

```text
?page=2&active=true&roles=admin&roles=editor
```

Do not introduce nested-object query serialization in the first version.

---

## Request body behavior

Convenience methods may accept a body directly:

```ts
httpClient.post<UserDto, CreateUserDto>('/users', input);
```

Default behavior for plain objects:

- Serialize as JSON.
- Add `Content-Type: application/json` when not already set.
- Do not overwrite an explicit content type.

Native body values must remain supported where practical:

- `FormData`.
- `Blob`.
- `ArrayBuffer`.
- `URLSearchParams`.
- String bodies.

Do not JSON-stringify native body types.

---

## Response parsing

Initial automatic parsing rules:

```text
204 or empty body      -> undefined
application/json       -> JSON
text/*                 -> string
explicit responseType  -> requested parser
other content          -> Blob or raw Response, according to the documented API
```

A response body must not be consumed more than once.

Parse the error body before constructing an `HttpError` so consumers can inspect backend error details.

Do not assume every successful response contains JSON.

---

## Timeout and cancellation

Use `AbortController` and `AbortSignal`.

The client must support:

- A default timeout per client.
- A timeout override per request.
- A caller-provided abort signal.
- Composition of timeout and caller cancellation.
- Cleanup of timers and listeners.

Timeout and manual cancellation are semantically different and should produce distinguishable outcomes.

Do not leak timers or event listeners.

---

## Suggested source layout

Start small. Split files only when responsibilities become clear.

Initial layout:

```text
src/
├── client/
│   ├── fetch-http-client.ts
│   └── request-pipeline.ts
├── contracts/
│   ├── http-client.ts
│   ├── http-interceptor.ts
│   ├── http-request.ts
│   └── http-response.ts
├── errors/
│   ├── http-error.ts
│   ├── network-error.ts
│   ├── timeout-error.ts
│   └── parse-error.ts
├── utils/
│   ├── build-url.ts
│   ├── compose-interceptors.ts
│   ├── merge-headers.ts
│   ├── parse-response.ts
│   └── serialize-query.ts
└── index.ts
```

Avoid creating many layers or abstract base classes before they are needed.

---

## Development phases

### Phase 1: HTTP core

Implement only:

- `HttpClient`.
- `HttpResponse`.
- `HttpError`.
- `FetchHttpClient`.
- `baseUrl`.
- Relative paths.
- `request`.
- `get`.
- `post`.
- JSON serialization.
- JSON parsing.
- Injected `fetch`.
- Unit tests.

Completion example:

```ts
const client = new FetchHttpClient({
  baseUrl: 'https://api.example.com',
});

const response = await client.get<UserDto>('/users/1');
```

### Phase 2: complete transport behavior

Add:

- `put`.
- `patch`.
- `delete`.
- Query parameters.
- Header merging.
- Empty responses.
- Text and binary responses.
- Network errors.
- Parse errors.
- Timeout.
- Cancellation.

### Phase 3: interceptors

Add:

- `HttpInterceptor`.
- `HttpHandler`.
- Ordered middleware composition.
- Immutable request transformation.
- Request metadata.
- Retry support initiated by interceptors.
- Execution-order tests.
- Error-path tests.

### Phase 4: examples

Create a separate example application or examples directory showing:

- Two clients with different `baseUrl` values.
- Two API services using relative paths.
- An authentication interceptor defined outside the package.
- A single-flight token refresher defined outside the package.
- A public authentication client without the authentication interceptor.
- Dependency injection through constructors.

Do not move example-specific authentication classes into the production package.

### Phase 5: release readiness

Before `1.0.0`:

- Document the public API.
- Export only intended public symbols.
- Add API usage examples.
- Confirm browser and modern Node.js behavior.
- Produce ESM output.
- Publish TypeScript declarations.
- Add a changelog.
- Define supported runtime versions.
- Verify package side effects.
- Avoid unnecessary production dependencies.

---

## Testing expectations

Use unit tests for deterministic behavior and integration tests for real HTTP semantics where useful.

At minimum, test:

### URL resolution

- Base URL without trailing slash.
- Base URL with trailing slash.
- Relative path without leading slash.
- Relative path with leading slash.
- Base URL containing a path.
- Existing query parameters.
- Encoded path values where relevant.

### Requests

- Correct HTTP method.
- Default headers.
- Per-request headers.
- Header overrides.
- JSON body serialization.
- Native body preservation.
- Query serialization.
- Injected `fetch` usage.

### Responses

- JSON success.
- Text success.
- Empty `204`.
- Custom response type.
- Response headers.
- Raw response preservation.

### Errors

- `400`.
- `401`.
- `404`.
- `500`.
- Parsed backend error body.
- Network failure.
- Parse failure.
- Timeout.
- Manual cancellation.

### Interceptors

- Deterministic execution order.
- Request modification.
- Response modification.
- Error interception.
- Retrying a request.
- Returning a synthetic response.
- Metadata preservation.
- No infinite recursion caused by the pipeline itself.

Do not use real production backends in tests.

Inject a fake `fetch` for focused unit tests.

Use a request-interception tool such as MSW only for tests where HTTP-level integration behavior adds value.

---

## Code quality rules

- Use strict TypeScript.
- Avoid `any`; use `unknown` and narrow it.
- Keep the public API intentionally small.
- Prefer composition over inheritance.
- Avoid abstract classes unless they remove proven duplication.
- Do not expose internal helpers from the package root.
- Do not mutate caller-owned headers, options, metadata, or body objects.
- Preserve error causes where the runtime supports them.
- Write explicit names; avoid vague types such as `Config`, `Data`, or `Handler` without context.
- Add comments only when they explain a non-obvious decision.
- Do not duplicate request behavior across HTTP verb methods.
- Validate required runtime dependencies, such as the availability of `fetch`, with clear errors.
- Avoid premature optimizations.
- Avoid dependencies that can be replaced with small, well-tested platform-based code.

---

## Public API stability

Treat exported symbols as commitments.

Before exporting a symbol:

- Confirm that consuming applications need it.
- Confirm that its name is precise.
- Confirm that its responsibility belongs to this package.
- Add tests.
- Add documentation.

Internal code should remain internal until a real use case requires exposure.

Breaking public API changes must be deliberate and documented.

---

## Security considerations

- Never log authorization headers by default.
- Never log request or response bodies by default.
- Do not silently forward credentials to unrelated origins.
- Define behavior when an absolute URL differs from the configured origin.
- Preserve caller control over `credentials`.
- Do not automatically retry unsafe requests.
- Avoid leaking sensitive response data through error messages.
- Ensure interceptors can redact sensitive information.
- Do not implement insecure token storage recommendations in package documentation.

---

## Retry policy

Automatic retries are not part of the initial core.

Interceptors may implement retries later.

When retry behavior is introduced:

- Do not retry every status code.
- Do not retry every HTTP method.
- Treat non-idempotent operations carefully.
- Support retry limits.
- Prevent infinite loops.
- Respect cancellation.
- Consider `Retry-After`.
- Test concurrent and failed retries.

Authentication retry is application logic and belongs in a consuming interceptor.

---

## Example consuming architecture

```text
src/
├── application/
│   └── users/
│       ├── ports/
│       │   └── users-repository.ts
│       └── use-cases/
│           └── get-user.ts
├── domain/
│   └── users/
│       └── user.ts
├── infrastructure/
│   ├── http/
│   │   ├── identity-client.ts
│   │   └── business-client.ts
│   └── users/
│       ├── http-users-repository.ts
│       ├── user-dto.ts
│       └── user-mapper.ts
└── composition-root.ts
```

Example:

```ts
const identityClient = new FetchHttpClient({
  baseUrl: env.IDENTITY_API_URL,
  interceptors: [authInterceptor],
});

const businessClient = new FetchHttpClient({
  baseUrl: env.BUSINESS_API_URL,
});

const usersRepository = new HttpUsersRepository(identityClient);

const ordersRepository = new HttpOrdersRepository(businessClient);
```

The repositories depend on `HttpClient`, not on `FetchHttpClient`.

The application use cases depend on business ports such as `UsersRepository`, not directly on `HttpClient`.

---

## Decision rules for agents

When implementing or reviewing code in this repository:

1. Check whether the change belongs to a generic HTTP transport package.
2. Preserve the `HttpClient` port and `FetchHttpClient` adapter boundary.
3. Keep backend-specific and authentication-specific logic outside the package.
4. Keep clients instance-based and independently configurable.
5. Keep API service requests relative to their configured backend.
6. Route all verbs through one request pipeline.
7. Preserve deterministic interceptor order.
8. Avoid hidden mutable global state.
9. Add tests for every observable behavior.
10. Do not add a DI container to this repository.
11. Prefer the simplest implementation that preserves the architecture.
12. Update documentation when public behavior changes.

---

## Multi-agent implementation workflow

For non-trivial implementation tasks, use the project-scoped harness whose
canonical definitions live under `.agents/`:

1. The root agent owns requirements, architectural decisions, scope, and the
   implementation plan.
2. Delegate bounded, read-only codebase exploration to `explorer` when it will
   materially improve the plan.
3. Establish a concrete implementation plan before delegating writes.
4. Delegate an approved, bounded implementation to one `implementer` at a time.
5. After implementation and focused tests, hand the resulting diff, this file,
   and the approved plan to the independent Claude Code `verifier`.
6. The root agent evaluates findings, requests corrections when necessary, and
   performs final acceptance against the definition of done.
7. Worker agents must not expand scope, make unapproved architectural choices,
   or change public contracts without returning the decision to the root agent.
8. Parallelize only independent read-heavy work such as exploration, test
   analysis, and review. Serialize agents that edit the shared working tree.
9. Keep simple, low-risk changes in the root thread when delegation would add
   more coordination than value.

The root session uses GPT-5.6 Sol for orchestration, driving `explorer` and
`implementer` (GPT-5.6 Terra) through Codex. Their canonical configuration is
under `.agents/codex/`, reached from the project root through the `.codex`
symbolic link.

Codex CLI only auto-loads `.codex/config.toml` itself as a project config
layer; it does not scan `.codex/agents/` or turn `explorer.toml` /
`implementer.toml` into invocable named personas on its own. The root agent is
responsible for reading each file's `model`, `model_reasoning_effort`,
`sandbox_mode`, and `developer_instructions` and applying them explicitly when
it spawns the corresponding Codex sub-process or thread (for example via
`codex exec -m <model> -s <sandbox_mode> -c model_reasoning_effort=<effort>`,
with `developer_instructions` supplied as part of the delegated prompt). Treat
`explorer.toml` and `implementer.toml` as the source of truth for those
settings, not as files Codex discovers by itself.

The `verifier` definition lives at `.agents/claude/agents/verifier.md` and is
discovered through `.claude/agents`. It runs separately in Claude Code using
the current Sonnet model alias as an independent, read-only reviewer. It must
receive only the resulting diff, AGENTS.md, and the approved plan; it must not
receive or rely on the implementer's private reasoning.

---

## Definition of done

A change is complete when:

- The behavior is implemented.
- Types remain strict.
- Public contracts remain coherent.
- Relevant unit tests pass.
- Edge cases are covered.
- Error behavior is explicit.
- No domain-specific logic has entered the package.
- No global backend configuration has been introduced.
- Documentation reflects public API changes.
- The implementation works with injected `fetch`.
- Formatting, linting, type checking, and tests pass.

---

## Current product statement

It is a small, explicit HTTP port with an official native `fetch` adapter, designed for constructor injection, multiple backend clients, relative API services, and extensible application-defined interceptors.
