export function parseHexBytes(value: string): number[] | null {
    const groups = value.trim().split(/[\s,]+/);
    const bytes: number[] = [];
    for (const group of groups) {
        const hex = group.replace(/^0x/i, '');
        if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
        for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
    }
    return bytes;
}
