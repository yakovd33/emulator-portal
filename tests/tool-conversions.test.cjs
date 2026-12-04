const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/tool-conversions.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exportsObject = {};
const hexSource = fs.readFileSync(path.join(__dirname, '../lib/hex-bytes.ts'), 'utf8');
const hexCompiled = ts.transpileModule(hexSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const hexExports = {};
new Function('exports', hexCompiled)(hexExports);
new Function('exports', 'require', compiled)(exportsObject, name => name === './hex-bytes' ? hexExports : require(name));
const { calculateTool } = exportsObject;
const output = (id, value, options = {}) => calculateTool(id, value, options).outputs.map(item => item.value);

test('octal converts large signed integers without losing precision and rejects invalid digits', () => {
    assert.deepEqual(output('octal-converter', '755'), ['111101101', '1ED', '493']);
    assert.equal(output('octal-converter', '-' + '7'.repeat(21))[2], '-9223372036854775807');
    assert.match(calculateTool('octal-converter', '128', {}).error, /octal/);
});

test('BCD and decimal codes round-trip leading zeros and reject invalid groups', () => {
    for (const [id, code] of [['bcd-converter', undefined], ['excess-3-aiken', 'excess3'], ['excess-3-aiken', 'aiken']]) {
        const options = { mode: 'encode', code };
        const encoded = output(id, '0123456789', options)[0];
        assert.equal(output(id, encoded, { ...options, mode: 'decode' })[0], '0123456789');
    }
    assert.equal(output('excess-3-aiken', '9', { mode: 'encode', code: 'aiken' })[0], '1111');
    assert.match(calculateTool('bcd-converter', '1010', { mode: 'decode' }).error, /not valid/);
    assert.match(calculateTool('bcd-converter', '000', { mode: 'decode' }).error, /4-bit/);
});

test('Gray conversion preserves width and works in both directions', () => {
    const gray = output('gray-code', '001101', { mode: 'encode' })[0];
    assert.equal(gray, '001011');
    assert.equal(output('gray-code', gray, { mode: 'decode' })[0], '001101');
    assert.ok(calculateTool('gray-code', '120', { mode: 'encode' }).error);
});

test('ASCII and percent encoding handle controls, Unicode, and invalid input correctly', () => {
    assert.deepEqual(output('ascii-converter', 'A\n'), ['41 0A', '01000001 00001010']);
    assert.ok(calculateTool('ascii-converter', 'é', {}).error);
    assert.equal(output('url-encoder', 'é +', { mode: 'encode' })[0], '%C3%A9%20%2B');
    assert.equal(output('url-encoder', '%C3%A9+%20', { mode: 'decode' })[0], 'é+ ');
    assert.ok(calculateTool('url-encoder', '%FF', { mode: 'decode' }).error);
});

test('Unicode inspector preserves supplementary characters and rejects unpaired surrogates', () => {
    assert.match(output('unicode-inspector', 'Aé😀')[0], /U\+1F600  UTF-8: F0 9F 98 80  UTF-16: D83D DE00/);
    assert.ok(calculateTool('unicode-inspector', '\uD800', {}).error);
});

test('Base32 and Bitcoin Base58 round-trip UTF-8 and preserve leading zero bytes', () => {
    const b32 = { mode: 'encode', alphabet: 'base32' };
    const b58 = { mode: 'encode', alphabet: 'base58' };
    assert.equal(output('base32-base58', 'Hello', b32)[0], 'JBSWY3DP');
    assert.equal(output('base32-base58', 'f', b32)[0], 'MY======');
    assert.equal(output('base32-base58', 'Hello', b58)[0], '9Ajdvzr');
    for (const options of [b32, b58]) {
        const original = '\0\0é😀';
        const encoded = output('base32-base58', original, options)[0];
        assert.equal(output('base32-base58', encoded, { ...options, mode: 'decode' })[0], original);
    }
    assert.ok(calculateTool('base32-base58', 'MZ======', { ...b32, mode: 'decode' }).error);
    assert.ok(calculateTool('base32-base58', '0', { ...b58, mode: 'decode' }).error);
    assert.ok(calculateTool('base32-base58', '74======', { ...b32, mode: 'decode' }).error);
});

test('HTML entity encoding and decoding use HTML5 references without executing markup', () => {
    assert.equal(output('html-entities', '<a>&', { mode: 'encode' })[0], '&lt;a&gt;&amp;');
    assert.equal(output('html-entities', '&NotEqualTilde; &#x1F600; &bogus;', { mode: 'decode' })[0], '≂̸ 😀 &bogus;');
    assert.equal(output('html-entities', '&copy', { mode: 'decode' })[0], '&copy');
});

test('hex and Unicode escapes round-trip Unicode and reject malformed sequences', () => {
    const utf8 = { mode: 'encode', format: 'utf8' };
    const utf16 = { mode: 'encode', format: 'utf16' };
    assert.equal(output('escape-sequences', 'é😀', utf8)[0], '\\xC3\\xA9\\xF0\\x9F\\x98\\x80');
    assert.equal(output('escape-sequences', '😀', utf16)[0], '\\uD83D\\uDE00');
    for (const options of [utf8, utf16]) {
        const encoded = output('escape-sequences', ' é😀\n', options)[0];
        assert.equal(output('escape-sequences', encoded, { ...options, mode: 'decode' })[0], ' é😀\n');
    }
    assert.equal(output('escape-sequences', '\\u{1F600}\\n', { ...utf8, mode: 'decode' })[0], '😀\n');
    for (const invalid of ['\\xC3', '\\uD800', '\\u{110000}', '\\q']) assert.ok(calculateTool('escape-sequences', invalid, { ...utf8, mode: 'decode' }).error);
});

test('raw video and camera storage calculate active bandwidth and retention', () => {
    const video = { height: '1080', refresh: '60', depth: '24' };
    assert.deepEqual(output('video-bandwidth', '1920', video).slice(0, 2), ['2.985984', '373.248']);
    assert.ok(calculateTool('video-bandwidth', '1920.5', video).error);
    assert.ok(calculateTool('video-bandwidth', '1920', { ...video, refresh: '1e-323' }).error);
    const camera = { bitrate: '4', hours: '24', days: '30', capacity: '8' };
    assert.deepEqual(output('camera-storage', '4', camera), ['172.8', '5.184', '46.296296']);
    assert.ok(calculateTool('camera-storage', '4', { ...camera, hours: '25' }).error);
});

test('RGB565 packs and expands channels, exposing quantization', () => {
    assert.deepEqual(output('rgb565-converter', '#FF8040', { mode: 'encode' }), ['FC08', '1111110000001000', '#FF8242']);
    assert.deepEqual(output('rgb565-converter', 'F800', { mode: 'decode' }), ['F800', '1111100000000000', '#FF0000']);
    assert.ok(calculateTool('rgb565-converter', '#abc', { mode: 'encode' }).error);
});

test('hex dump keeps byte order, offsets, nonprintable bytes and C output', () => {
    const values = output('hex-dump', '0x48 69 00');
    assert.match(values[0], /^00000000  48 69 00\s+\|Hi\.\|$/);
    assert.equal(values[1], 'const uint8_t data[] = { 0x48, 0x69, 0x00 };');
    assert.match(output('hex-dump', '00'.repeat(17))[0], /00000010/);
    assert.ok(calculateTool('hex-dump', 'ABC', {}).error);
});

test('storage and data rates use exact decimal and binary unit factors', () => {
    assert.equal(output('data-size', '1', { from: 'MiB', to: 'MB' })[0], '1.048576');
    assert.equal(output('data-size', '9007199254740993', { from: 'byte', to: 'bit' })[0], '72057594037927944');
    assert.equal(output('data-rate', '100', { from: 'Mbps', to: 'MB/s' })[0], '12.5');
    assert.equal(output('data-rate', '1', { from: 'MiB/s', to: 'bps' })[0], '8388608');
    assert.ok(calculateTool('data-size', '-1', { from: 'byte', to: 'bit' }).error);
    assert.ok(calculateTool('data-size', '1', { from: 'unknown', to: 'bit' }).error);
});

test('arbitrary bases preserve integer precision and distinguish case above base 36', () => {
    assert.equal(output('arbitrary-base', 'a', { from: '62', to: '10' })[0], '36');
    assert.equal(output('arbitrary-base', 'a', { from: '16', to: '10' })[0], '10');
    assert.equal(output('arbitrary-base', '-18446744073709551615', { from: '10', to: '16' })[0], '-FFFFFFFFFFFFFFFF');
    assert.ok(calculateTool('arbitrary-base', '2', { from: '2', to: '10' }).error);
    assert.ok(calculateTool('arbitrary-base', 'ſ', { from: '36', to: '10' }).error);
});

test('two’s complement reports signed overflow and wraps at 8 and 64 bits', () => {
    assert.deepEqual(output('twos-complement', '120', { width: '8', operation: 'add', operand: '20' }), ['-116', '10001100', '8C', 'Yes (exact result: 140)']);
    assert.equal(output('twos-complement', '-128', { width: '8', operation: 'subtract', operand: '1' })[0], '127');
    assert.equal(output('twos-complement', '-9223372036854775808', { width: '64', operation: 'subtract', operand: '1' })[0], '9223372036854775807');
    assert.ok(calculateTool('twos-complement', '128', { width: '8', operation: 'add', operand: '0' }).error);
});

test('one’s complement and sign-magnitude distinguish negative zero and enforce their range', () => {
    assert.deepEqual(output('ones-complement', '-5', { width: '8' }), ['11111010', '10000101']);
    assert.deepEqual(output('ones-complement', '-0', { width: '8' }), ['11111111', '10000000']);
    assert.deepEqual(output('ones-complement', '0', { width: '8' }), ['00000000', '00000000']);
    assert.ok(calculateTool('ones-complement', '-128', { width: '8' }).error);
});

test('parity and XOR LRC handle even, odd and byte input', () => {
    assert.equal(output('parity-bit', '1011001', { parity: 'even' })[0], '0');
    assert.equal(output('parity-bit', '1011001', { parity: 'odd' })[0], '1');
    assert.deepEqual(output('parity-bit', 'FF 01 AB', { parity: 'lrc' }), ['55', '01010101']);
    assert.ok(calculateTool('parity-bit', 'F', { parity: 'lrc' }).error);
});

test('RGB888 formats primary and achromatic colors and rejects invalid hex', () => {
    assert.deepEqual(output('rgb888-converter', '#FF0000'), ['#FF0000', 'rgb(255, 0, 0)', 'hsl(0deg, 100%, 50%)', '0%, 100%, 100%, 0%']);
    assert.deepEqual(output('rgb888-converter', '000000').slice(2), ['hsl(0deg, 0%, 0%)', '0%, 0%, 0%, 100%']);
    assert.ok(calculateTool('rgb888-converter', 'FFF', {}).error);
});

test('ceramic capacitor codes decode supported multipliers and reject unsupported markings', () => {
    assert.deepEqual(output('capacitor-code', '104'), ['100000', '100', '0.1']);
    assert.deepEqual(output('capacitor-code', '472'), ['4700', '4.7', '0.0047']);
    assert.ok(calculateTool('capacitor-code', '109', {}).error);
});

test('resistor and capacitor networks use the correct series and parallel rules', () => {
    assert.deepEqual(output('resistor-network', '1000, 2200'), ['3200', '687.5']);
    assert.deepEqual(output('capacitor-network', '10, 20'), ['6.6666667', '30']);
    assert.ok(calculateTool('resistor-network', '0, 1', {}).error);
    assert.ok(calculateTool('capacitor-network', '1e-320, 1e-320', {}).error);
});

test('RC and single-LED calculations validate input and display expected physical quantities', () => {
    assert.deepEqual(output('rc-filter', '10000', { capacitance: '10' }), ['1591.5494', '100']);
    assert.deepEqual(output('led-resistor', '9', { forward: '2', current: '20' }), ['350', '0.14']);
    assert.ok(calculateTool('led-resistor', '2', { forward: '2', current: '20' }).error);
    assert.ok(calculateTool('rc-filter', '1e300', { capacitance: '1e300' }).error);
});

test('RL and LC calculations convert units and reject invalid or extreme values', () => {
    assert.deepEqual(output('rl-filter', '1000', { inductance: '10' }), ['15915.494', '10']);
    assert.deepEqual(output('lc-resonance', '10', { capacitance: '100' }), ['159154.94']);
    assert.ok(calculateTool('rl-filter', '0', { inductance: '10' }).error);
    assert.ok(calculateTool('lc-resonance', '1e-320', { capacitance: '1e-320' }).error);
});

test('555 astable and monostable use the ideal threshold equations', () => {
    const astable = output('timer-astable', '1000', { r2: '10000', capacitance: '100' }).map(Number);
    assert.ok(Math.abs(astable[0] - 1 / (Math.LN2 * 21000 * 100e-9)) < 0.0001);
    assert.ok(Math.abs(astable[1] - 100 * 11000 / 21000) < 0.00001);
    assert.ok(Math.abs(astable[2] - Math.LN2 * 11000 * 100e-9 * 1000) < 1e-8);
    assert.ok(Math.abs(astable[3] - Math.LN2 * 10000 * 100e-9 * 1000) < 1e-8);
    assert.equal(output('timer-monostable', '100000', { capacitance: '10' })[0], '1.0986123');
    assert.ok(calculateTool('timer-astable', '1', { r2: '-1', capacitance: '10' }).error);
    assert.ok(calculateTool('timer-monostable', '1e300', { capacitance: '1e300' }).error);
});

test('op-amp gain distinguishes polarity and handles attenuation', () => {
    assert.equal(output('opamp-gain', '10000', { resistor: '1000', topology: 'noninverting' })[0], '11');
    assert.deepEqual(output('opamp-gain', '10000', { resistor: '1000', topology: 'inverting' }), ['-10', '20']);
    assert.deepEqual(output('opamp-gain', '100', { resistor: '1000', topology: 'inverting' }), ['-0.1', '-20']);
    assert.ok(calculateTool('opamp-gain', '1', { resistor: '0', topology: 'inverting' }).error);
});

test('ideal ADC and DAC calculations respect code range and reference span', () => {
    assert.deepEqual(output('adc-resolution', '5', { bits: '10' }), ['1024', '1023', '4.8828125', '2.4414063']);
    assert.equal(output('adc-resolution', '5', { bits: '32' })[1], '4294967295');
    assert.deepEqual(output('dac-output', '128', { bits: '8', reference: '3.3' }), ['1.65', '0.012890625', '255']);
    assert.equal(output('dac-output', '0', { bits: '8', reference: '3.3' })[0], '0');
    assert.equal(output('dac-output', '255', { bits: '8', reference: '3.3' })[0], '3.2871094');
    assert.ok(calculateTool('dac-output', '256', { bits: '8', reference: '3.3' }).error);
    assert.ok(calculateTool('adc-resolution', '5', { bits: '33' }).error);
});

test('Nyquist calculation folds aliases and handles the boundary and zero', () => {
    assert.deepEqual(output('nyquist-aliasing', '1200', { sampleRate: '1000' }), ['500', '200', 'Yes']);
    assert.deepEqual(output('nyquist-aliasing', '500', { sampleRate: '1000' }), ['500', '500', 'No']);
    assert.deepEqual(output('nyquist-aliasing', '0', { sampleRate: '1000' }), ['500', '0', 'No']);
    assert.ok(calculateTool('nyquist-aliasing', '-1', { sampleRate: '1000' }).error);
    assert.ok(calculateTool('nyquist-aliasing', '1e-999', { sampleRate: '1000' }).error);
});

test('dBm conversion supports negative levels and resistive load validation', () => {
    assert.deepEqual(output('dbm-converter', '0', { impedance: '50' }), ['0.001', '1', '0.2236068']);
    assert.deepEqual(output('dbm-converter', '-10', { impedance: '100' }), ['0.0001', '0.1', '0.1']);
    assert.ok(calculateTool('dbm-converter', '0', { impedance: '0' }).error);
    assert.ok(calculateTool('dbm-converter', '-9999', { impedance: '50' }).error);
});

test('battery estimates use average current and validate usable capacity', () => {
    assert.deepEqual(output('battery-life', '2000', { current: '100', usable: '80' }), ['16', '0.66666667']);
    assert.deepEqual(output('battery-life', '2000', { current: '100', usable: '100' }), ['20', '0.83333333']);
    assert.ok(calculateTool('battery-life', '2000', { current: '100', usable: '101' }).error);
    assert.ok(calculateTool('battery-life', '2000', { current: '0', usable: '80' }).error);
});
