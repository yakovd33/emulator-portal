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
    assemble8086,
    createInitialState8086,
    physicalAddress8086,
    step8086,
    PRESETS_8086
} = loadTs('lib/emulators/8086.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assemble8086(code);
    assert.equal(asm.ok, true, `Expected clean assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialState8086(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = step8086(state, asm);
        steps++;
    }
    assert.equal(state.halted, true, 'Expected program to halt within step budget');
    assert.equal(state.runtimeError, null, `Unexpected runtime error: ${state.runtimeError}`);
    return { asm, state, steps };
}

test('8086: all preset programs assemble cleanly and produce expected results', () => {
    // 1) Hello World via INT 21H + AX=123AH
    const r1 = runToHalt(PRESETS_8086.hello_dos.code);
    assert.match(r1.state.consoleOutput, /Hello from Intel 8086 \/ x86-16!/);
    assert.equal(r1.state.AX, 0x123a);
    assert.equal(r1.state.exitCode, 0);

    // 2) MUL / DIV decimal print: 123 * 45 = 5535
    const r2 = runToHalt(PRESETS_8086.mul_div_print.code);
    assert.equal(r2.state.consoleOutput, '5535');

    // 3) Bubble sort: [42H, 15H, 38H, 09H, 2AH] -> [09H, 15H, 2AH, 38H, 42H]
    const r3 = runToHalt(PRESETS_8086.bubble_sort.code);
    const arrAddr = physicalAddress8086(r3.state.DS, r3.asm.symbols.ARR);
    assert.deepEqual(
        Array.from(r3.state.memory.slice(arrAddr, arrAddr + 5)),
        [0x09, 0x15, 0x2a, 0x38, 0x42]
    );

    // 4) Recursive factorial with BP stack frames: 6! = 720 (02D0H)
    const r4 = runToHalt(PRESETS_8086.factorial_frame.code);
    assert.equal(r4.state.AX, 720);
    const resAddr = physicalAddress8086(r4.state.DS, r4.asm.symbols.RESULT);
    const storedWord = r4.state.memory[resAddr] | (r4.state.memory[resAddr + 1] << 8);
    assert.equal(storedWord, 720);

    // 5) String copy with REP MOVSB + INT 21H
    const r5 = runToHalt(PRESETS_8086.string_rep.code);
    assert.equal(r5.state.consoleOutput, 'x86-16 String!');
});

test('8086: 8/16-bit register splits, shifts, signed flags, and diagnostics work accurately', () => {
    const code = [
        'ORG 0100H',
        'MOV AX, 7FFFH',
        'ADD AX, 0001H',   // 8000H -> SF=1, OF=1, CF=0
        'MOV BL, 0F0H',
        'SAR BL, 1',       // F8H (sign-extended)
        'MOV AH, 4CH',
        'MOV AL, 07H',
        'INT 21H'
    ].join('\n');
    const { state } = runToHalt(code);
    assert.equal(state.flags.OF, true);
    assert.equal(state.flags.SF, true);
    assert.equal(state.BX & 0xff, 0xf8);
    assert.equal(state.exitCode, 7);

    const bad = assemble8086('ORG 0100H\nUNKNOWN_OP AX, BX\nDUP_LBL:\nDUP_LBL:\nNOP');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.filter(d => d.severity === 'error').length, 2);
});
