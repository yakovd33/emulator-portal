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
    assembleMips32,
    createInitialMipsState,
    stepMips32,
    PRESETS_MIPS32
} = loadTs('lib/emulators/mips32.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleMips32(code);
    assert.equal(asm.ok, true, `Expected clean MIPS32 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialMipsState(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepMips32(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('MIPS32: all 5 presets assemble cleanly and produce expected syscall output, HI/LO, and memory', () => {
    const s1 = runToHalt(PRESETS_MIPS32.hello_syscall.code);
    assert.equal(s1.consoleOut, 'Hello MIPS32! 42 + 8 = 50');

    const s2 = runToHalt(PRESETS_MIPS32.fib_jal.code);
    assert.equal(s2.consoleOut, 'Fib(10) = 55');
    assert.equal(s2.regs[16], 55); // $s0

    const s3 = runToHalt(PRESETS_MIPS32.mult_div_hilo.code);
    assert.equal(s3.consoleOut, '123 * 45 = 5535 | 100 / 7 = 14 rem 2');
    assert.equal(s3.lo, 14);
    assert.equal(s3.hi, 2);

    const s4 = runToHalt(PRESETS_MIPS32.data_array_sum.code);
    assert.equal(s4.consoleOut, '150');
    assert.equal(s4.regs[17], 150); // $s1

    const s5 = runToHalt(PRESETS_MIPS32.stack_swap.code);
    assert.equal(s5.consoleOut, '333');
    assert.equal(s5.regs[16], 222);
    assert.equal(s5.regs[17], 111);
});

test('MIPS32: $zero stays 0 and diagnostics catch bad opcodes & labels', () => {
    const s = runToHalt('.text\nmain:\naddi $zero, $zero, 99\nli $v0, 10\nsyscall');
    assert.equal(s.regs[0], 0);

    const bad = assembleMips32('.text\nBOGUS $t0, $t1\nbeq $t0, $t1, NOWHERE');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
