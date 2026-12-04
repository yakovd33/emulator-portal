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
    assembleM68k,
    createInitialM68kState,
    stepM68k,
    toggleM68kSupervisor,
    PRESETS_M68K
} = loadTs('lib/emulators/m68k.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleM68k(code);
    assert.equal(asm.ok, true, `Expected clean 68000 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialM68kState(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepM68k(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('Motorola 68000: all 5 presets assemble cleanly and produce expected big-endian RAM and console output', () => {
    const s1 = runToHalt(PRESETS_M68K.hello_trap.code);
    assert.equal(s1.consoleOut, 'Motorola 68000 Big-Endian! 16 + 32 = 48');
    assert.equal(s1.D[1], 48);

    const s2 = runToHalt(PRESETS_M68K.big_endian_copy.code);
    assert.equal(s2.memory[0x2000], 0xde);
    assert.equal(s2.memory[0x2001], 0xad);
    assert.equal(s2.memory[0x2002], 0xbe);
    assert.equal(s2.memory[0x2003], 0xef);
    // Swapped $BEEFDEAD stored at $200A..$200D
    assert.equal(s2.memory[0x200a], 0xbe);
    assert.equal(s2.memory[0x200b], 0xef);
    assert.equal(s2.memory[0x200c], 0xde);
    assert.equal(s2.memory[0x200d], 0xad);

    const s3 = runToHalt(PRESETS_M68K.fibonacci_bsr.code);
    assert.equal(s3.D[1], 55);
    assert.equal(s3.consoleOut, '55');
    assert.equal(s3.memory[0x2003], 55); // Big-endian LSB of 32-bit 55 at $2000..$2003

    const s4 = runToHalt(PRESETS_M68K.dbra_sum.code);
    assert.equal(s4.D[1], 150);
    assert.equal(s4.consoleOut, '150');

    const s5 = runToHalt(PRESETS_M68K.mulu_factorial.code);
    assert.equal(s5.D[1], 720);
    assert.equal(s5.consoleOut, '720');
});

test('Motorola 68000: USP/SSP dual stack switching and diagnostics work accurately', () => {
    const asm = assembleM68k('ORG $1000\nNOP\nSTOP');
    let state = createInitialM68kState(asm);
    assert.equal(state.flags.S, true);
    assert.equal(state.A[7], 0xf000);
    state = toggleM68kSupervisor(state);
    assert.equal(state.flags.S, false);
    assert.equal(state.A[7], 0xe000);

    const bad = assembleM68k('ORG $1000\nINVALID.L D0, D1\nBRA MISSING');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
