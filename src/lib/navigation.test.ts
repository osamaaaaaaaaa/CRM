import { describe, expect, it } from 'vitest';
import { safeNextPath } from './navigation';

/**
 * A sign-in link can be written by anyone, so the place it returns to is a path on this site
 * or nothing. These are the shapes that would take the browser somewhere else.
 */
describe('safeNextPath', () => {
  it('keeps a path on this site, with its query and its hash', () => {
    expect(safeNextPath('/join/6f1c2d84-3a4b-4c9d-8e21-7b5a0f9c1d23')).toBe(
      '/join/6f1c2d84-3a4b-4c9d-8e21-7b5a0f9c1d23'
    );
    expect(safeNextPath('/leads?status=new&page=2')).toBe('/leads?status=new&page=2');
    expect(safeNextPath('/settings#fields')).toBe('/settings#fields');
    expect(safeNextPath('/')).toBe('/');
  });

  it('refuses another site in every shape it can arrive in', () => {
    expect(safeNextPath('//evil.example/steal')).toBeNull();
    expect(safeNextPath('/\\evil.example/steal')).toBeNull();
    expect(safeNextPath('\\evil.example')).toBeNull();
    expect(safeNextPath('https://evil.example/steal')).toBeNull();
    expect(safeNextPath('http://evil.example')).toBeNull();
    expect(safeNextPath('javascript:alert(1)')).toBeNull();
    expect(safeNextPath('evil.example/steal')).toBeNull();
    expect(safeNextPath('///evil.example')).toBeNull();
  });

  it('refuses a value a browser could read as a second slash', () => {
    expect(safeNextPath('/\tevil.example')).toBeNull();
    expect(safeNextPath('/ /evil.example')).toBeNull();
    expect(safeNextPath('/\nevil.example')).toBeNull();
  });

  it('has nothing to return when there is no value', () => {
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath('')).toBeNull();
  });
});
