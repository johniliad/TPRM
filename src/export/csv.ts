export function escapeCsvCell(value: string | number | null, mode: 'HUMAN' | 'OFFICIAL'): string {
  if (value === null) return '';
  const raw = String(value);
  const sanitized = mode === 'HUMAN' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (mode === 'OFFICIAL' && /^[=+\-@\t\r]/.test(raw)) {
    throw new Error('Official CSV export cannot safely represent a leading formula/control character');
  }
  return `"${sanitized.replace(/"/g, '""').replace(/\r\n|\r|\n/g, '\r\n')}"`;
}

export function toCsv(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null)[])[],
  mode: 'HUMAN' | 'OFFICIAL' = 'HUMAN',
): string {
  const lines = [headers.map((header) => escapeCsvCell(header, mode)).join(',')];
  for (const row of rows) {
    if (row.length !== headers.length) throw new Error('CSV row width does not match headers');
    lines.push(row.map((cell) => escapeCsvCell(cell, mode)).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
