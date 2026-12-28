import { beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from './session';

const tokens = { accessToken: 'access-1', refreshToken: 'refresh-1' };

describe('session', () => {
  beforeEach(() => {
    session.clearQuietly();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('keeps the access token in memory only', () => {
    session.start(tokens, true);
    expect(session.accessToken()).toBe('access-1');
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(
      'access-1',
    );
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(
      'access-1',
    );
  });

  it('keeps the refresh token across tab closes when "keep me signed in" is ticked', () => {
    session.start(tokens, true);
    expect(window.localStorage.getItem('iverify.refreshToken')).toBe(
      'refresh-1',
    );
    expect(window.sessionStorage.getItem('iverify.refreshToken')).toBeNull();
    expect(session.refreshToken()).toBe('refresh-1');
  });

  it('keeps it for the tab only when it is not', () => {
    session.start(tokens, false);
    expect(window.sessionStorage.getItem('iverify.refreshToken')).toBe(
      'refresh-1',
    );
    expect(window.localStorage.getItem('iverify.refreshToken')).toBeNull();
  });

  it('replaces an earlier sign-in completely', () => {
    session.start(tokens, true);
    session.start({ accessToken: 'a2', refreshToken: 'r2' }, false);
    expect(window.localStorage.getItem('iverify.refreshToken')).toBeNull();
    expect(session.refreshToken()).toBe('r2');
  });

  it('renews the tokens in the place the refresh token already was', () => {
    session.start(tokens, true);
    session.renew({ accessToken: 'a2', refreshToken: 'r2' });
    expect(window.localStorage.getItem('iverify.refreshToken')).toBe('r2');
    expect(window.sessionStorage.getItem('iverify.refreshToken')).toBeNull();
    expect(session.accessToken()).toBe('a2');

    session.start(tokens, false);
    session.renew({ accessToken: 'a3', refreshToken: 'r3' });
    expect(window.sessionStorage.getItem('iverify.refreshToken')).toBe('r3');
    expect(window.localStorage.getItem('iverify.refreshToken')).toBeNull();
  });

  it('forgets everything and tells the listeners when it ends', () => {
    const listener = vi.fn();
    const stop = session.onCleared(listener);
    session.start(tokens, true);
    session.clear();
    expect(session.accessToken()).toBeNull();
    expect(session.refreshToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    stop();
    session.clear();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not tell the listeners when a new sign-in only replaces the old one', () => {
    const listener = vi.fn();
    const stop = session.onCleared(listener);
    session.start(tokens, true);
    session.start(tokens, true);
    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it('has nothing before anyone signs in', () => {
    expect(session.accessToken()).toBeNull();
    expect(session.refreshToken()).toBeNull();
  });
});
