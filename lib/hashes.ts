import { md5, sha1, ripemd160 } from '@noble/hashes/legacy';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2';
import { sha3_224, sha3_256, sha3_384, sha3_512, keccak_224, keccak_256, keccak_384, keccak_512 } from '@noble/hashes/sha3';
import { blake2b, blake2s } from '@noble/hashes/blake2';
import { bytesToHex } from '@noble/hashes/utils';
import type { HashAlgorithm } from './hash-tool-config';

const implementations = {
    md5, sha1, sha256, sha384, sha512,
    'sha3-224': sha3_224, 'sha3-256': sha3_256, 'sha3-384': sha3_384, 'sha3-512': sha3_512,
    'keccak-224': keccak_224, 'keccak-256': keccak_256, 'keccak-384': keccak_384, 'keccak-512': keccak_512,
    blake2b, blake2s, ripemd160
} satisfies Record<HashAlgorithm, { create: () => { update(bytes: Uint8Array): unknown; digest(): Uint8Array; destroy(): void } }>;

export function createHasher(algorithm: HashAlgorithm) {
    return implementations[algorithm].create();
}

export function hashBytes(algorithm: HashAlgorithm, bytes: Uint8Array): string {
    const hasher = createHasher(algorithm);
    hasher.update(bytes);
    return bytesToHex(hasher.digest());
}

export function hashDigest(hasher: ReturnType<typeof createHasher>): string {
    return bytesToHex(hasher.digest());
}

export function compareHash(expected: string, actual: string): 'empty' | 'invalid' | 'match' | 'mismatch' {
    const value = expected.trim();
    if (!value) return 'empty';
    if (value.length !== actual.length || !/^[0-9a-f]+$/i.test(value)) return 'invalid';
    return value.toLowerCase() === actual.toLowerCase() ? 'match' : 'mismatch';
}
