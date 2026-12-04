import type { WebField } from './web-tool-pages';

export type Results = Record<string, string>;
export function field(label: string, initial: string, choices?: string[]): WebField {
    return { label, initial, choices };
}

export function calculator(title: string, description: string, guide: string, example: string, fields: WebField[], calculate: (values: string[]) => Results) {
    return { title, description, guide, example, fields, calculate };
}

export function numeric(text: string, label: string, minimum = 0, inclusive = false) {
    const value = Number(text);
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) || !Number.isFinite(value))
        throw new Error('Enter a finite decimal value for ' + label + '.');
    if (inclusive ? value < minimum : value <= minimum)
        throw new Error(label + ' must be ' + (inclusive ? 'at least ' : 'greater than ') + minimum + '.');
    return value;
}
export const signed = (text: string, label: string) => numeric(text, label, -Infinity);
export const nonnegative = (text: string, label: string) => numeric(text, label, 0, true);
export function count(text: string, label: string) {
    const value = numeric(text, label);
    if (!Number.isSafeInteger(value)) throw new Error(label + ' must be a positive whole number.');
    return value;
}
export function unit(number: number, unitName: string) {
    if (!Number.isFinite(number)) throw new Error('The result exceeds the supported numeric range.');
    return Number(number.toPrecision(8)) + ' ' + unitName;
}
