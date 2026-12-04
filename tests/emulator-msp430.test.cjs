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
    assembleMsp430,
    createInitialMsp430State,
    stepMsp430,
    PRESETS_MSP430
} = loadTs('lib/emulators/msp430.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleMsp430(code);
    assert.equal(asm.ok, true, `Expected clean MSP430 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialMsp430State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepMsp430(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('TI MSP430: all 5 presets assemble cleanly and produce expected GPIO, RAM, Timer_A, LPM & Call results', () => {
    const s1 = runToHalt(PRESETS_MSP430.p1_led_chaser.code);
    assert.equal(s1.p1Dir, 0xff);
    assert.equal(s1.p1Out, 0xff);
    assert.equal(s1.lpmMode, 'LPM4');

    const s2 = runToHalt(PRESETS_MSP430.ram_array_sum.code);
    assert.equal(s2.regs[6], 150);
    assert.equal(s2.ram[0x10], 150);
    assert.equal(s2.lpmMode, 'LPM0');

    const s3 = runToHalt(PRESETS_MSP430.timer_a_counter.code);
    assert.equal(s3.taccr0, 12);
    assert.ok(s3.timerTicks >= 1);
    assert.equal(s3.lpmMode, 'LPM3');

    const s4 = runToHalt(PRESETS_MSP430.swpb_sxt_bits.code);
    assert.equal(s4.regs[4], 0x3412);
    assert.equal(s4.regs[5], 0xff85);
    assert.equal(s4.regs[6], 0x00c5);
    assert.equal(s4.p1Out, 0xc5);

    const s5 = runToHalt(PRESETS_MSP430.subroutine_call.code);
    assert.equal(s5.regs[14], 42);
    assert.equal(s5.ram[0], 42);
    assert.equal(s5.p1Out, 42);
});

test('TI MSP430: diagnostics catch unknown opcodes and undefined jump labels', () => {
    const bad = assembleMsp430('FOO.W #1, R4\nJNZ MISSING_LBL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
