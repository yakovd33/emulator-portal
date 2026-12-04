import { unit } from '../calculator';

export function integer(text: string, label: string, min: number, max = Number.MAX_SAFE_INTEGER) {
    const raw = text.trim();
    const n = Number(raw);
    if (!/^(?:\d+|0x[\da-f]+|0b[01]+)$/i.test(raw) || !Number.isSafeInteger(n) || n < min || n > max)
        throw new Error(`Enter a whole ${label} from ${min} through ${max}.`);
    return n;
}

export const hex = (n: number, digits = 2) => '0x' + n.toString(16).toUpperCase().padStart(digits, '0');
export const errorPercent = (actual: number, target: number) => unit(100 * (actual - target) / target, '%');

// Reciprocal frequencies are asymmetric around the ideal divider.
export function nearestDivider(clock: number, target: number, max: number, min = 1) {
    const ideal = clock / target;
    const low = Math.max(min, Math.min(max, Math.floor(ideal)));
    const high = Math.max(min, Math.min(max, Math.ceil(ideal)));
    return Math.abs(clock / low - target) <= Math.abs(clock / high - target) ? low : high;
}
