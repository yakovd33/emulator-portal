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
    assembleChip8,
    createInitialChip8State,
    stepChip8,
    PRESETS_CHIP8
} = loadTs('lib/emulators/chip8.ts');

function runToHalt(code, initFn, maxSteps = 5000) {
    const asm = assembleChip8(code);
    assert.equal(asm.ok, true, `Expected clean CHIP-8 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialChip8State(asm);
    if (initFn) initFn(state);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepChip8(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('CHIP-8 / Super-CHIP VM: all 5 presets run cleanly and produce expected display, collision, BCD & keypad results', () => {
    const s1 = runToHalt(PRESETS_CHIP8.draw_invader.code);
    const litPixels1 = s1.display.reduce((acc, p) => acc + p, 0);
    assert.ok(litPixels1 > 60);

    const s2 = runToHalt(PRESETS_CHIP8.font_hex_digits.code);
    assert.equal(s2.V[0], 8);
    assert.ok(s2.display.reduce((acc, p) => acc + p, 0) > 40);

    const s3 = runToHalt(PRESETS_CHIP8.xor_collision.code);
    assert.equal(s3.V[0xf], 1);
    assert.equal(s3.V[4], 1);

    const s4 = runToHalt(PRESETS_CHIP8.bcd_memory.code);
    assert.equal(s4.memory[0x300], 2);
    assert.equal(s4.memory[0x301], 3);
    assert.equal(s4.memory[0x302], 9);
    assert.equal(s4.V[0], 2);
    assert.equal(s4.V[1], 3);
    assert.equal(s4.V[2], 9);

    const s5 = runToHalt(PRESETS_CHIP8.keypad_test.code, st => {
        st.keypad[5] = 1;
    });
    assert.equal(s5.V[5], 1);
});

test('CHIP-8 / Super-CHIP VM: diagnostics catch unknown opcodes and undefined jump labels', () => {
    const bad = assembleChip8('FOOBAR V0, 1\nJP MISSING_LBL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
