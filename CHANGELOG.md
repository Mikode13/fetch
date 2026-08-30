# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Breaking Changes

- Node.js 18 and 20 support was dropped. The supported runtime range is now
  `^22.13.0 || ^24.0.0`.

### Added

- Cross-origin credential protection with explicit opt-in.
- Release checks for formatting, linting, types, tests, and package structure.

### Fixed

- Empty bodies and `205 Reset Content` responses now resolve with `undefined` data.
- Request timeouts remain active while response bodies are consumed.
- Caller-provided abort reasons remain distinguishable from timeouts.

The package has not been released yet; the initial implementation remains part
of the unreleased work.
