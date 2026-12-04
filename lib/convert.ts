export type NumberBase = 2 | 10 | 16;

export function convertBase(input: string, from: NumberBase, to: NumberBase) {
    const value = input.trim();
    const match = /^([+-]?)([0-9a-f]*)(?:\.([0-9a-f]*)(?:\(([0-9a-f]+)\))?)?$/i.exec(value);
    const digits = match ? (match[2] + (match[3] || '') + (match[4] || '')) : '';
    const valid = match && digits && [...digits.toLowerCase()].every(digit => parseInt(digit, 16) < from);
    if (!valid) {
        const message = from === 2 ? 'Enter a binary number using 0 and 1.' : from === 10
            ? 'Enter a decimal number using digits 0–9.' : 'Enter a hexadecimal number using digits 0–9 and A–F.';
        return { result: '', notice: value ? message : '', invalid: Boolean(value) };
    }
    let notice = '';
    const [, sign, whole, fraction = '', repeat = ''] = match;
    const base = BigInt(from);
    const target = BigInt(to);
    const prefix = from === 2 ? '0b' : from === 16 ? '0x' : '';
    const parseDigits = (part: string) => BigInt(prefix + (part || '0'));
    let denominator = base ** BigInt(fraction.length);
    let numerator = parseDigits(whole + fraction);
    if (repeat) {
        const cycle = base ** BigInt(repeat.length) - 1n;
        numerator = numerator * cycle + parseDigits(repeat);
        denominator *= cycle;
    }
    let result = (sign === '-' && numerator ? '-' : '') + (numerator / denominator).toString(to).toUpperCase();
    let remainder = numerator % denominator;
    if (remainder) {
        const seen = new Map<bigint, number>();
        let digits = '';
        // A finite base-16 fraction needs at most four binary or decimal places per input digit.
        const limit = from === 16 ? Math.max(64, fraction.length * 4)
            : from === 2 ? Math.max(64, fraction.length) : 64;
        while (remainder && !seen.has(remainder) && digits.length < limit) {
            seen.set(remainder, digits.length);
            remainder *= target;
            digits += (remainder / denominator).toString(to).toUpperCase();
            remainder %= denominator;
        }
        if (seen.has(remainder)) {
            const start = seen.get(remainder);
            digits = digits.slice(0, start) + '(' + digits.slice(start) + ')';
            notice = 'Digits in parentheses repeat.';
        } else if (remainder) {
            digits += '…';
            notice = 'Showing the first ' + limit + ' fractional digits.';
        }
        result += '.' + digits;
    }
    return { result, notice, invalid: false };
}

export function convert(input: string, fromBinary: boolean) {
    return convertBase(input, fromBinary ? 2 : 10, fromBinary ? 10 : 2);
}
