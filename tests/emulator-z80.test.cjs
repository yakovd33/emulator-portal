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
    assembleZ80,
    createInitialZ80State,
    stepZ80,
    PRESETS_Z80
} = loadTs('lib/emulators/z80.ts');

function runToHalt(code, maxSteps = 2000) {
    const asm = assembleZ80(code);
    assert.equal(asm.ok, true, `Expected clean Z80 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialZ80State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepZ80(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('Z80: all 5 presets assemble cleanly and produce expected register, memory, and port results', () => {
    const s1 = runToHalt(PRESETS_Z80.block_ldir.code);
    assert.deepEqual(Array.from(s1.memory.slice(0x2010, 0x2016)), [0x11, 0x22, 0x33, 0x44, 0x55, 0x5a]);
    assert.equal(s1.ports[0x00], 0x5a);

    const s2 = runToHalt(PRESETS_Z80.shadow_exx.code);
    assert.equal(s2.ports[0x00], 0x99);
    assert.equal(s2.ports[0x01], 0x42);
    assert.equal(s2.Ap, 0x99);
    assert.equal((s2.Bp << 8) | s2.Cp, 0x1122);

    const s3 = runToHalt(PRESETS_Z80.ix_struct.code);
    assert.equal(s3.memory[0x2003], 0x50);
    assert.equal(s3.ports[0x00], 0x50);

    const s4 = runToHalt(PRESETS_Z80.djnz_chaser.code);
    assert.equal(s4.A, 0x80);
    assert.equal(s4.ports[0x00], 0x80);

    const s5 = runToHalt(PRESETS_Z80.subroutine_sum.code);
    assert.equal(s5.A, 100);
    assert.equal(s5.memory[0x2010], 100);
});

test('Z80: diagnostics catch unknown opcodes and undefined jump targets', () => {
    const bad = assembleZ80('FOOBAR A, 1\nJP MISSING_LABEL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
