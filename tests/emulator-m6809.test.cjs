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
    assembleM6809,
    createInitialM6809State,
    stepM6809,
    PRESETS_M6809
} = loadTs('lib/emulators/m6809.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleM6809(code);
    assert.equal(asm.ok, true, `Expected clean 6809 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialM6809State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepM6809(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('Motorola 6809: all 5 presets run cleanly and produce expected MUL, dual-stack, indexed, DP & LEAX results', () => {
    const s1 = runToHalt(PRESETS_M6809.mul_and_abx.code);
    assert.equal((s1.memory[0x0200] << 8) | s1.memory[0x0201], 180);
    assert.equal(s1.X, 0x0204);
    assert.equal((s1.memory[0x0204] << 8) | s1.memory[0x0205], 0xfff6);

    const s2 = runToHalt(PRESETS_M6809.dual_stacks_u_s.code);
    assert.equal(s2.A, 0xaa);
    assert.equal(s2.B, 0x55);
    assert.equal(s2.X, 0x1234);
    assert.equal(s2.Y, 0x1234);
    assert.equal(s2.U, 0x0400);

    const s3 = runToHalt(PRESETS_M6809.indexed_copy.code);
    assert.equal(s3.memory[0x0200], 0x11);
    assert.equal(s3.memory[0x0201], 0x22);
    assert.equal(s3.memory[0x0202], 0x33);
    assert.equal(s3.memory[0x0203], 0x44);

    const s4 = runToHalt(PRESETS_M6809.direct_page_alu.code);
    assert.equal(s4.DP, 0x02);
    assert.equal((s4.memory[0x0210] << 8) | s4.memory[0x0211], 0x1234);
    assert.equal((s4.memory[0x0212] << 8) | s4.memory[0x0213], 0x1200);

    const s5 = runToHalt(PRESETS_M6809.subroutine_leax.code);
    assert.equal(s5.X, 0x0208);
    assert.equal((s5.memory[0x0208] << 8) | s5.memory[0x0209], 42);
});

test('Motorola 6809: diagnostics catch unknown opcodes and undefined branch targets', () => {
    const bad = assembleM6809('BOGUS #$01\nBNE NO_LABEL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
