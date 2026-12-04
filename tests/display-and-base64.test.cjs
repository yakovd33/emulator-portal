const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(name) {
    const source = fs.readFileSync(path.join(__dirname, '../lib', name + '.ts'), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const result = {};
    new Function('exports', compiled)(result);
    return result;
}

const { sevenSegment, matrixBytes, bitmapBytes } = load('display-conversions');
const { encodeBase64, decodeBase64, utf8Text, MAX_BASE64_BYTES } = load('base64');

test('seven-segment patterns expose polarity and decimal point', () => {
    assert.deepEqual(sevenSegment('01AF', false, false), [0x3F, 0x06, 0x77, 0x71]);
    assert.deepEqual(sevenSegment('1', true, true), [0x79]);
    assert.equal(sevenSegment('G', false, false), null);
});

test('matrix bytes follow row and column scan, bit order and polarity', () => {
    const pixels = [true, false, false, false, true, true];
    assert.deepEqual(matrixBytes(pixels, 3, 2, false, false, false), [1, 6]);
    assert.deepEqual(matrixBytes(pixels, 3, 2, false, true, false), [4, 3]);
    assert.deepEqual(matrixBytes(pixels, 3, 2, true, false, false), [1, 2, 2]);
    assert.deepEqual(matrixBytes(pixels, 3, 2, false, false, true), [6, 1]);
});

test('bitmap packing respects row padding and vertical pages', () => {
    const pixels = Array(9 * 9).fill(false);
    pixels[0] = true; pixels[8] = true; pixels[8 * 9] = true;
    const xbm = bitmapBytes(pixels, 9, 9, 'xbm');
    assert.equal(xbm.length, 18);
    assert.deepEqual(xbm.slice(0, 2), [1, 1]);
    assert.equal(xbm[16], 1);
    const ssd = bitmapBytes(pixels, 9, 9, 'ssd1306');
    assert.equal(ssd.length, 18);
    assert.equal(ssd[0], 1); assert.equal(ssd[8], 1); assert.equal(ssd[9], 1);
});

test('Base64 handles text, binary, padding, invalid UTF-8 and size limits', () => {
    assert.equal(encodeBase64(new TextEncoder().encode('Hi')), 'SGk=');
    assert.deepEqual(Array.from(decodeBase64(' SGk=\n')), [72, 105]);
    assert.equal(utf8Text(decodeBase64('77u/QQ==')), '\uFEFFA');
    assert.equal(utf8Text(decodeBase64('/w==')), null);
    assert.equal(decodeBase64('TR=='), null);
    assert.equal(decodeBase64('SGk'), null);
    assert.deepEqual(Array.from(decodeBase64('')), []);
    assert.equal(decodeBase64(encodeBase64(new Uint8Array(MAX_BASE64_BYTES + 1))), null);
});
