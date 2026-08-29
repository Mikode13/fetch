import { describe, expect, it } from 'vitest';
import { buildUrl } from '../../src/utils/build-url.js';

describe('buildUrl', () => {
  it('joins a base URL without a trailing slash and a relative path', () => {
    const url = buildUrl('https://api.example.com', 'users', undefined);
    expect(url.toString()).toBe('https://api.example.com/users');
  });

  it('joins a base URL with a trailing slash and a relative path', () => {
    const url = buildUrl('https://api.example.com/', 'users', undefined);
    expect(url.toString()).toBe('https://api.example.com/users');
  });

  it('joins a relative path without a leading slash onto a base path', () => {
    const url = buildUrl('https://api.example.com/v1/', 'users', undefined);
    expect(url.toString()).toBe('https://api.example.com/v1/users');
  });

  it('a leading slash on the path replaces the base URL path segment', () => {
    const url = buildUrl('https://api.example.com/v1/', '/users', undefined);
    expect(url.toString()).toBe('https://api.example.com/users');
  });

  it('passes an absolute URL through untouched, ignoring baseUrl', () => {
    const url = buildUrl('https://api.example.com', 'https://other.example.com/users', undefined);
    expect(url.toString()).toBe('https://other.example.com/users');
  });

  it('throws when a relative path is used without a configured baseUrl', () => {
    expect(() => buildUrl(undefined, '/users', undefined)).toThrow();
  });

  it('preserves existing query parameters on the base URL', () => {
    const url = buildUrl('https://api.example.com?tenant=1', '/users', undefined);
    expect(url.toString()).toBe('https://api.example.com/users?tenant=1');
  });

  it('appends serialized query parameters', () => {
    const url = buildUrl('https://api.example.com', '/users', { page: 2, active: true });
    expect(url.toString()).toBe('https://api.example.com/users?page=2&active=true');
  });

  it('percent-encodes special characters in the path', () => {
    const url = buildUrl('https://api.example.com', '/users/john doe', undefined);
    expect(url.toString()).toBe('https://api.example.com/users/john%20doe');
  });

  it('does not mistake a relative path containing a colon for an absolute URL', () => {
    const url = buildUrl('https://api.example.com', 'orders:2024', undefined);
    expect(url.toString()).toBe('https://api.example.com/orders:2024');
  });
});
