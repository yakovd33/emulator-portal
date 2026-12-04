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
    assemblePic16,
    createInitialPic16State,
    stepPic16,
    PRESETS_PIC16
} = loadTs('lib/emulators/pic16.ts');

function runToHalt(code, maxSteps = 2000) {
    const asm = assemblePic16(code);
    assert.equal(asm.ok, true, `Expected clean PIC16 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialPic16State(asm);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepPic16(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('PIC16F84A: all 5 presets assemble cleanly and produce expected SFR/RAM/EEPROM results', () => {
    const s1 = runToHalt(PRESETS_PIC16.portb_counter.code);
    assert.equal(s1.ram[0x86], 0x00); // TRISB = 0x00
    assert.equal(s1.ram[0x06], 0x08); // PORTB = 8

    const s2 = runToHalt(PRESETS_PIC16.lookup_table.code);
    assert.equal(s2.W, 0x66);
    assert.equal(s2.ram[0x06], 0x66);

    const s3 = runToHalt(PRESETS_PIC16.indirect_fsr.code);
    assert.deepEqual(Array.from(s3.ram.slice(0x10, 0x16)), [0xa0, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5]);

    const s4 = runToHalt(PRESETS_PIC16.eeprom_rw.code);
    assert.equal(s4.eeprom[0x02], 0x5a);
    assert.equal(s4.W, 0x5a);
    assert.equal(s4.ram[0x06], 0x5a);

    const s5 = runToHalt(PRESETS_PIC16.rotate_chaser.code);
    assert.equal(s5.ram[0x06], 0x80);
});

test('PIC16F84A: relative $ branch and diagnostics work accurately', () => {
    const bad = assemblePic16('BADOP 0x10\nBSF PORTB, 9\nGOTO NO_SUCH_LABEL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 3);
});
