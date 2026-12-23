import currency from 'currency.js';

/**
 * Pembungkus presisi akuntansi berbasis currency.js (tanpa galat floating-point IEEE-754)
 * dengan format Rupiah standar akuntansi Indonesia (Rp 12.500.000).
 */
export function IDR(value) {
  return currency(value, {
    symbol: 'Rp ',
    separator: '.',
    decimal: ',',
    precision: 0,
    negativePattern: '(!#)',
  });
}

export function formatIDR(value) {
  return IDR(value).format();
}

export function formatCompactIDR(value) {
  const num = IDR(value).value;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  if (abs >= 1_000_000) {
    const jt = abs / 1_000_000;
    return `${sign}Rp ${(Number.isInteger(jt) ? jt.toFixed(0) : jt.toFixed(1)).replace('.', ',')} jt`;
  }
  return formatIDR(num);
}
