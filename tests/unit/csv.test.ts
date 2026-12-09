import { describe, expect, it } from 'vitest';
import { escapeCsvCell, toCsv } from '@/export/csv';

describe('CSV export', () => {
  it('escapes commas, quotes and newlines consistently', () => {
    expect(escapeCsvCell('a,b', 'HUMAN')).toBe('"a,b"');
    expect(escapeCsvCell('say "yes"', 'HUMAN')).toBe('"say ""yes"""');
    expect(escapeCsvCell('a\nb', 'HUMAN')).toBe('"a\r\nb"');
    expect(escapeCsvCell(null, 'HUMAN')).toBe('');
  });

  it('defends human CSV against formula injection and rejects unsafe official output', () => {
    expect(escapeCsvCell('=cmd()', 'HUMAN')).toBe('"\'=cmd()"');
    expect(escapeCsvCell('@lookup', 'HUMAN')).toBe('"\'@lookup"');
    expect(() => escapeCsvCell('=cmd()', 'OFFICIAL')).toThrow('cannot safely represent');
  });

  it('enforces consistent row width and CRLF output', () => {
    expect(toCsv(['A', 'B'], [[1, null], ['x', 'y']])).toBe('"A","B"\r\n"1",\r\n"x","y"\r\n');
    expect(() => toCsv(['A', 'B'], [['only-one']])).toThrow('width');
  });
});
