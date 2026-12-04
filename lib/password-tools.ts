import { bytesToHex } from '@noble/hashes/utils';
import { parseHexBytes } from './hex-bytes';
import { isWellFormedText } from './key-tools';

export function validateTestPassword(password: string, bcrypt: boolean): string | null {
    if (!password) return 'Enter a test password.';
    if (!isWellFormedText(password)) return 'The password contains an invalid Unicode character.';
    if (bcrypt && new TextEncoder().encode(password).length > 72) return 'Bcrypt passwords are limited to 72 UTF-8 bytes; this value would be truncated.';
    return null;
}

export function parsePbkdf2Settings(saltHex: string, iterations: string): { salt: Uint8Array; iterations: number; error?: never } | { error: string; salt?: never; iterations?: never } {
    const salt = parseHexBytes(saltHex);
    if (!salt || salt.length > 64) return { error: 'Enter 1 to 64 bytes of hexadecimal salt.' };
    if (!/^\d+$/.test(iterations) || Number(iterations) < 1 || Number(iterations) > 1000000) return { error: 'Iterations must be a whole number from 1 to 1,000,000.' };
    return { salt: Uint8Array.from(salt), iterations: Number(iterations) };
}

export async function derivePbkdf2(crypto: Crypto, password: string, salt: Uint8Array, iterations: number, algorithm: 'SHA-256' | 'SHA-512'): Promise<string> {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: algorithm, salt: Uint8Array.from(salt), iterations }, key, 256);
    return bytesToHex(new Uint8Array(bits));
}

export function validateBcryptHash(value: string): string | null {
    if (!/^\$2[aby]\$(0[4-9]|1[0-6])\$[./A-Za-z0-9]{53}$/.test(value)) return 'Enter a complete bcrypt $2a$, $2b$ or $2y$ hash with cost 4–16.';
    return null;
}
