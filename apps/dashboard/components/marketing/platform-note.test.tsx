import { describe, expect, it } from 'vitest';
import { isWindows } from './platform-note';

describe('isWindows', () => {
  it('S1: accepts the platform strings browsers report on Windows', () => {
    expect(isWindows('Windows')).toBe(true);
    expect(isWindows('Win32')).toBe(true);
  });

  it('S2: rejects macOS and Linux', () => {
    expect(isWindows('macOS')).toBe(false);
    expect(isWindows('Linux x86_64')).toBe(false);
  });
});
