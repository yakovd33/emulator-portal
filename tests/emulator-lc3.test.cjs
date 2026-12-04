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
    assembleLc3,
    createInitialLc3State,
    decodeLc3Word,
    stepLc3,
    PRESETS_LC3
} = loadTs('lib/emulators/lc3.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleLc3(code);
    assert.equal(asm.ok, true, `Expected clean LC-3 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialLc3State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepLc3(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return { asm, state };
}

test('LC-3: all 5 presets assemble cleanly and produce expected registers, memory, and TRAP output', () => {
    const r1 = runToHalt(PRESETS_LC3.hello_puts.code);
    assert.equal(r1.state.consoleOut, 'Hello from LC-3 @ x3000!\n');

    const r2 = runToHalt(PRESETS_LC3.sum_1_to_10.code);
    assert.equal(r2.state.regs[1], 55);
    assert.equal(r2.state.memory[r2.asm.labels.RESULT], 55);

    const r3 = runToHalt(PRESETS_LC3.multiply_subroutine.code);
    assert.equal(r3.state.regs[0], 42);
    assert.equal(r3.state.memory[r3.asm.labels.PRODUCT], 42);

    const r4 = runToHalt(PRESETS_LC3.string_length.code);
    assert.equal(r4.state.regs[2], 12);
    assert.equal(r4.state.memory[r4.asm.labels.STRLEN], 12);
    assert.equal(r4.state.consoleOut, 'SiliconBench');

    const r5 = runToHalt(PRESETS_LC3.ascii_alphabet.code);
    assert.equal(r5.state.consoleOut, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\n');
});

test('LC-3: 16-bit binary decoder and diagnostics work accurately', () => {
    const dec = decodeLc3Word(0x1265); // ADD R1, R1, #5
    assert.equal(dec.name, 'ADD');
    assert.equal(dec.fields[0].bits, '0001');
    assert.equal(dec.fields[4].value, '#5');

    const bad = assembleLc3('.ORIG x3000\nBOGUS R0, R1\nBRp NOWHERE\n.END');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
