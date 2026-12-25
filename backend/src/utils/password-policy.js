/**
 * Politica de senhas baseada nas diretrizes NIST SP 800-63B:
 * - Minimo de 8 caracteres e maximo de 128 caracteres.
 * - Rejeita senhas comuns/vazadas conhecidas.
 * - Nao impoe regras artificiais excessivas, mas mantem bloqueio de senhas triviais.
 */

const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '123456a',
  '1234567a',
  '12345678a',
  'password',
  'password1',
  'password123',
  'qwerty123',
  'qwerty12345',
  'abc12345',
  'abcd1234',
  'admin123',
  'admin1234',
  'admin',
  'senha123',
  'senha1234',
  'itaim123',
  'itaimvende',
  'brasil123',
  'letmein123',
  'welcome123',
  '00000000',
  '11111111',
  'aaaaaaaa',
]);

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export function isCommonPassword(password) {
  if (typeof password !== 'string') return true;
  const normalized = password.trim().toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) return true;
  if (/^(.)\1+$/.test(normalized)) return true;
  return false;
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return { valid: false, message: `A senha deve possuir pelo menos ${PASSWORD_MIN_LENGTH} caracteres (padrao NIST).` };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return { valid: false, message: `A senha nao pode exceder ${PASSWORD_MAX_LENGTH} caracteres.` };
  }
  if (isCommonPassword(password)) {
    return { valid: false, message: 'Esta senha e muito comum ou facil de adivinhar. Escolha outra senha.' };
  }
  return { valid: true };
}
