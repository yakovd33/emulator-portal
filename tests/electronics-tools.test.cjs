const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLib } = require('./load-lib.cjs');
const { electronicsPages: pages } = loadLib('electronics-tools');

function run(id, values) {
    const page = pages[id];
    return page.calculate(values ?? page.fields.map(field => field.initial));
}

test('color bands distinguish significant digits, fractional multipliers and temperature coefficients', () => {
    assert.equal(run('resistor-four-band').Resistance, '4700 Ω');
    const precise = run('resistor-precision', ['Brown', 'Black', 'Black', 'Silver', 'Brown', 'Red']);
    assert.equal(precise.Resistance, '1 Ω');
    assert.equal(precise['Tolerance range'], '0.99 Ω – 1.01 Ω');
    assert.equal(precise['Temperature coefficient'], '50 ppm/K');
});

test('SMD codes decode numeric, decimal and indexed markings', () => {
    for (const [code, value] of [['472', '4700'], ['1002', '10000'], ['01C', '10000'], ['96X', '97.6'], ['0R22', '0.22'], ['000', '0']])
        assert.equal(run('smd-resistor', [code]).Resistance, value + ' Ω');
    for (const code of ['', '00A', '97C', '22Q']) assert.throws(() => run('smd-resistor', [code]));
});

test('divider matches preferred values and rejects unattainable targets', () => {
    assert.equal(run('voltage-divider', ['10', '1300', '1300', '5', 'E12'])['Matched R1'], '1200 Ω');
    assert.equal(run('voltage-divider', ['10', '1300', '1300', '5', 'E24'])['Matched R1'], '1300 Ω');
    assert.throws(() => run('voltage-divider', ['5', '100', '100', '6', 'E24']));
});

test('amplifiers and regulators account for polarity, reference and bias current', () => {
    assert.equal(run('differential-amplifier')['Ideal output'], '1 V');
    assert.equal(run('differential-amplifier', ['Instrumentation amplifier', '-0.1', '0', '10000', '1000', '1'])['Ideal output'], '-1.1 V');
    assert.equal(run('lm317-regulator')['Nominal output'], '5.036 V');
    assert.equal(run('zener-regulator')['Series resistor'], '276 Ω');
    assert.equal(run('zener-regulator')['No-load Zener dissipation'], '0.1275 W');
});

test('LED strings have separate resistors and voltage gain uses RMS references', () => {
    const led = run('led-array');
    assert.equal(led['Total supply current'], '40 mA');
    assert.equal(led['Resistance per string'], '300 Ω');
    assert.throws(() => run('led-array', ['6', '2', '3', '1', '20']));
    assert.throws(() => run('led-array', ['12', '2', '3', '1.5', '20']));
    assert.equal(run('decibel-gain', ['0.775', '0.775'])['Output in dBu'], '0 dBu');
    assert.equal(run('decibel-gain')['Gain / attenuation'], '-6.0205999 dB');
});

test('PCB models preserve units, layer differences and thermal feasibility', () => {
    assert.equal(run('pcb-trace-width')['Trace width'], '0.30038652 mm');
    assert.ok(parseFloat(run('pcb-trace-width', ['Internal', '1', '10', '35'])['Trace width']) > 0.7);
    assert.equal(run('pcb-via')['Barrel resistance at 20 °C'], '1.0806474 mΩ');
    assert.equal(run('pcb-impedance')['Estimated characteristic impedance'], '50.12394 Ω');
    const stripline = run('pcb-impedance', ['Centered stripline', '0.30', '0.18', '35', '4.2']);
    assert.ok(Math.abs(parseFloat(stripline['Estimated characteristic impedance']) - 29.39) < 0.1);
    assert.equal(run('regulator-thermal')['Power dissipation'], '3.5 W');
    assert.match(run('regulator-thermal', ['12', '5', '2', '100', '110', '4', '1'])['Maximum sink-to-ambient resistance'], /No positive/);
});
