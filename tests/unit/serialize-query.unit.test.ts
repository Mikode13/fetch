import { describe, expect, it } from 'vitest';
import { serializeQuery } from '../../src/utils/serialize-query.js';

describe('serializeQuery', () => {
  it('serializes strings and numbers as-is', () => {
    const params = serializeQuery({ q: 'shoes', page: 2 });
    expect(params.toString()).toBe('q=shoes&page=2');
  });

  it('serializes booleans as the literal strings true/false', () => {
    const params = serializeQuery({ active: true, archived: false });
    expect(params.toString()).toBe('active=true&archived=false');
  });

  it('omits undefined values', () => {
    const params = serializeQuery({ page: 2, filter: undefined });
    expect(params.toString()).toBe('page=2');
  });

  it('serializes null as an empty value', () => {
    const params = serializeQuery({ cursor: null });
    expect(params.toString()).toBe('cursor=');
  });

  it('serializes arrays as repeated keys', () => {
    const params = serializeQuery({ roles: ['admin', 'editor'] });
    expect(params.toString()).toBe('roles=admin&roles=editor');
  });

  it('appends onto an existing URLSearchParams instance', () => {
    const existing = new URLSearchParams('tenant=1');
    const params = serializeQuery({ page: 2 }, existing);
    expect(params.toString()).toBe('tenant=1&page=2');
  });
});
