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
    assembleEsp32,
    createInitialEsp32State,
    stepEsp32,
    getLogicalReg,
    PRESETS_ESP32
} = loadTs('lib/emulators/esp32.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleEsp32(code);
    assert.equal(asm.ok, true, `Expected clean Xtensa assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialEsp32State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepEsp32(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('ESP32 / Xtensa LX6: all 5 presets assemble cleanly and produce expected GPIO, DRAM, Windowed ABI, UART & SAR results', () => {
    const s1 = runToHalt(PRESETS_ESP32.gpio_pwm_blink.code);
    assert.equal(s1.gpioOut, 0x00ff);
    assert.equal(s1.ledcDuty, 248);

    const s2 = runToHalt(PRESETS_ESP32.zero_overhead_loop.code);
    assert.equal(getLogicalReg(s2, 4), 150);
    assert.equal(s2.dram[20], 150);

    const s3 = runToHalt(PRESETS_ESP32.windowed_call.code);
    assert.equal(s3.windowBase, 0);
    assert.equal(getLogicalReg(s3, 6), 84);
    assert.equal(s3.dram[0], 84);
    assert.equal(s3.gpioOut, 84);

    const s4 = runToHalt(PRESETS_ESP32.uart_serial.code);
    assert.equal(s4.uartOutput, 'ESP32 OK!');

    const s5 = runToHalt(PRESETS_ESP32.bitfield_sar.code);
    assert.equal(getLogicalReg(s5, 3), 31);
    assert.equal(getLogicalReg(s5, 4), 0);
    assert.equal(getLogicalReg(s5, 5), 31);
    assert.equal(getLogicalReg(s5, 7), 496);
});

test('ESP32 / Xtensa LX6: diagnostics catch unknown opcodes and undefined branch/loop labels', () => {
    const bad = assembleEsp32('FOOBAR a2, 1\nloop a3, NO_SUCH_END');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});
