export function parseWord(text: string, width: number) {
    const raw = text.trim();
    if (raw.length > 80 || !/^(?:-?\d+|0x[\da-f]+|0b[01]+)$/i.test(raw)) throw new Error('Enter decimal, 0x hexadecimal or 0b binary.');
    const value = BigInt(raw);
    if (value < -(1n << BigInt(width - 1)) || value >= (1n << BigInt(width))) throw new Error('The value exceeds the selected width.');
    return BigInt.asUintN(width,value);
}
