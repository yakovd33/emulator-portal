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
    assembleWasm,
    createInitialWasmState,
    stepWasm,
    PRESETS_WASM
} = loadTs('lib/emulators/wasm.ts');

function runToHalt(code, maxSteps = 10000) {
    const asm = assembleWasm(code);
    assert.equal(asm.ok, true, `Expected clean WAT assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialWasmState(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepWasm(state);
        steps++;
    }
    assert.equal(state.halted, true);
    assert.equal(state.trapMessage, null);
    return state;
}

test('WebAssembly (WAT): all 5 presets run cleanly and produce expected stack, memory, and console outputs', () => {
    const s1 = runToHalt(PRESETS_WASM.stack_fib.code);
    assert.equal(s1.consoleOutput.trim(), '55');
    assert.equal(s1.memory[0], 55);

    const s2 = runToHalt(PRESETS_WASM.recursive_fact.code);
    assert.equal(s2.consoleOutput.trim(), '720');
    assert.equal(s2.memory[0] | (s2.memory[1] << 8), 720);

    const s3 = runToHalt(PRESETS_WASM.linear_memory_hello.code);
    assert.equal(s3.consoleOutput, 'Hello, Wasm!');

    const s4 = runToHalt(PRESETS_WASM.f32_hypotenuse.code);
    assert.equal(s4.consoleOutput.trim(), '5');
    assert.equal(s4.memory[4], 5);

    const s5 = runToHalt(PRESETS_WASM.bitwise_popcnt.code);
    assert.equal(s5.consoleOutput.trim(), '14\n8');
    assert.equal(s5.memory[0], 14);
    assert.equal(s5.memory[4], 8);
});

test('WebAssembly (WAT): diagnostics catch unknown opcodes and undefined function calls', () => {
    const bad = assembleWasm('func $main\n  i32.bogus\n  call $missing_fn\nend');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
