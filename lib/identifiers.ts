export type IdentifierKind = 'uuid-v1' | 'uuid-v4' | 'uuid-v7' | 'ulid';
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const uuidEpoch = 0x01B21DD213814000n;

function uuidString(bytes: Uint8Array): string {
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateIdentifier(kind: IdentifierKind, milliseconds: number, random: Uint8Array): string {
    if (!Number.isSafeInteger(milliseconds) || milliseconds < 0 || milliseconds >= 2 ** 48 || random.length !== 16) throw new RangeError('Invalid timestamp or random bytes.');
    const bytes = random.slice();
    const time = BigInt(milliseconds);
    if (kind === 'ulid') {
        let value = time << 80n;
        let entropy = 0n;
        for (const byte of bytes.slice(0, 10)) entropy = (entropy << 8n) | BigInt(byte);
        value |= entropy;
        let output = '';
        for (let i = 0; i < 26; i++) {
            output = alphabet[Number(value & 31n)] + output;
            value >>= 5n;
        }
        return output;
    }
    if (kind === 'uuid-v1') {
        const ticks = time * 10000n + uuidEpoch;
        if (ticks >= 1n << 60n) throw new RangeError('Timestamp exceeds the UUID v1 range.');
        const low = ticks & 0xFFFFFFFFn, mid = (ticks >> 32n) & 0xFFFFn, high = (ticks >> 48n) & 0xFFFn;
        bytes[0] = Number(low >> 24n); bytes[1] = Number((low >> 16n) & 255n); bytes[2] = Number((low >> 8n) & 255n); bytes[3] = Number(low & 255n);
        bytes[4] = Number(mid >> 8n); bytes[5] = Number(mid & 255n); bytes[6] = 0x10 | Number(high >> 8n); bytes[7] = Number(high & 255n);
        bytes[10] |= 1;
    } else if (kind === 'uuid-v7') {
        for (let i = 0; i < 6; i++) bytes[i] = Number((time >> BigInt((5 - i) * 8)) & 255n);
        bytes[6] = (bytes[6] & 15) | 0x70;
    } else {
        bytes[6] = (bytes[6] & 15) | 0x40;
    }
    bytes[8] = (bytes[8] & 63) | 0x80;
    return uuidString(bytes);
}

function isoTime(milliseconds: bigint): string | null {
    const number = Number(milliseconds);
    const date = new Date(number);
    return Number.isSafeInteger(number) && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

export function inspectIdentifier(input: string): { kind: string; timestamp: string | null; error?: never } | { error: string; kind?: never; timestamp?: never } {
    const value = input.trim();
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
        const hex = value.replace(/-/g, '');
        const version = Number.parseInt(hex[12], 16);
        const variant = Number.parseInt(hex[16], 16);
        if ((variant & 0xC) !== 0x8 || ![1, 4, 7].includes(version)) return { error: 'Enter an RFC-variant UUID v1, v4 or v7.' };
        let timestamp: string | null = null;
        if (version === 7) timestamp = isoTime(BigInt('0x' + hex.slice(0, 12)));
        if (version === 1) {
            const ticks = BigInt('0x' + hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8));
            const delta = ticks - uuidEpoch;
            const milliseconds = delta / 10000n - (delta < 0n && delta % 10000n !== 0n ? 1n : 0n);
            timestamp = isoTime(milliseconds);
        }
        return { kind: `UUID v${version}`, timestamp };
    }
    const upper = value.toUpperCase();
    if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(upper)) {
        let encoded = 0n;
        for (const char of upper.slice(0, 10)) encoded = (encoded << 5n) | BigInt(alphabet.indexOf(char));
        return { kind: 'ULID', timestamp: isoTime(encoded) };
    }
    return { error: 'Enter a canonical UUID v1, v4 or v7, or a valid 26-character ULID.' };
}
