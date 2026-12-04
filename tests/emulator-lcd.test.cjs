const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTs(relPath) {
    const source = fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
    }).outputText;
    const exportsObj = {};
    new Function('exports', compiled)(exportsObj);
    return exportsObj;
}

const {
    parseBusScript,
    createInitialLcdBusState,
    stepBusScript,
    pulseEnablePin,
    getVisibleLcdGrid,
    PRESETS_LCD,
    SEG7_CHAR_MAP
} = loadTs('lib/emulators/lcdBus.ts');

function runScript(code, maxSteps = 500) {
    const parsed = parseBusScript(code);
    assert.equal(parsed.ok, true, `Expected clean bus script, got: ${JSON.stringify(parsed.diagnostics)}`);
    let state = createInitialLcdBusState();
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepBusScript(state, parsed);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('LCD Bus Lab: all presets parse cleanly and produce expected DDRAM, CGRAM, and 7-segment states', () => {
    // 1) 8-bit hello world
    const s1 = runScript(PRESETS_LCD.hello_8bit.code);
    assert.equal(s1.displayOn, true);
    assert.equal(s1.busMode, 8);
    const [r0, r1] = getVisibleLcdGrid(s1);
    assert.equal(String.fromCharCode(...r0), 'SILICONBENCH LCD');
    assert.equal(String.fromCharCode(...r1).trim(), 'HD44780 8-BIT!');
    assert.deepEqual(s1.segDigits, [
        SEG7_CHAR_MAP['8'],
        SEG7_CHAR_MAP['0'],
        SEG7_CHAR_MAP['5'],
        SEG7_CHAR_MAP['1']
    ]);

    // 2) 4-bit initialization sequence
    const s2 = runScript(PRESETS_LCD.init_4bit.code);
    assert.equal(s2.busMode, 4);
    assert.equal(s2.displayOn, true);
    assert.equal(s2.blinkOn, true);
    const [r2_0] = getVisibleLcdGrid(s2);
    assert.equal(String.fromCharCode(...r2_0).trim(), '4-BIT BUS READY');

    // 3) Custom CGRAM glyphs
    const s3 = runScript(PRESETS_LCD.custom_cgram.code);
    assert.equal(s3.cgram[2], 0x1f); // Heart row 2
    assert.equal(s3.ddram[0], 0x00); // Heart slot written at DDRAM 0x00

    // 4) Scroll banner returns home
    const s4 = runScript(PRESETS_LCD.scroll_banner.code);
    assert.equal(s4.displayShift, 0);

    // 5) 7-segment demo ends on "BEEF"
    const s5 = runScript(PRESETS_LCD.seg7_demo.code);
    assert.deepEqual(s5.segDigits, [
        SEG7_CHAR_MAP['B'],
        SEG7_CHAR_MAP['E'],
        SEG7_CHAR_MAP['E'],
        SEG7_CHAR_MAP['F']
    ]);
});

test('LCD Bus Lab: pin-level 4-bit nibble latching and script diagnostics work accurately', () => {
    let state = createInitialLcdBusState();
    // Switch to 4-bit mode via 8-bit Function Set 0x28
    state = { ...state, rs: 0, rw: 0, dataBus: 0x28 };
    state = pulseEnablePin(state);
    assert.equal(state.busMode, 4);
    assert.equal(state.twoLines, true);

    // Send Display ON (0x0C) as two 4-bit nibbles: high 0x0 then low 0xC on D7..D4
    state = { ...state, rs: 0, rw: 0, dataBus: 0x00 };
    state = pulseEnablePin(state);
    assert.equal(state.nibbleHigh, 0x0);
    assert.equal(state.displayOn, false);

    state = { ...state, rs: 0, rw: 0, dataBus: 0xc0 };
    state = pulseEnablePin(state);
    assert.equal(state.nibbleHigh, null);
    assert.equal(state.displayOn, true);

    // Invalid script diagnostics
    const bad = parseBusScript('FOO 0x10\nCMD INVALID\nSEG 9 0x3F');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 3);
});
