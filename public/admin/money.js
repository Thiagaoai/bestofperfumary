const THOUSANDS_RE = /^\d{1,3}(\.\d{3})+$/;
const DECIMAL_DOT_RE = /^\d+\.\d{1,2}$/;
const DIGITS_RE = /^\d+$/;
const FRAC_RE = /^\d{1,2}$/;

export function parsePrice(text) {
  if (typeof text !== 'string') throw new RangeError('Preço inválido.');
  const trimmed = text.trim();
  if (trimmed === '') return null;

  const clean = trimmed.replace(/^r\$\s*/i, '').replace(/\s+/g, '');
  if (clean === '') throw new RangeError('Preço inválido.');

  let whole;
  let frac = '00';

  if (clean.includes(',')) {
    const parts = clean.split(',');
    if (parts.length !== 2) throw new RangeError('Preço inválido.');
    [whole, frac] = parts;
    if (!FRAC_RE.test(frac)) throw new RangeError('Preço inválido.');
    if (whole.includes('.')) {
      if (!THOUSANDS_RE.test(whole)) throw new RangeError('Preço inválido.');
      whole = whole.replaceAll('.', '');
    } else if (!DIGITS_RE.test(whole)) {
      throw new RangeError('Preço inválido.');
    }
  } else if (clean.includes('.')) {
    if (DECIMAL_DOT_RE.test(clean)) {
      [whole, frac] = clean.split('.');
    } else if (THOUSANDS_RE.test(clean)) {
      whole = clean.replaceAll('.', '');
    } else {
      throw new RangeError('Preço inválido.');
    }
  } else if (DIGITS_RE.test(clean)) {
    whole = clean;
  } else {
    throw new RangeError('Preço inválido.');
  }

  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError('Preço inválido.');
  return cents;
}

export function formatPrice(cents) {
  if (cents === null || cents === undefined) return '';
  if (!Number.isInteger(cents) || cents < 0) throw new RangeError('Valor em centavos inválido.');
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const frac = String(cents % 100).padStart(2, '0');
  return `${whole},${frac}`;
}
