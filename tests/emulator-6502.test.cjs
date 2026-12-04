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
    assemble6502,
    createInitial6502State,
    step6502,
    PRESETS_6502
} = loadTs('lib/emulators/m6502.ts');

function runToHalt(code, maxSteps = 20000) {
    const asm = assemble6502(code);
    assert.equal(asm.ok, true, `Expected clean 6502 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitial6502State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = step6502(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('MOS 6502: all 5 presets assemble cleanly and produce expected Zero-Page, Stack, and Framebuffer results', () => {
    const s1 = runToHalt(PRESETS_6502.rainbow_bars.code);
    assert.notEqual(s1.memory[0x0200], 0);
    assert.notEqual(s1.memory[0x05ff], 0);

    const s2 = runToHalt(PRESETS_6502.pixel_cross.code);
    assert.equal(s2.memory[0x03e0], 0x03); // Cyan horizontal bar
    assert.equal(s2.memory[0x0210], 0x07); // Yellow vertical bar
    assert.equal(s2.memory[0x03f0], 0x01); // White center pixel

    const s3 = runToHalt(PRESETS_6502.zero_page_sum.code);
    assert.equal(s3.A, 55);
    assert.equal(s3.memory[0x10], 55);
    assert.equal(s3.memory[0x01ff], 55); // Pushed onto Page $01 stack

    const s4 = runToHalt(PRESETS_6502.stack_subroutine.code);
    assert.equal(s4.memory[0x0244], 0x02);
    assert.equal(s4.memory[0x0264], 0x0d);
    assert.equal(s4.SP, 0xff); // Balanced stack after JSR/RTS + PHA/PLA

    const s5 = runToHalt(PRESETS_6502.random_stars.code);
    let litPixels = 0;
    for (let a = 0x0200; a <= 0x05ff; a++) {
        if (s5.memory[a] !== 0) litPixels++;
    }
    assert.ok(litPixels > 50, `Expected PRNG starfield to plot >50 pixels, got ${litPixels}`);
});

test('MOS 6502: diagnostics report unknown mnemonics and undefined branches', () => {
    const bad = assemble6502('NOPE #$01\nBNE NOWHERE');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
