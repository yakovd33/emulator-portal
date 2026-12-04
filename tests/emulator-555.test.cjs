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
    compute555Metrics,
    createInitial555State,
    step555State,
    generateSteadyWaveform,
    PRESETS_555
} = loadTs('lib/emulators/timer555.ts');

test('555 Timer: astable analytical formulas match standard NE555 equations', () => {
    const params = PRESETS_555.blink_1hz.params; // R1=1k, R2=68k, C=10uF, Vcc=5V
    const m = compute555Metrics(params);

    const expectedTHigh = Math.LN2 * (1000 + 68000) * 10e-6;
    const expectedTLow = Math.LN2 * 68000 * 10e-6;
    const expectedFreq = 1 / (expectedTHigh + expectedTLow);
    const expectedDuty = (expectedTHigh / (expectedTHigh + expectedTLow)) * 100;

    assert.ok(Math.abs(m.vThreshold - 10 / 3) < 1e-6);
    assert.ok(Math.abs(m.vTrigger - 5 / 3) < 1e-6);
    assert.ok(Math.abs(m.tHigh - expectedTHigh) < 1e-6);
    assert.ok(Math.abs(m.tLow - expectedTLow) < 1e-6);
    assert.ok(Math.abs(m.frequency - expectedFreq) < 1e-4);
    assert.ok(Math.abs(m.dutyCycle - expectedDuty) < 1e-3);
});

test('555 Timer: bypass diode allows <= 50% duty cycle and monostable computes 1.1*R1*C', () => {
    const pwm50 = compute555Metrics(PRESETS_555.pwm_50.params);
    assert.ok(Math.abs(pwm50.dutyCycle - 50) < 0.05);

    const pwm25 = compute555Metrics(PRESETS_555.pwm_25.params);
    assert.ok(pwm25.dutyCycle < 30 && pwm25.dutyCycle > 20);

    const mono = compute555Metrics(PRESETS_555.oneshot_1s.params); // R1=100k, C=10uF
    const expectedPulse = Math.log(3) * 100_000 * 10e-6; // ~1.0986s
    assert.ok(Math.abs(mono.tHigh - expectedPulse) < 1e-5);
});

test('555 Timer: time-domain integrator oscillates between 1/3 Vcc and 2/3 Vcc in astable and fires one-shot in monostable', () => {
    // Astable oscillation check
    const astableParams = PRESETS_555.pwm_50.params;
    const astableMetrics = compute555Metrics(astableParams);
    let state = createInitial555State(astableParams);
    let sawHigh = false;
    let sawLow = false;
    const dt = astableMetrics.period / 40;
    for (let i = 0; i < 80; i++) {
        state = step555State(state, astableParams, dt);
        if (state.flipFlopQ) sawHigh = true;
        else sawLow = true;
    }
    assert.equal(sawHigh, true);
    assert.equal(sawLow, true);

    const steady = generateSteadyWaveform(astableParams, astableMetrics.period * 2, 100, 'rising');
    assert.equal(steady.length, 100);
    assert.equal(steady[0].vOut, astableParams.vcc);

    // Monostable trigger & timeout check
    const monoParams = PRESETS_555.oneshot_1s.params;
    const monoMetrics = compute555Metrics(monoParams);
    let mState = createInitial555State(monoParams);
    assert.equal(mState.flipFlopQ, false);

    // Fire trigger pulse
    mState = { ...mState, triggerPulseRem: 0.02 };
    mState = step555State(mState, monoParams, 0.05);
    assert.equal(mState.flipFlopQ, true, 'Output should go HIGH immediately after trigger');

    // Step past pulse width (~1.1s)
    for (let i = 0; i < 30; i++) {
        mState = step555State(mState, monoParams, monoMetrics.tHigh / 20);
    }
    assert.equal(mState.flipFlopQ, false, 'Monostable output should return LOW after pulse width');

    // Bistable SET and RESET check
    const biParams = PRESETS_555.bistable_latch.params;
    let bState = createInitial555State(biParams);
    bState = step555State({ ...bState, triggerBtnLow: true }, biParams, 0.01);
    assert.equal(bState.flipFlopQ, true);
    bState = step555State({ ...bState, triggerBtnLow: false, resetBtnLow: true }, biParams, 0.01);
    assert.equal(bState.flipFlopQ, false);
});
