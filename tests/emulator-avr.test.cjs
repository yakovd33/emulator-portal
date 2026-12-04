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
    assembleAVR,
    createInitialStateAVR,
    stepAVR,
    PRESETS_AVR
} = loadTs('lib/emulators/avr.ts');

function runToHalt(code, maxSteps = 5000) {
    const asm = assembleAVR(code);
    assert.equal(asm.ok, true, `Expected clean AVR assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialStateAVR(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepAVR(state, asm);
        steps++;
    }
    assert.equal(state.halted, true, 'Expected AVR program to halt');
    return { asm, state, steps };
}

test('AVR: all 5 presets assemble cleanly and produce expected hardware results', () => {
    // 1) Arduino blink & PORTD chaser
    const r1 = runToHalt(PRESETS_AVR.arduino_blink.code);
    assert.equal(r1.state.io[0x04], 0x20); // DDRB bit 5 set
    assert.equal(r1.state.io[0x05], 0x00); // PORTB bit 5 cleared at end
    assert.equal(r1.state.io[0x0b], 0x80); // Last PORTD output was 0x80

    // 2) Hardware MUL & ADIW: 15*12 + 50 = 230 (0x00E6)
    const r2 = runToHalt(PRESETS_AVR.math_mul.code);
    assert.equal(r2.state.sram[0], 0xe6);
    assert.equal(r2.state.sram[1], 0x00);
    assert.equal(r2.state.io[0x0b], 0xe6);

    // 3) SRAM array sum via Z+: 10+20+30+40 = 100 (0x64) at 0x0110
    const r3 = runToHalt(PRESETS_AVR.sram_sum.code);
    assert.equal(r3.state.regs[19], 100);
    assert.equal(r3.state.sram[0x10], 100);

    // 4) Factorial 5! = 120 (0x78)
    const r4 = runToHalt(PRESETS_AVR.factorial.code);
    assert.equal(r4.state.regs[17], 120);
    assert.equal(r4.state.sram[0], 120);

    // 5) Timer0 increments TCNT0 while running
    const r5 = runToHalt(PRESETS_AVR.timer0.code);
    assert.ok(r5.state.io[0x26] > 0, 'Expected Timer0 TCNT0 to advance');
    assert.ok(r5.state.sram[0] > 0, 'Expected sampled TCNT0 stored in SRAM');
});

test('AVR: reports unknown instructions and handles SREG flags & skip ops', () => {
    const code = [
        '.ORG 0x0000',
        'LDI R16, 0x7F',
        'INC R16',       // 0x80 -> V=1, N=1, Z=0
        'LDI R17, 0x80',
        'CPSE R16, R17', // Equal -> skip next instruction
        'LDI R18, 0xFF', // Skipped!
        'LDI R19, 0x42',
        'BREAK'
    ].join('\n');
    const { state } = runToHalt(code);
    assert.equal(state.sreg.V, true);
    assert.equal(state.sreg.N, true);
    assert.equal(state.regs[18], 0x00);
    assert.equal(state.regs[19], 0x42);

    const bad = assembleAVR('BADOP R16, 1\n.ORG ZZZ');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.filter(d => d.severity === 'error').length, 2);
});
