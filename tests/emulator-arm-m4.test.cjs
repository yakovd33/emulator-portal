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
    assembleArmM4,
    createInitialArmM4State,
    stepArmM4,
    PRESETS_ARM_M4
} = loadTs('lib/emulators/armM4.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleArmM4(code);
    assert.equal(asm.ok, true, `Expected clean Cortex-M4F assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialArmM4State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepArmM4(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('STM32 / ARM Cortex-M4F: all 5 presets assemble cleanly and produce expected FPU, DSP, SIMD, and STM32 MMIO results', () => {
    const s1 = runToHalt(PRESETS_ARM_M4.fpu_vector_norm.code);
    assert.equal(s1.fpu[4], 13);
    assert.equal(s1.regs[1], 13);
    assert.equal(s1.gpioaOdr, 13);

    const s2 = runToHalt(PRESETS_ARM_M4.dsp_fir_mac.code);
    assert.equal(s2.regs[0], 185);
    assert.equal(s2.regs[3], 127);
    assert.equal(s2.flags.Q, true);
    assert.equal(s2.gpioaOdr, 127);

    const s3 = runToHalt(PRESETS_ARM_M4.simd_sadd16.code);
    assert.equal(s3.regs[2], 0x00150028);
    assert.equal(s3.regs[5], 0x7fff7fff);

    const s4 = runToHalt(PRESETS_ARM_M4.fpu_threshold.code);
    assert.equal(s4.fpu[4], 2.5);
    assert.equal(s4.gpioaOdr, 0xf0);

    const s5 = runToHalt(PRESETS_ARM_M4.stm32_rcc_nvic.code);
    assert.equal(s5.rccAhb1Enr, 1);
    assert.equal(s5.nvicIser0, 0x40);
    assert.equal(s5.gpioaOdr, 0x55);
    assert.equal(s5.regs[6], 25);
});

test('STM32 / ARM Cortex-M4F: diagnostics catch unknown opcodes and undefined branch labels', () => {
    const bad = assembleArmM4('VFOO.F32 S0, S1\nBGT MISSING_LBL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
