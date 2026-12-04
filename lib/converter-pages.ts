import type { NumberBase } from './convert';

export const converterPages = {
    'binary-to-hexadecimal': { from: 2, to: 16 },
    'hexadecimal-to-binary': { from: 16, to: 2 },
    'hexadecimal-to-decimal': { from: 16, to: 10 },
    'decimal-to-hexadecimal': { from: 10, to: 16 }
} satisfies Record<string, { from: NumberBase; to: NumberBase }>;

export const baseNames: Record<NumberBase, string> = { 2: 'Binary', 10: 'Decimal', 16: 'Hexadecimal' };

export function converterSlug(from: NumberBase, to: NumberBase) {
    return `${baseNames[from].toLowerCase()}-to-${baseNames[to].toLowerCase()}`;
}
