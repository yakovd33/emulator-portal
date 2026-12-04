const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/convert.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exportsObject = {};
new Function('exports', compiled)(exportsObject);
const { convert, convertBase } = exportsObject;

test('converts exactly in all four hexadecimal directions, including large and signed values', () => {
    assert.equal(convertBase('11111111.101', 2, 16).result, 'FF.A');
    assert.equal(convertBase('-ff.a', 16, 2).result, '-11111111.101');
    assert.equal(convertBase('FFFFFFFFFFFFFFFF', 16, 10).result, '18446744073709551615');
    assert.equal(convertBase('-18446744073709551615', 10, 16).result, '-FFFFFFFFFFFFFFFF');
});

test('handles repeating and long finite fractions without copying truncated digits', () => {
    assert.equal(convertBase('0.(3)', 10, 16).result, '0.(5)');
    assert.equal(convertBase('0.(5)', 16, 10).result, '0.(3)');
    const fraction = '0.' + '0'.repeat(16) + '1';
    const binary = convertBase(fraction, 16, 2);
    assert.equal(binary.result, '0.' + '0'.repeat(67) + '1');
    assert.equal(convertBase(binary.result, 2, 16).result, fraction.toUpperCase());
    const truncated = convertBase('0.' + '0'.repeat(52) + '1', 10, 16);
    assert.match(truncated.result, /…$/);
    assert.match(truncated.notice, /first 64/);
});

test('reports invalid digits and retains the existing binary-decimal behavior', () => {
    assert.equal(convertBase('1G', 16, 10).invalid, true);
    assert.equal(convertBase('2', 2, 16).invalid, true);
    assert.equal(convertBase('', 16, 2).invalid, false);
    assert.equal(convert('101010', true).result, '42');
    assert.equal(convert('0.5', false).result, '0.1');
    assert.equal(convert('a', false).invalid, true);
});
