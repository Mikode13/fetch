# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Cross-origin credential protection with explicit opt-in.
- Release checks for formatting, linting, types, tests, and package structure.

### Fixed

- Empty bodies and `205 Reset Content` responses now resolve with `undefined` data.
- Request timeouts remain active while response bodies are consumed.
- Caller-provided abort reasons remain distinguishable from timeouts.

## [0.1.0] - 2026-07-21

### Added

- HTTP client port and native `fetch` adapter.
- Relative URL resolution, query serialization, request body handling, and response parsing.
- Typed HTTP, network, timeout, and parse errors.
- Immutable interceptor pipeline with request metadata and application-defined retry support.

[Unreleased]: https://github.com/mikode13/fetch/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mikode13/fetch/releases/tag/v0.1.0
