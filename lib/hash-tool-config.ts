export type HashAlgorithm =
    | 'md5' | 'sha1' | 'sha256' | 'sha384' | 'sha512'
    | 'sha3-224' | 'sha3-256' | 'sha3-384' | 'sha3-512'
    | 'keccak-224' | 'keccak-256' | 'keccak-384' | 'keccak-512'
    | 'blake2b' | 'blake2s' | 'ripemd160';

export const algorithmLabels: Record<HashAlgorithm, string> = {
    md5: 'MD5', sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512',
    'sha3-224': 'SHA3-224', 'sha3-256': 'SHA3-256', 'sha3-384': 'SHA3-384', 'sha3-512': 'SHA3-512',
    'keccak-224': 'Keccak-224', 'keccak-256': 'Keccak-256', 'keccak-384': 'Keccak-384', 'keccak-512': 'Keccak-512',
    blake2b: 'BLAKE2b-512', blake2s: 'BLAKE2s-256', ripemd160: 'RIPEMD-160'
};

export const hashToolAlgorithms = {
    'md5-hash': ['md5'],
    'sha1-hash': ['sha1'],
    'sha256-hash': ['sha256'],
    'sha512-hash': ['sha384', 'sha512'],
    'sha3-hash': ['sha3-256', 'sha3-224', 'sha3-384', 'sha3-512', 'keccak-256', 'keccak-224', 'keccak-384', 'keccak-512'],
    'blake2-hash': ['blake2b', 'blake2s'],
    'ripemd160-hash': ['ripemd160'],
    'file-checksum': ['sha256', 'md5']
} as const satisfies Record<string, readonly HashAlgorithm[]>;

export type HashToolId = keyof typeof hashToolAlgorithms;
export function isHashToolId(id: string): id is HashToolId {
    return Object.hasOwn(hashToolAlgorithms, id);
}
