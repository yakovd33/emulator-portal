import { parseHexBytes } from './hex-bytes';

export type CrcFields = {
    width: string;
    polynomial: string;
    initial: string;
    xorOut: string;
    reflectInput: boolean;
    reflectOutput: boolean;
};

type Preset = { label: string; fields: CrcFields };
export const crcPresets = {
    maxim: { label: 'CRC-8/MAXIM-DOW', fields: { width: '8', polynomial: '31', initial: '00', xorOut: '00', reflectInput: true, reflectOutput: true } },
    autosar: { label: 'CRC-8/AUTOSAR', fields: { width: '8', polynomial: '2F', initial: 'FF', xorOut: 'FF', reflectInput: false, reflectOutput: false } },
    modbus: { label: 'CRC-16/MODBUS', fields: { width: '16', polynomial: '8005', initial: 'FFFF', xorOut: '0000', reflectInput: true, reflectOutput: true } },
    xmodem: { label: 'CRC-16/XMODEM', fields: { width: '16', polynomial: '1021', initial: '0000', xorOut: '0000', reflectInput: false, reflectOutput: false } },
    ccitt: { label: 'CRC-16/CCITT-FALSE (IBM-3740)', fields: { width: '16', polynomial: '1021', initial: 'FFFF', xorOut: '0000', reflectInput: false, reflectOutput: false } },
    ieee: { label: 'CRC-32/ISO-HDLC (IEEE / ZIP)', fields: { width: '32', polynomial: '04C11DB7', initial: 'FFFFFFFF', xorOut: 'FFFFFFFF', reflectInput: true, reflectOutput: true } }
} satisfies Record<string, Preset>;

export type CrcPresetId = keyof typeof crcPresets;
export const checksumToolIds = ['crc8', 'crc16-modbus', 'crc16-ccitt', 'crc32', 'crc-custom', 'luhn'] as const;
export type ChecksumToolId = typeof checksumToolIds[number];
export function isChecksumToolId(id: string): id is ChecksumToolId {
    return checksumToolIds.some(tool => tool === id);
}

export type CrcParameters = {
    width: number;
    polynomial: bigint;
    initial: bigint;
    xorOut: bigint;
    reflectInput: boolean;
    reflectOutput: boolean;
};

export function parseCrcFields(fields: CrcFields): { params: CrcParameters; error?: never } | { error: string; params?: never } {
    if (!/^\d+$/.test(fields.width) || Number(fields.width) < 1 || Number(fields.width) > 64) return { error: 'Width must be a whole number from 1 to 64 bits.' };
    const width = Number(fields.width);
    const mask = (1n << BigInt(width)) - 1n;
    const values: bigint[] = [];
    for (const [label, raw] of [['Polynomial', fields.polynomial], ['Initial value', fields.initial], ['Final XOR', fields.xorOut]]) {
        const hex = raw.trim().replace(/^0x/i, '');
        if (!/^[0-9a-f]{1,16}$/i.test(hex)) return { error: `${label} must be a hexadecimal value of at most 16 digits.` };
        const value = BigInt('0x' + hex);
        if (value > mask) return { error: `${label} must fit in ${width} bits.` };
        values.push(value);
    }
    return { params: { width, polynomial: values[0], initial: values[1], xorOut: values[2], reflectInput: fields.reflectInput, reflectOutput: fields.reflectOutput } };
}

function reflect(value: bigint, width: number): bigint {
    let output = 0n;
    for (let bit = 0; bit < width; bit++) {
        output = (output << 1n) | (value & 1n);
        value >>= 1n;
    }
    return output;
}

export function calculateCrc(bytes: readonly number[], params: CrcParameters): bigint {
    const { width, polynomial, initial, xorOut, reflectInput, reflectOutput } = params;
    const mask = (1n << BigInt(width)) - 1n;
    let register = initial;
    for (const byte of bytes) {
        const input = reflectInput ? reflect(BigInt(byte), 8) : BigInt(byte);
        for (let bit = 7; bit >= 0; bit--) {
            const feedback = ((register >> BigInt(width - 1)) ^ (input >> BigInt(bit))) & 1n;
            register = (register << 1n) & mask;
            if (feedback) register ^= polynomial;
        }
    }
    if (reflectOutput) register = reflect(register, width);
    return register ^ xorOut;
}

export function checksumBytes(value: string, mode: 'text' | 'hex'): { bytes: number[]; error?: never } | { error: string; bytes?: never } {
    if (mode === 'hex') {
        if (!value.trim()) return { bytes: [] };
        const bytes = parseHexBytes(value);
        return bytes ? { bytes } : { error: 'Enter complete hexadecimal byte pairs, separated by spaces or commas if needed.' };
    }
    if ([...value].some(char => {
        const code = char.codePointAt(0)!;
        return code >= 0xD800 && code <= 0xDFFF;
    })) return { error: 'Text contains an unpaired UTF-16 surrogate.' };
    return { bytes: Array.from(new TextEncoder().encode(value)) };
}

export function compareCrc(expected: string, result: bigint, width: number): 'empty' | 'invalid' | 'match' | 'mismatch' {
    const value = expected.trim().replace(/^0x/i, '');
    if (!expected.trim()) return 'empty';
    if (!/^[0-9a-f]{1,16}$/i.test(value)) return 'invalid';
    const number = BigInt('0x' + value);
    if (number >= 1n << BigInt(width)) return 'invalid';
    return number === result ? 'match' : 'mismatch';
}

export function calculateLuhn(input: string, mode: 'verify' | 'generate'): { digits: string; sum: number; checkDigit: string; valid: boolean } | { error: string } {
    const digits = input.replace(/[\s-]/g, '');
    if (!/^\d+$/.test(digits)) return { error: 'Enter digits, spaces or hyphens only.' };
    if (mode === 'verify' && digits.length < 2) return { error: 'Enter at least two digits, including the check digit.' };
    const body = mode === 'verify' ? digits.slice(0, -1) : digits;
    let sum = 0;
    for (let i = body.length - 1; i >= 0; i--) {
        let digit = Number(body[i]);
        if ((body.length - 1 - i) % 2 === 0) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
        sum += digit;
    }
    const checkDigit = String((10 - sum % 10) % 10);
    const fullSum = sum + Number(mode === 'verify' ? digits[digits.length - 1] : checkDigit);
    return { digits, sum: fullSum, checkDigit, valid: mode === 'verify' ? fullSum % 10 === 0 : true };
}
