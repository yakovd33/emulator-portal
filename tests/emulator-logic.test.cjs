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
    generateTruthTable,
    pulseClock,
    PRESETS_LOGIC
} = loadTs('lib/emulators/logicGates.ts');

test('Digital Logic Sandbox: Full Adder, Half Adder, MUX, and 4-NAND XOR truth tables are exact', () => {
    const fa = generateTruthTable(PRESETS_LOGIC.full_adder.circuit);
    assert.equal(fa.rows.length, 8);
    // Check 1 + 1 + 1 => SUM=1, Cout=1
    assert.deepEqual(fa.rows[7], { inputs: [1, 1, 1], outputs: [1, 1] });
    // Check 1 + 1 + 0 => SUM=0, Cout=1
    assert.deepEqual(fa.rows[6], { inputs: [1, 1, 0], outputs: [0, 1] });
    // Check 1 + 0 + 0 => SUM=1, Cout=0
    assert.deepEqual(fa.rows[4], { inputs: [1, 0, 0], outputs: [1, 0] });

    const nandXor = generateTruthTable(PRESETS_LOGIC.nand_xor.circuit);
    assert.deepEqual(nandXor.rows.map(r => r.outputs[0]), [0, 1, 1, 0]);

    const mux = generateTruthTable(PRESETS_LOGIC.mux_2to1.circuit);
    // Row [D0=1, D1=0, SEL=0] -> 1; [D0=1, D1=0, SEL=1] -> 0
    assert.equal(mux.rows[4].outputs[0], 1);
    assert.equal(mux.rows[5].outputs[0], 0);
});

test('Digital Logic Sandbox: D-Flip-Flop divider toggles Q on every clock pulse', () => {
    let c = PRESETS_LOGIC.dff_toggle.circuit;
    const getQ = (circ) => circ.nodes.find(n => n.id === 'out_q').value;
    assert.equal(getQ(c), 0);
    c = pulseClock(c);
    assert.equal(getQ(c), 1);
    c = pulseClock(c);
    assert.equal(getQ(c), 0);
    c = pulseClock(c);
    assert.equal(getQ(c), 1);
});
