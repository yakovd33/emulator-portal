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
    assembleArmM0,
    createInitialArmM0State,
    stepArmM0,
    PRESETS_ARM_M0
} = loadTs('lib/emulators/armM0.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleArmM0(code);
    assert.equal(asm.ok, true, `Expected clean ARM assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialArmM0State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepArmM0(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('ARM Cortex-M0+: all 5 presets assemble cleanly and produce expected GPIO, SRAM, and SysTick results', () => {
    const s1 = runToHalt(PRESETS_ARM_M0.gpio_knight_rider.code);
    assert.equal(s1.gpioOut, 0xff);
    assert.equal(s1.regs[1], 0);

    const s2 = runToHalt(PRESETS_ARM_M0.fib_subroutine.code);
    assert.equal(s2.regs[0], 21);
    assert.equal(s2.gpioOut, 21);
    assert.equal(s2.sram[0], 21);

    const s3 = runToHalt(PRESETS_ARM_M0.systick_counter.code);
    assert.equal(s3.gpioOut, 4);
    assert.ok(s3.sysTick.ticks >= 4);

    const s4 = runToHalt(PRESETS_ARM_M0.sram_array_sum.code);
    assert.equal(s4.regs[1], 150);
    assert.equal(s4.sram[20], 150);

    const s5 = runToHalt(PRESETS_ARM_M0.nested_calls.code);
    assert.equal(s5.regs[0], 30);
    assert.equal(s5.sram[0], 30);
    assert.equal(s5.callStack.length, 0);
});

test('ARM Cortex-M0+: diagnostics catch unknown opcodes and undefined branch labels', () => {
    const bad = assembleArmM0('FOOBAR R0, #1\nBEQ MISSING_LABEL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
