const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/hashes.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const hashes = {};
new Function('exports', 'require', compiled)(hashes, require);

const nodeAlgorithms = {
    md5: 'md5', sha1: 'sha1', sha256: 'sha256', sha384: 'sha384', sha512: 'sha512',
    'sha3-224': 'sha3-224', 'sha3-256': 'sha3-256', 'sha3-384': 'sha3-384', 'sha3-512': 'sha3-512',
    blake2b: 'blake2b512', blake2s: 'blake2s256', ripemd160: 'ripemd160'
};

test('all supported standard hashes match independent crypto results for empty, Unicode and binary input', () => {
    const inputs = [Buffer.alloc(0), Buffer.from('abc'), Buffer.from('é😀\n'), Buffer.from([0, 255, 1, 128, 0])];
    for (const [algorithm, nodeName] of Object.entries(nodeAlgorithms)) {
        for (const bytes of inputs) {
            const expected = crypto.createHash(nodeName).update(bytes).digest('hex');
            assert.equal(hashes.hashBytes(algorithm, bytes), expected, `${algorithm} / ${bytes.toString('hex')}`);
        }
    }
});

test('Keccak-256 matches known vectors and is distinct from standardized SHA3-256', () => {
    assert.equal(hashes.hashBytes('keccak-256', Buffer.alloc(0)), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
    assert.equal(hashes.hashBytes('keccak-256', Buffer.from('abc')), '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
    assert.notEqual(hashes.hashBytes('keccak-256', Buffer.from('abc')), hashes.hashBytes('sha3-256', Buffer.from('abc')));
});

test('incremental hashing preserves bytes across file chunk boundaries', () => {
    const bytes = Buffer.alloc(256 * 1024 + 39);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    for (const algorithm of [...Object.keys(nodeAlgorithms), 'keccak-224', 'keccak-256', 'keccak-384', 'keccak-512']) {
        const hasher = hashes.createHasher(algorithm);
        hasher.update(bytes.subarray(0, 31));
        hasher.update(bytes.subarray(31, 256 * 1024));
        hasher.update(bytes.subarray(256 * 1024));
        assert.equal(hashes.hashDigest(hasher), hashes.hashBytes(algorithm, bytes), algorithm);
    }
});

test('digest comparison accepts uppercase and rejects malformed or incomplete values', () => {
    const digest = hashes.hashBytes('sha256', Buffer.from('abc'));
    assert.equal(hashes.compareHash(' ', digest), 'empty');
    assert.equal(hashes.compareHash(`  ${digest.toUpperCase()}  `, digest), 'match');
    assert.equal(hashes.compareHash(digest.slice(1), digest), 'invalid');
    assert.equal(hashes.compareHash('z'.repeat(64), digest), 'invalid');
    assert.equal(hashes.compareHash('0'.repeat(64), digest), 'mismatch');
});
