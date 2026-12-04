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
    assembleStm8,
    createInitialStm8State,
    stepStm8,
    PRESETS_STM8
} = loadTs('lib/emulators/stm8.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleStm8(code);
    assert.equal(asm.ok, true, `Expected clean STM8 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialStm8State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepStm8(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('STM8S / STM8: all 5 presets assemble cleanly and produce expected GPIO, MUL/DIV, BSET, PWM & CALL results', () => {
    const s1 = runToHalt(PRESETS_STM8.gpio_shift.code);
    assert.equal(s1.pbOdr, 0xff);
    assert.equal(s1.X, 0);

    const s2 = runToHalt(PRESETS_STM8.mul_div_16.code);
    assert.equal(s2.X, 25);
    assert.equal(s2.A, 5);
    assert.equal(s2.ram[0x12], 5);

    const s3 = runToHalt(PRESETS_STM8.bit_ops_bset.code);
    assert.equal(s3.pdOdr, 0x81);
    assert.equal(s3.pbOdr, 0x18);

    const s4 = runToHalt(PRESETS_STM8.tim1_pwm.code);
    assert.equal(s4.tim1Ccr1, 248);
    assert.equal(s4.Y, 0);

    const s5 = runToHalt(PRESETS_STM8.subroutine_sum.code);
    assert.equal(s5.A, 100);
    assert.equal(s5.ram[4], 100);
});

test('STM8S / STM8: diagnostics catch unknown opcodes and undefined branch labels', () => {
    const bad = assembleStm8('BOGUS A, #1\nJRNE MISSING_LBL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
