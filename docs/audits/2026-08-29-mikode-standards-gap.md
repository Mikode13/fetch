# MiKode standards-gap audit

- Audit date: 2026-08-29
- Project baseline: `0f681dfba585a01905bc881c8a86fe3c4aee19e0`
- Engineering baseline: `1a25a42998195abde714e756f5658fc6be6a5fea`
- Verdict: **FAIL**

## Scope and method

This audit compares the clean project baseline with the accepted MiKode engineering
standards at engineering commit `1a25a42`. The proposed semantic-release ADR is
listed separately and is not treated as a mandatory standard.

The audit also considered the repository's architecture instructions and preserved
the existing public HTTP boundary. No production code, tests, configuration,
workflow, license, or `AGENTS.md` file was changed as part of this audit.

## Baseline health

The legacy project checks pass on Node `24.18.0` with npm `11.16.0`:

| Check                   | Result                           |
| ----------------------- | -------------------------------- |
| `npm run format:check`  | Pass                             |
| `npm run lint`          | Pass                             |
| `npm run typecheck`     | Pass                             |
| `npm test`              | Pass: Vitest 3.2.7, 50 tests     |
| `npm run package:check` | Pass: build and `publint` 0.3.21 |

These results establish that the existing implementation is internally healthy
under its current configuration; they do not establish compliance with the newer
MiKode standards.

## Gap summary

| Area                  | Severity | Current state                                                                                                                  | Required state                                                                                                           | Evidence                                                     |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Package management    | Blocker  | npm scripts and `package-lock.json`                                                                                            | Pinned pnpm 11.17.0, `pnpm-lock.yaml`, pnpm-only commands, install guard, and explicit dependency build policy           | `package.json`, `package-lock.json`                          |
| Node.js               | Blocker  | `>=18`, no `.nvmrc`, CI tests 18/20/22/24                                                                                      | `^22.13.0 \|\| ^24.0.0`, root `.nvmrc` containing `24`, CI coverage for 22 and 24                                        | `package.json`, `.github/workflows/ci.yml`                   |
| TypeScript            | Major    | TypeScript 5 with local compiler options; only `src` is typechecked                                                            | TypeScript 6 and the appropriate shared MiKode preset; tests included in typechecking                                    | `package.json`, `tsconfig.json`                              |
| Code quality          | Major    | ESLint 9 and project-local presets                                                                                             | ESLint 10 flat config extending the shared base with a zero-warning gate                                                 | `package.json`, `eslint.config.mjs`                          |
| Formatting            | Major    | Copied local Prettier options                                                                                                  | Shared `@mikode13/code-style` configuration re-exported by `prettier.config.mjs`                                         | `.prettierrc.json`, `package.json`                           |
| Testing               | Major    | Vitest 3, globals, flat test layout, no V8 coverage command or test `tsconfig`                                                 | Vitest 4.1.10, explicit imports, unit/integration layout, typed tests, and V8 coverage for all `src/**/*.ts`             | `package.json`, `vitest.config.ts`, `tests/`                 |
| Git workflow          | Major    | Custom Husky pre-commit and `lint-staged`; no pre-push check                                                                   | Shared `@mikode13/git-hooks`, `prepare: mikode-git-hooks install`, and pre-push `pnpm run check && pnpm test`            | `package.json`, `.husky/pre-commit`, `scripts/prepare.mjs`   |
| CI                    | Blocker  | Local npm matrix using mutable action tags; no centralized workflow or aggregate required check                                | SHA-pinned centralized package workflow, frozen pnpm install, concurrency, build/package validation, and `CI / required` | `.github/workflows/ci.yml`                                   |
| Licensing             | Blocker  | MIT-only license and `license: MIT` metadata                                                                                   | Completed source-available license template, `SEE LICENSE IN LICENSE`, or a documented approved exception                | `LICENSE`, `package.json`, `README.md`                       |
| GitHub settings       | Major    | Merge and rebase merges enabled; no required status/freshness rules observed                                                   | Squash-only merging, PR-title/body squash metadata, required `CI / required`, and up-to-date branch enforcement          | Repository settings; active ruleset `main-baseline`          |
| Documentation/release | Major    | README uses npm commands and says unpublished while `CHANGELOG.md` contains a 0.1.0 entry; release workflow publishes directly | pnpm commands, consistent release status, and a release process aligned with accepted decisions                          | `README.md`, `CHANGELOG.md`, `.github/workflows/publish.yml` |

## Findings

### 1. Package management — blocker

The project declares no `packageManager`, uses npm in its scripts and README, and
commits `package-lock.json`. The accepted package-management standard requires
`packageManager: pnpm@11.17.0`, a committed `pnpm-lock.yaml`, frozen-lockfile CI
installs, and the prescribed `npx only-allow pnpm` preinstall guard. Dependency
build permissions must be explicit through pnpm 11's `allowBuilds` setting; a
global lifecycle-script allowance is not compliant.

Recommended remediation is a controlled npm-to-pnpm migration that preserves the
package name, exports, ESM output, `sideEffects` declaration, and dependency-free
runtime. A project exception would need to be documented and approved; none was
found.

### 2. Runtime version — blocker

`package.json` supports every Node version from 18 upward and there is no `.nvmrc`.
The CI matrix includes unsupported Node 18 and 20, rather than validating the
required Node 22 and 24 support set. Adopt the exact engine range and root
`.nvmrc` value required by the Node standard, then make CI and local documentation
consistent with it.

### 3. TypeScript and static quality — major

The repository uses TypeScript 5 and a fully local `tsconfig.json`. It does not
consume the shared MiKode TypeScript preset, and test files are outside the
typecheck. ESLint uses version 9, `eslint.config.mjs`, and project-local presets;
it does not extend `@mikode13/code-quality/base` or enforce the required
zero-warning command. Prettier is likewise configured through copied local options
in `.prettierrc.json`, rather than the shared code-style package re-export.

Remediation should upgrade the toolchain and adopt the shared configurations as a
single compatibility change. Any resulting type-only import or lint fixes should
be behavior-preserving and separately verified against the existing public API.

### 4. Testing — major

The four test files use the legacy `tests/**/*.test.ts` layout and Vitest globals.
There is no `tests/tsconfig.json`, no separate unit/integration project structure,
and no V8 coverage provider covering every source file. The current test command
passes 50 tests, but the test organization and coverage contract do not match the
accepted testing standard.

The expected follow-up is to classify deterministic URL/query tests as unit tests,
place transport/interceptor tests in the integration category, use explicit
Vitest imports, typecheck tests, and add deterministic unit, integration, and
coverage commands. Existing cancellation, URL, parsing, error, and interceptor
cases should be retained and supplemented for the important failure paths.

### 5. Git workflow — major

The repository owns a custom Husky installer and a pre-commit hook that invokes
`lint-staged`. It has no shared MiKode hooks package and no required pre-push gate.
The active standard requires the shared hook installer and a pre-push wrapper that
runs `pnpm run check && pnpm test`; `check` itself is limited to formatting,
linting, and typechecking.

### 6. CI and repository settings — blocker/major

The current workflow performs its own npm matrix and references mutable major action
tags. It does not call the centralized SHA-pinned package workflow, does not define
the required concurrency behavior, and cannot provide the standard `CI / required`
aggregate check. Its Node matrix also conflicts with the runtime standard.

Read-only repository settings confirm that merge commits and rebase merges are
enabled. Squash merging is enabled, but its message is configured as
`COMMIT_MESSAGES` rather than PR-body metadata. The active `main-baseline` ruleset
contains no required status or branch-freshness rules. These settings must be
updated only after the compliant workflow produces the required check.

`publish.yml` is also a direct npm publication workflow. Semantic release is
covered by proposed ADR 0011, so that architecture is advisory and must not be
implemented as part of this audit. Publication should be reviewed separately while
the package remains experimental.

### 7. Licensing and documentation — blocker/major

The root `LICENSE` and package metadata describe an MIT-only package. The active
licensing standard requires the completed source-available license template and
matching package metadata, unless the owner approves and documents an exception.
Relicensing is an ownership decision and is intentionally not performed here.

The README still documents npm commands and describes the package as unpublished,
while the changelog contains a `0.1.0` release entry. Release checks also describe
the current publication workflow as authoritative. These inconsistencies should be
resolved after the package-management and release decisions are made.

## Architecture boundary review

No standards gap requiring a production-code change was identified in the HTTP
architecture baseline. The existing code retains the intended `HttpClient` port,
`FetchHttpClient` adapter, injected `fetch` boundary, per-instance configuration,
relative URL handling, interceptor pipeline, immutable request behavior, and typed
error surface. This audit does not alter or re-interpret those contracts.

## Proposed remediation sequence

This is a follow-up proposal, not work performed by this audit:

1. Decide the licensing exception or approve the source-available license change.
2. Migrate package management and runtime metadata, then adopt shared TypeScript,
   ESLint, and Prettier configuration.
3. Reorganize and typecheck tests, add the required coverage, and preserve the
   current behavioral cases.
4. Replace custom hooks and local CI with the shared hook and centralized workflow;
   then update GitHub merge and branch-protection settings.
5. Update documentation and publication behavior after the owner decisions.
6. Revisit semantic-release only if ADR 0011 is accepted.

## Migration follow-up (2026-08-29)

The repository migration adopts the package-management, runtime, tooling, testing, and
local-hook portions of this audit. Licensing and GitHub repository settings remain
external owner decisions: the MIT `LICENSE` and matching package metadata are preserved,
and no merge or branch-protection settings are changed here.

The central CI caller requires a released, full commit SHA for
`Mikode13/.github/.github/workflows/ci.yml`. This audit records only the
`<FULL_COMMIT_SHA>` placeholder from the standard and provides no valid immutable
reference. The caller workflow therefore remains intentionally unchanged until its owner
supplies a verified SHA; inventing one would make CI unusable and violate the pinning
requirement.

## Canonical references

- [MiKode standards index](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/README.md)
- [Package-management standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/package-management.md)
- [Node.js standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/nodejs-version.md)
- [TypeScript standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/typescript.md)
- [Code-quality standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/code-quality.md)
- [Formatting standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/code-formatting.md)
- [Testing standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/testing.md)
- [Git workflow standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/git-workflow.md)
- [CI standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/continuous-integration.md)
- [Licensing standard](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/standards/licensing.md)
- [Proposed ADR 0011: semantic release](https://github.com/mikode13/engineering/blob/1a25a42998195abde714e756f5658fc6be6a5fea/adr/0011-use-semantic-release-for-automated-npm-publication.md)
