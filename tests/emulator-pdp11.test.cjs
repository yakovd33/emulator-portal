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
    assemblePdp11,
    createInitialPdp11State,
    stepPdp11,
    PRESETS_PDP11
} = loadTs('lib/emulators/pdp11.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assemblePdp11(code);
    assert.equal(asm.ok, true, `Expected clean PDP-11 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialPdp11State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepPdp11(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('DEC PDP-11: all 5 presets run cleanly and produce expected TTY, SOB, Front-Panel, SWAB & JSR results', () => {
    const s1 = runToHalt(PRESETS_PDP11.tty_hello.code);
    assert.equal(s1.ttyOutput, 'PDP-11!');

    const s2 = runToHalt(PRESETS_PDP11.sob_array_sum.code);
    assert.equal(s2.regs[2], 120); // 8 + 16 + 24 + 32 + 40 = 120 (0170 octal)
    assert.equal(s2.displayReg, 120);

    const s3 = runToHalt(PRESETS_PDP11.front_panel_switches.code);
    // Default switchReg = 0o012345 (0x14E5) -> SWAB -> 0xE514
    assert.equal(s3.displayReg, 0xe514);
    assert.equal(s3.regs[1], 0xe5ff);

    const s4 = runToHalt(PRESETS_PDP11.swab_bit_ops.code);
    assert.equal(s4.regs[0], 0xe514);
    assert.equal(s4.displayReg, 0x00f5);

    const s5 = runToHalt(PRESETS_PDP11.jsr_subroutine.code);
    assert.equal(s5.regs[1], 30); // 3 * 10 = 30 (036 octal)
    assert.equal(s5.displayReg, 30);
});

test('DEC PDP-11: diagnostics catch unknown opcodes and undefined branch targets', () => {
    const bad = assemblePdp11('FOO #1, R0\nSOB R1, NO_LABEL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
