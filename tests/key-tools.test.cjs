const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const bcrypt = require('bcryptjs');

function compile(name, localRequire = require) {
    const source = fs.readFileSync(path.join(__dirname, '../lib', name + '.ts'), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const exports = {};
    new Function('exports', 'require', compiled)(exports, localRequire);
    return exports;
}

const hexBytes = compile('hex-bytes');
const base64 = compile('base64');
const checksums = compile('checksums', name => name === './hex-bytes' ? hexBytes : require(name));
const modules = { './hex-bytes': hexBytes, './base64': base64, './checksums': checksums };
const keys = compile('key-tools', name => modules[name] ?? require(name));
const passwords = compile('password-tools', name => name === './key-tools' ? keys : modules[name] ?? require(name));
const identifiers = compile('identifiers');

test('HMAC handles both algorithms, text and hexadecimal bytes', () => {
    for (const algorithm of ['sha256', 'sha512']) {
        const expected = crypto.createHmac(algorithm, Buffer.from([0, 255, 17])).update(Buffer.from('é\n')).digest('hex');
        assert.equal(keys.calculateHmac(algorithm, '00 ff 11', 'hex', 'é\n', 'text').value, expected);
        assert.equal(keys.calculateHmac(algorithm, '', 'text', '', 'hex').value, crypto.createHmac(algorithm, '').update('').digest('hex'));
    }
    assert.ok(keys.calculateHmac('sha256', 'f', 'hex', '', 'text').error);
    assert.ok(keys.calculateHmac('sha256', '', 'text', '\ud800', 'text').error);
});

test('JWT decoding rejects malformed or noncanonical segments and does not require a signature', () => {
    const segment = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const header = segment({ alg: 'none' });
    const payload = segment({ sub: 'é', exp: 0 });
    assert.deepEqual(keys.decodeJwt(`${header}.${payload}.`), { header: { alg: 'none' }, payload: { sub: 'é', exp: 0 } });
    assert.equal(keys.jwtTime(0), '1970-01-01T00:00:00.000Z');
    assert.equal(keys.jwtTime('0'), null);
    for (const token of [`${header}.${payload}.A`, `${header}.${payload}.AB`, `${header}.${payload}.=`, `${header}.${payload}.a.b.c`, `${segment([])}.${payload}.`]) {
        assert.ok(keys.decodeJwt(token).error, token);
    }
});

test('identifier generation and inspection preserve versions, variants and timestamps', () => {
    const time = 1700000000123;
    const random = new Uint8Array(16).fill(0xff);
    for (const [kind, label] of [['uuid-v1', 'UUID v1'], ['uuid-v4', 'UUID v4'], ['uuid-v7', 'UUID v7'], ['ulid', 'ULID']]) {
        const value = identifiers.generateIdentifier(kind, time, random);
        const result = identifiers.inspectIdentifier(value);
        assert.equal(result.kind, label);
        assert.equal(result.timestamp, kind === 'uuid-v4' ? null : new Date(time).toISOString());
        if (kind === 'uuid-v1') assert.equal(parseInt(value.slice(24, 26), 16) & 1, 1);
    }
    assert.ok(identifiers.inspectIdentifier('80000000000000000000000000').error);
    assert.ok(identifiers.inspectIdentifier('00000000-0000-4000-0000-000000000000').error);
    assert.throws(() => identifiers.generateIdentifier('ulid', 2 ** 48, random), RangeError);
});

test('password inputs, bcrypt and PBKDF2 enforce their limits and produce compatible outputs', async () => {
    assert.equal(passwords.validateTestPassword('é'.repeat(36), true), null);
    assert.ok(passwords.validateTestPassword('é'.repeat(37), true));
    assert.ok(passwords.validateTestPassword('\ud800', false));
    const hash = await bcrypt.hash('test password', 4);
    assert.equal(passwords.validateBcryptHash(hash), null);
    assert.equal(await bcrypt.compare('test password', hash), true);
    assert.equal(await bcrypt.compare('incorrect', hash), false);
    assert.ok(passwords.validateBcryptHash(hash.replace('$04$', '$17$')));
    assert.ok(passwords.parsePbkdf2Settings('', '1').error);
    assert.ok(passwords.parsePbkdf2Settings('01', '1000001').error);
    const settings = passwords.parsePbkdf2Settings('00 ff 11', '100');
    for (const [algorithm, nodeAlgorithm] of [['SHA-256', 'sha256'], ['SHA-512', 'sha512']]) {
        assert.equal(await passwords.derivePbkdf2(crypto.webcrypto, 'päss', settings.salt, settings.iterations, algorithm), crypto.pbkdf2Sync('päss', Buffer.from([0, 255, 17]), 100, 32, nodeAlgorithm).toString('hex'));
    }
});

test('ciphers round-trip and reject invalid keys or XOR bytes', () => {
    for (const cipher of ['caesar', 'rot13', 'vigenere', 'xor']) {
        const plain = 'Hello, café 😀!';
        const encoded = keys.calculateCipher(cipher, 'encode', plain, 'KEY', '-3');
        assert.equal(keys.calculateCipher(cipher, 'decode', encoded.value, 'KEY', '-3').value, plain, cipher);
    }
    assert.equal(keys.calculateCipher('vigenere', 'encode', 'ATTACK AT DAWN', 'LEMON', '0').value, 'LXFOPV EF RNHR');
    assert.ok(keys.calculateCipher('vigenere', 'encode', 'text', 'A1', '0').error);
    assert.ok(keys.calculateCipher('xor', 'decode', 'abc', 'key', '0').error);
    assert.ok(keys.calculateCipher('xor', 'encode', '\ud800', 'key', '0').error);
    assert.ok(keys.calculateCipher('xor', 'encode', 'a'.repeat(4097), 'key', '0').error);
});

test('entropy model validates its pool, input and guessing rate', () => {
    const pool = { lower: true, upper: false, digits: false, symbols: false, space: false };
    const result = keys.estimateEntropy('abc', pool, '1000');
    assert.equal(result.poolSize, 26);
    assert.equal(result.bits, 3 * Math.log2(26));
    assert.ok(Math.abs(result.logSeconds - Math.log10((26 ** 3 + 1) / 2 / 1000)) < 1e-12);
    assert.ok(keys.estimateEntropy('abc1', pool, '1000').error);
    assert.ok(keys.estimateEntropy('é', pool, '1000').error);
    assert.ok(keys.estimateEntropy('abc', pool, '0').error);
    assert.ok(keys.estimateEntropy('abc', { ...pool, lower: false }, '1000').error);
});
