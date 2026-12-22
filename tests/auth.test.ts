import { describe, expect, it } from 'vitest';
import { AuthError, authMessage, cleanCode, validCode } from '../src/lib/auth';

describe('Anmeldung', () => {
  it('liest Codes mit Leerzeichen und lehnt unvollständige ab', () => {
    expect(cleanCode(' 123 456 ')).toBe('123456');
    expect(['123456', '123 456', '12345678'].map(validCode)).toEqual([true, true, true]);
    expect(['', '12345', 'abcdef'].map(validCode)).toEqual([false, false, false]);
  });
  it('erklärt Fehler verständlich', () => {
    expect(authMessage(new AuthError(403, '', 'not a member'))).toMatch(/nicht freigegeben/);
    expect(authMessage(new AuthError(403, 'otp_expired', 'x'))).toMatch(/falsch oder abgelaufen/);
    expect(authMessage(new AuthError(429, '', 'x'))).toMatch(/warten/);
    expect(authMessage(new TypeError('fetch'))).toMatch(/Verbindung/);
  });
});
