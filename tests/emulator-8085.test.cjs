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
    assemble8085,
    createInitialState8085,
    step8085,
    PRESETS_8085
} = loadTs('lib/emulators/8085.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assemble8085(code);
    assert.equal(asm.ok, true, `Expected clean assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialState8085(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = step8085(state);
        steps++;
    }
    assert.equal(state.halted, true, 'Expected program to halt within step budget');
    return { asm, state, steps };
}

test('8085: all preset programs assemble cleanly and produce expected results', () => {
    // 1) 16-bit addition: 1234H + 0F88H = 21BCH stored at 2050H..2051H and ports 00H/01H
    const r1 = runToHalt(PRESETS_8085.add16.code);
    assert.equal(r1.state.H, 0x21);
    assert.equal(r1.state.L, 0xbc);
    assert.equal(r1.state.memory[0x2050], 0xbc);
    assert.equal(r1.state.memory[0x2051], 0x21);
    assert.equal(r1.state.ports[0x00], 0xbc);
    assert.equal(r1.state.ports[0x01], 0x21);

    // 2) Array sum: 10H + 20H + 15H + 05H + 30H = 7AH at 2010H
    const r2 = runToHalt(PRESETS_8085.array_sum.code);
    assert.equal(r2.state.A, 0x7a);
    assert.equal(r2.state.memory[0x2010], 0x7a);
    assert.equal(r2.state.ports[0x00], 0x7a);

    // 3) Bubble sort: [42H, 15H, 38H, 09H] -> [09H, 15H, 38H, 42H]
    const r3 = runToHalt(PRESETS_8085.bubble_sort.code);
    assert.deepEqual(
        Array.from(r3.state.memory.slice(0x2000, 0x2004)),
        [0x09, 0x15, 0x38, 0x42]
    );
    assert.equal(r3.state.ports[0x00], 0x09);

    // 4) Factorial: 5! = 120 = 78H at 2050H
    const r4 = runToHalt(PRESETS_8085.factorial.code);
    assert.equal(r4.state.A, 0x78);
    assert.equal(r4.state.memory[0x2050], 0x78);

    // 5) LED chaser finishes after 8 rotations back to 01H
    const r5 = runToHalt(PRESETS_8085.led_chaser.code);
    assert.equal(r5.state.A, 0x01);
    assert.equal(r5.state.ports[0x00], 0x80);
    assert.equal(r5.state.ports[0x01], 0x7f);
});

test('8085: ALU flags, DAA, PUSH/POP PSW, and error diagnostics work accurately', () => {
    const code = [
        'ORG 0000H',
        'LXI SP, 20FFH',
        'MVI A, 28H',
        'ADI 17H',       // 28H + 17H = 3FH, AC = 0
        'DAA',           // BCD 28 + 17 = 45 (45H)
        'MOV B, A',
        'STC',
        'PUSH PSW',
        'XRA A',
        'POP PSW',
        'HLT'
    ].join('\n');
    const { state } = runToHalt(code);
    assert.equal(state.B, 0x45);
    assert.equal(state.A, 0x45);
    assert.equal(state.flags.CY, true);

    const bad = assemble8085('FOOBAR A, B\nMOV M, M\nJMP UNDEFINED_LBL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.filter(d => d.severity === 'error').length, 3);
});
