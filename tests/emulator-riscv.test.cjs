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
    assembleRV32,
    createInitialStateRV32,
    stepRV32,
    PRESETS_RV32
} = loadTs('lib/emulators/riscv.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleRV32(code);
    assert.equal(asm.ok, true, `Expected clean RV32I assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialStateRV32(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepRV32(state, asm);
        steps++;
    }
    assert.equal(state.halted, true, 'Expected RISC-V program to halt via ECALL');
    return { asm, state, steps };
}

test('RISC-V RV32I: all 5 presets assemble cleanly and produce expected output & hazards', () => {
    // 1) Hello World & Sum = 42
    const r1 = runToHalt(PRESETS_RV32.hello_ecall.code);
    assert.equal(r1.state.consoleOutput, 'Hello from RISC-V RV32I! Sum = 42');
    assert.equal(r1.state.regs[10], 42); // a0

    // 2) Fibonacci 8 numbers
    const r2 = runToHalt(PRESETS_RV32.fibonacci.code);
    assert.equal(r2.state.consoleOutput.trim(), '0 1 1 2 3 5 8 13');

    // 3) Bubble sort signed 32-bit array: [42, -5, 19, 0, 7] -> [-5, 0, 7, 19, 42]
    const r3 = runToHalt(PRESETS_RV32.bubble_sort.code);
    assert.equal(r3.state.consoleOutput, '-5');
    const arrBase = r3.asm.symbols.arr;
    const readW = off =>
        (r3.state.memory[arrBase + off] |
            (r3.state.memory[arrBase + off + 1] << 8) |
            (r3.state.memory[arrBase + off + 2] << 16) |
            (r3.state.memory[arrBase + off + 3] << 24)) | 0;
    assert.deepEqual([0, 4, 8, 12, 16].map(readW), [-5, 0, 7, 19, 42]);

    // 4) Recursive factorial: 6! = 720
    const r4 = runToHalt(PRESETS_RV32.factorial.code);
    assert.equal(r4.state.consoleOutput, '720');
    assert.equal(r4.state.regs[8], 720); // s0

    // 5) Pipeline hazards demo: detects load-use stall & EX->EX forwarding, prints 410
    const r5 = runToHalt(PRESETS_RV32.hazards_demo.code);
    assert.equal(r5.state.consoleOutput, '410');
    assert.ok(r5.state.stalls >= 1, 'Expected at least 1 load-use stall');
    assert.ok(r5.state.forwards >= 1, 'Expected at least 1 forwarding event');
});

test('RISC-V RV32I: x0 stays zero, signed/unsigned shifts work, and errors are reported', () => {
    const code = [
        '.text',
        'main:',
        '  addi zero, zero, 99', // x0 must remain 0
        '  li   t0, -16',
        '  srai t1, t0, 2',      // -4
        '  srli t2, t0, 28',     // 0xF = 15
        '  li   a7, 93',
        '  li   a0, 3',
        '  ecall'
    ].join('\n');
    const { state } = runToHalt(code);
    assert.equal(state.regs[0], 0);
    assert.equal(state.regs[6], -4); // t1
    assert.equal(state.regs[7], 15); // t2
    assert.equal(state.exitCode, 3);

    const bad = assembleRV32('.text\nfakeop x1, x2, x3\ndup:\ndup:\nnop');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.filter(d => d.severity === 'error').length, 2);
});
