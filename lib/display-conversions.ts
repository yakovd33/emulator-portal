const digits: Record<string, number> = {
    '0': 0x3F, '1': 0x06, '2': 0x5B, '3': 0x4F, '4': 0x66,
    '5': 0x6D, '6': 0x7D, '7': 0x07, '8': 0x7F, '9': 0x6F,
    A: 0x77, B: 0x7C, C: 0x39, D: 0x5E, E: 0x79, F: 0x71
};

export function sevenSegment(text: string, decimalPoint: boolean, activeLow: boolean): number[] | null {
    const characters = text.replace(/\s/g, '').toUpperCase();
    if (!/^[0-9A-F]+$/.test(characters)) return null;
    return [...characters].map(char => (digits[char] | (decimalPoint ? 0x80 : 0)) ^ (activeLow ? 0xFF : 0));
}

export function matrixBytes(pixels: boolean[], width: number, height: number, columns: boolean, msbFirst: boolean, activeLow: boolean): number[] {
    const count = columns ? width : height;
    const length = columns ? height : width;
    return Array.from({ length: count }, (_, outer) => {
        let value = 0;
        for (let inner = 0; inner < length; inner++) {
            const x = columns ? outer : inner;
            const y = columns ? inner : outer;
            const on = pixels[y * width + x] !== activeLow;
            if (on) value |= 1 << (msbFirst ? length - 1 - inner : inner);
        }
        return value;
    });
}

export function bitmapBytes(pixels: boolean[], width: number, height: number, format: 'xbm' | 'ssd1306'): number[] {
    if (format === 'xbm') {
        const stride = Math.ceil(width / 8);
        const bytes = Array(stride * height).fill(0);
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            if (pixels[y * width + x]) bytes[y * stride + Math.floor(x / 8)] |= 1 << (x % 8);
        }
        return bytes;
    }
    const bytes = Array(width * Math.ceil(height / 8)).fill(0);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (pixels[y * width + x]) bytes[Math.floor(y / 8) * width + x] |= 1 << (y % 8);
    }
    return bytes;
}

export function hexBytes(bytes: number[]): string {
    return bytes.map(byte => '0x' + byte.toString(16).toUpperCase().padStart(2, '0')).join(', ');
}

export function cBytes(bytes: number[], name = 'data'): string {
    const lines: string[] = [];
    for (let i = 0; i < bytes.length; i += 12) lines.push('    ' + hexBytes(bytes.slice(i, i + 12)));
    return `const uint8_t ${name}[] = {\n${lines.join(',\n')}\n};`;
}
