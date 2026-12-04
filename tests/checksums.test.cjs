const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function compile(name, localRequire = require) {
    const source = fs.readFileSync(path.join(__dirname, '../lib', name + '.ts'), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const result = {};
    new Function('exports', 'require', compiled)(result, localRequire);
    return result;
}

const hexBytes = compile('hex-bytes');
const { crcPresets, parseCrcFields, calculateCrc, checksumBytes, compareCrc, calculateLuhn } = compile('checksums', name => name === './hex-bytes' ? hexBytes : require(name));
const check = Buffer.from('123456789');
const crc = fields => {
    const parsed = parseCrcFields(fields);
    assert.ok(parsed.params, parsed.error);
    return calculateCrc(check, parsed.params);
};

test('CRC presets match standard 123456789 check values', () => {
    const vectors = { maxim: 0xA1n, autosar: 0xDFn, modbus: 0x4B37n, xmodem: 0x31C3n, ccitt: 0x29B1n, ieee: 0xCBF43926n };
    for (const [preset, expected] of Object.entries(vectors)) assert.equal(crc(crcPresets[preset].fields), expected, preset);
    const modbus = parseCrcFields(crcPresets.modbus.fields).params;
    assert.equal(calculateCrc([1, 3, 0, 0, 0, 10], modbus), 0xCDC5n);
    assert.equal(calculateCrc([], modbus), 0xFFFFn);
    const ieee = parseCrcFields(crcPresets.ieee.fields).params;
    assert.equal(calculateCrc([], ieee), 0n);
});

test('custom CRC handles narrow and 64-bit widths, mixed reflection and non-palindromic initial values', () => {
    assert.equal(crc({ width: '5', polynomial: '05', initial: '1F', xorOut: '1F', reflectInput: true, reflectOutput: true }), 0x19n);
    assert.equal(crc({ width: '12', polynomial: '80F', initial: '000', xorOut: '000', reflectInput: false, reflectOutput: true }), 0xDAFn);
    assert.equal(crc({ width: '16', polynomial: '1021', initial: 'B2AA', xorOut: '0000', reflectInput: true, reflectOutput: true }), 0x63D0n);
    assert.equal(crc({ width: '64', polynomial: '42F0E1EBA9EA3693', initial: '0', xorOut: '0', reflectInput: false, reflectOutput: false }), 0x6C40DF5F0B497347n);
});

test('CRC input and parameters reject invalid bytes, overflows and malformed values', () => {
    assert.deepEqual(checksumBytes('0x01 FF,0a', 'hex').bytes, [1, 255, 10]);
    assert.deepEqual(checksumBytes('', 'hex').bytes, []);
    assert.deepEqual(checksumBytes('é\n', 'text').bytes, [0xC3, 0xA9, 0x0A]);
    assert.ok(checksumBytes('F', 'hex').error);
    assert.ok(checksumBytes('\uD800', 'text').error);
    const fields = crcPresets.maxim.fields;
    assert.ok(parseCrcFields({ ...fields, width: '65' }).error);
    assert.ok(parseCrcFields({ ...fields, width: '0' }).error);
    assert.ok(parseCrcFields({ ...fields, polynomial: '0x100' }).error);
    assert.ok(parseCrcFields({ ...fields, initial: 'ZZ' }).error);
    assert.equal(compareCrc(' 0x4b37 ', 0x4B37n, 16), 'match');
    assert.equal(compareCrc('10000', 0x4B37n, 16), 'invalid');
    assert.equal(compareCrc('4B36', 0x4B37n, 16), 'mismatch');
});

test('Luhn generates and validates check digits without losing leading zeros', () => {
    const generated = calculateLuhn('7992739871', 'generate');
    assert.equal(generated.checkDigit, '3');
    assert.equal(calculateLuhn('7992 7398-713', 'verify').valid, true);
    assert.equal(calculateLuhn('79927398714', 'verify').valid, false);
    assert.equal(calculateLuhn('49015420323751', 'generate').checkDigit, '8');
    assert.equal(calculateLuhn('490154203237518', 'verify').valid, true);
    assert.equal(calculateLuhn('0000', 'generate').digits, '0000');
    assert.ok(calculateLuhn('3', 'verify').error);
    assert.ok(calculateLuhn('12x', 'generate').error);
});
