import { hmac } from '@noble/hashes/hmac';
import { sha256, sha512 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import { decodeBase64, utf8Text } from './base64';
import { checksumBytes } from './checksums';
import { parseHexBytes } from './hex-bytes';

export const keyToolIds = ['hmac-generator', 'jwt-decoder', 'uuid-generator', 'password-hash', 'classical-ciphers', 'password-entropy'] as const;
export type KeyToolId = typeof keyToolIds[number];
export function isKeyToolId(id: string): id is KeyToolId {
    return keyToolIds.some(tool => tool === id);
}

export function isWellFormedText(value: string): boolean {
    return ![...value].some(char => {
        const code = char.codePointAt(0)!;
        return code >= 0xD800 && code <= 0xDFFF;
    });
}

export function calculateHmac(algorithm: 'sha256' | 'sha512', key: string, keyMode: 'text' | 'hex', message: string, messageMode: 'text' | 'hex'): { value: string; error?: never } | { error: string; value?: never } {
    const keyBytes = checksumBytes(key, keyMode);
    if (keyBytes.error !== undefined) return { error: `Key: ${keyBytes.error}` };
    const messageBytes = checksumBytes(message, messageMode);
    if (messageBytes.error !== undefined) return { error: `Message: ${messageBytes.error}` };
    const digest = hmac(algorithm === 'sha256' ? sha256 : sha512, Uint8Array.from(keyBytes.bytes), Uint8Array.from(messageBytes.bytes));
    return { value: bytesToHex(digest) };
}

function decodeBase64Url(value: string): Uint8Array | null {
    if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) return null;
    const standard = value.replace(/-/g, '+').replace(/_/g, '/');
    return decodeBase64(standard.padEnd(Math.ceil(standard.length / 4) * 4, '='));
}

function jsonObject(segment: string): Record<string, unknown> | null {
    const bytes = decodeBase64Url(segment);
    if (!bytes) return null;
    const text = utf8Text(bytes);
    if (text === null) return null;
    try {
        const value: unknown = JSON.parse(text);
        return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
    } catch (issue) {
        if (!(issue instanceof SyntaxError)) throw issue;
        return null;
    }
}

export function decodeJwt(value: string): { header: Record<string, unknown>; payload: Record<string, unknown>; error?: never } | { error: string; header?: never; payload?: never } {
    const token = value.trim();
    if (token.length > 16384) return { error: 'Token is limited to 16,384 characters.' };
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1]) return { error: 'Enter a three-part compact JWT. Encrypted five-part JWE tokens are not supported.' };
    const header = jsonObject(parts[0]);
    const payload = jsonObject(parts[1]);
    if (!header || !payload || decodeBase64Url(parts[2]) === null) return { error: 'Enter canonical Base64URL segments containing UTF-8 JSON objects and a valid signature segment.' };
    return { header, payload };
}

export function jwtTime(value: unknown): string | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const date = new Date(value * 1000);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type Cipher = 'caesar' | 'rot13' | 'vigenere' | 'xor';
export function calculateCipher(cipher: Cipher, direction: 'encode' | 'decode', input: string, key: string, shift: string): { value: string; error?: never } | { error: string; value?: never } {
    if (cipher === 'xor') {
        if (!key || !isWellFormedText(key)) return { error: 'Enter a valid non-empty UTF-8 key.' };
        const keyBytes = new TextEncoder().encode(key);
        const bytes = direction === 'encode'
            ? isWellFormedText(input) ? Array.from(new TextEncoder().encode(input)) : null
            : input.trim() ? parseHexBytes(input) : [];
        if (!bytes) return { error: direction === 'encode' ? 'Text contains an invalid Unicode character.' : 'Enter complete hexadecimal byte pairs.' };
        if (bytes.length > 4096) return { error: 'XOR input is limited to 4,096 bytes.' };
        const converted = Uint8Array.from(bytes, (byte, index) => byte ^ keyBytes[index % keyBytes.length]);
        if (direction === 'encode') return { value: Array.from(converted, byte => byte.toString(16).toUpperCase().padStart(2, '0')).join(' ') };
        const decoded = utf8Text(converted);
        return decoded === null ? { error: 'The decoded bytes are not valid UTF-8 text.' } : { value: decoded };
    }
    if (cipher === 'vigenere' && !/^[A-Za-z]+$/.test(key)) return { error: 'Enter a Vigenère key using ASCII letters A–Z.' };
    if (cipher === 'caesar' && (!/^[+-]?\d+$/.test(shift) || !Number.isSafeInteger(Number(shift)))) return { error: 'Enter a whole-number Caesar shift.' };
    const fixedShift = cipher === 'rot13' ? 13 : cipher === 'caesar' ? ((Number(shift) % 26) + 26) % 26 : 0;
    let position = 0;
    const value = input.replace(/[A-Za-z]/g, letter => {
        const base = letter >= 'a' ? 97 : 65;
        const amount = cipher === 'vigenere' ? key.toUpperCase().charCodeAt(position++ % key.length) - 65 : fixedShift;
        const delta = direction === 'encode' ? amount : -amount;
        return String.fromCharCode(base + ((letter.charCodeAt(0) - base + delta + 26) % 26));
    });
    return { value };
}

export type CharacterPool = { lower: boolean; upper: boolean; digits: boolean; symbols: boolean; space: boolean };
export function estimateEntropy(value: string, pool: CharacterPool, rate: string): { bits: number; logGuesses: number; logSeconds: number; poolSize: number; error?: never } | { error: string; bits?: never; logGuesses?: never; logSeconds?: never; poolSize?: never } {
    if (!value) return { error: 'Enter a test value to estimate.' };
    const size = (pool.lower ? 26 : 0) + (pool.upper ? 26 : 0) + (pool.digits ? 10 : 0) + (pool.symbols ? 32 : 0) + (pool.space ? 1 : 0);
    if (!size) return { error: 'Select at least one character group.' };
    for (const char of value) {
        const code = char.codePointAt(0)!;
        if (code > 126 || code < 32) return { error: 'This model supports printable ASCII characters only.' };
        const permitted = code >= 97 && code <= 122 ? pool.lower : code >= 65 && code <= 90 ? pool.upper : code >= 48 && code <= 57 ? pool.digits : code === 32 ? pool.space : pool.symbols;
        if (!permitted) return { error: 'The value contains characters outside the selected pool.' };
    }
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(rate.trim())) return { error: 'Enter a positive finite guessing rate.' };
    const guessesPerSecond = Number(rate);
    if (!Number.isFinite(guessesPerSecond) || guessesPerSecond <= 0) return { error: 'Enter a positive finite guessing rate.' };
    const bits = value.length * Math.log2(size);
    const logGuesses = bits * Math.LOG10E * Math.LN2;
    const logAverage = logGuesses < 15 ? Math.log10((10 ** logGuesses + 1) / 2) : logGuesses - Math.log10(2);
    return { bits, logGuesses, logSeconds: logAverage - Math.log10(guessesPerSecond), poolSize: size };
}

export function scientificFromLog(log: number): string {
    if (log < 0) return (10 ** log).toPrecision(3);
    if (log < 6) return Number((10 ** log).toPrecision(3)).toLocaleString('en-US');
    const exponent = Math.floor(log);
    return `${(10 ** (log - exponent)).toPrecision(3)}e${exponent}`;
}
