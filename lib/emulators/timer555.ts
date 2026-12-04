export type Timer555Mode = 'astable' | 'monostable' | 'bistable';
export type TriggerEdge = 'rising' | 'falling' | 'auto' | 'free';

export interface Timer555Params {
    mode: Timer555Mode;
    vcc: number;          // Supply voltage in Volts (4.5 - 15)
    r1: number;           // Ohms
    r2: number;           // Ohms (astable only)
    c: number;            // Farads
    bypassDiode: boolean; // Diode across R2 in astable mode (allows <50% duty)
    cvOverride: number | null; // Optional Pin 5 Control Voltage override (V); null = 2/3 Vcc
}

export interface Timer555Metrics {
    vThreshold: number;   // Pin 6 threshold (2/3 Vcc or CV)
    vTrigger: number;     // Pin 2 trigger (1/3 Vcc or CV/2)
    tHigh: number;        // Seconds (astable high time or monostable pulse width)
    tLow: number;         // Seconds (astable low time, 0 in monostable/bistable)
    period: number;       // Seconds (0 in monostable/bistable)
    frequency: number;    // Hz (0 in monostable/bistable)
    dutyCycle: number;    // 0..100 %
    avgVoltage: number;   // Average Pin 3 output voltage
    rCharge: number;      // Effective charging resistance
    rDischarge: number;   // Effective discharging resistance
}

export interface ScopeSample {
    t: number;     // Time in seconds
    vOut: number;  // Pin 3 output voltage
    vCap: number;  // Pin 2/6 capacitor voltage
    vTrig: number; // Pin 2 trigger input (for monostable/bistable)
}

export interface Timer555State {
    time: number;
    vc: number;               // Capacitor voltage (V)
    flipFlopQ: boolean;       // Internal SR latch output (true = HIGH)
    vOut: number;             // Pin 3 voltage (V)
    dischargeOn: boolean;     // Pin 7 open-collector discharge transistor active
    upperComp: boolean;       // Pin 6 > V_TH
    lowerComp: boolean;       // Pin 2 < V_TR
    triggerBtnLow: boolean;   // User holding Pin 2 LOW (active-low)
    resetBtnLow: boolean;     // User holding Pin 4 LOW (active-low)
    monostableArmed: boolean; // Tracks active one-shot cycle
    triggerPulseRem: number;  // Remaining duration (s) of synthetic trigger pulse
    samples: ScopeSample[];
}

export interface Timer555Preset {
    label: string;
    description: string;
    params: Timer555Params;
}

export const PRESETS_555: Record<string, Timer555Preset> = {
    blink_1hz: {
        label: '1 Hz LED Blinker (Astable)',
        description: 'Classic 555 LED flasher (~1.05 Hz, 50.4% duty) with R1=1kΩ, R2=68kΩ, C=10µF.',
        params: {
            mode: 'astable',
            vcc: 5,
            r1: 1_000,
            r2: 68_000,
            c: 10e-6,
            bypassDiode: false,
            cvOverride: null
        }
    },
    pwm_50: {
        label: '50% Square Wave (Bypass Diode)',
        description: 'Diode across R2 equalizes charge/discharge paths for an exact 50% duty cycle (~72 Hz).',
        params: {
            mode: 'astable',
            vcc: 5,
            r1: 10_000,
            r2: 10_000,
            c: 1e-6,
            bypassDiode: true,
            cvOverride: null
        }
    },
    pwm_25: {
        label: '25% Duty PWM (Bypass Diode)',
        description: 'Sub-50% duty cycle PWM (~108 Hz, 24.8% duty) using a bypass diode across R2.',
        params: {
            mode: 'astable',
            vcc: 9,
            r1: 3_300,
            r2: 10_000,
            c: 1e-6,
            bypassDiode: true,
            cvOverride: null
        }
    },
    audio_440: {
        label: '440 Hz A4 Tone Generator',
        description: 'Audible 440 Hz astable oscillator with R1=1kΩ, R2=15.9kΩ, C=100nF.',
        params: {
            mode: 'astable',
            vcc: 5,
            r1: 1_000,
            r2: 15_900,
            c: 100e-9,
            bypassDiode: false,
            cvOverride: null
        }
    },
    oneshot_1s: {
        label: '1.1s Monostable One-Shot',
        description: 'Press Trigger (Pin 2) to generate a clean 1.10 s debounced output pulse (R1=100kΩ, C=10µF).',
        params: {
            mode: 'monostable',
            vcc: 5,
            r1: 100_000,
            r2: 10_000,
            c: 10e-6,
            bypassDiode: false,
            cvOverride: null
        }
    },
    bistable_latch: {
        label: 'Bistable SR Flip-Flop',
        description: 'Use Trigger (SET) and Reset (RESET) pushbuttons to toggle the internal 555 latch.',
        params: {
            mode: 'bistable',
            vcc: 5,
            r1: 10_000,
            r2: 10_000,
            c: 1e-6,
            bypassDiode: false,
            cvOverride: null
        }
    }
};

export const PINOUT_555 = [
    { pin: 1, name: 'GND', desc: 'Ground reference (0 V).' },
    { pin: 2, name: 'TRIG', desc: 'Active-low Trigger input. Pulls output HIGH when V(Pin 2) < 1/3 Vcc (or CV/2).' },
    { pin: 3, name: 'OUT', desc: 'Push-pull output stage driving loads up to 200 mA.' },
    { pin: 4, name: 'RESET', desc: 'Active-low Master Reset. Forces output LOW when pulled below ~0.7 V.' },
    { pin: 5, name: 'CTRL', desc: 'Control Voltage. Sets upper comparator threshold (default 2/3 Vcc).' },
    { pin: 6, name: 'THRES', desc: 'Threshold input. Resets flip-flop (output LOW) when V(Pin 6) > 2/3 Vcc (or CV).' },
    { pin: 7, name: 'DISCH', desc: 'Open-collector discharge transistor. Shorts capacitor to GND when output is LOW.' },
    { pin: 8, name: 'VCC', desc: 'Positive supply voltage (+4.5 V to +15 V for NE555).' }
];

export function clamp555Params(p: Timer555Params): Timer555Params {
    const vcc = Math.min(15, Math.max(4.5, Number.isFinite(p.vcc) ? p.vcc : 5));
    const r1 = Math.min(10_000_000, Math.max(100, Number.isFinite(p.r1) ? p.r1 : 1000));
    const r2 = Math.min(10_000_000, Math.max(100, Number.isFinite(p.r2) ? p.r2 : 10000));
    const c = Math.min(1e-2, Math.max(1e-9, Number.isFinite(p.c) ? p.c : 10e-6));
    const cvOverride =
        p.cvOverride === null || !Number.isFinite(p.cvOverride)
            ? null
            : Math.min(vcc - 0.5, Math.max(0.8, p.cvOverride));
    return {
        mode: p.mode,
        vcc,
        r1,
        r2,
        c,
        bypassDiode: Boolean(p.bypassDiode),
        cvOverride
    };
}

export function compute555Metrics(raw: Timer555Params): Timer555Metrics {
    const p = clamp555Params(raw);
    const vThreshold = p.cvOverride !== null ? p.cvOverride : (2 / 3) * p.vcc;
    const vTrigger = vThreshold / 2;

    if (p.mode === 'astable') {
        const rCharge = p.bypassDiode ? p.r1 : p.r1 + p.r2;
        const rDischarge = p.r2;
        const chargeRatio = (p.vcc - vTrigger) / Math.max(1e-6, p.vcc - vThreshold);
        const dischargeRatio = vThreshold / Math.max(1e-6, vTrigger);
        const tHigh = rCharge * p.c * Math.log(chargeRatio);
        const tLow = rDischarge * p.c * Math.log(dischargeRatio);
        const period = tHigh + tLow;
        const frequency = period > 0 ? 1 / period : 0;
        const dutyCycle = period > 0 ? (tHigh / period) * 100 : 0;
        const avgVoltage = (dutyCycle / 100) * p.vcc;
        return {
            vThreshold,
            vTrigger,
            tHigh,
            tLow,
            period,
            frequency,
            dutyCycle,
            avgVoltage,
            rCharge,
            rDischarge
        };
    }

    if (p.mode === 'monostable') {
        const ratio = p.vcc / Math.max(1e-6, p.vcc - vThreshold);
        const tHigh = p.r1 * p.c * Math.log(ratio);
        return {
            vThreshold,
            vTrigger,
            tHigh,
            tLow: 0,
            period: 0,
            frequency: 0,
            dutyCycle: 0,
            avgVoltage: 0,
            rCharge: p.r1,
            rDischarge: 0
        };
    }

    // Bistable
    return {
        vThreshold,
        vTrigger,
        tHigh: 0,
        tLow: 0,
        period: 0,
        frequency: 0,
        dutyCycle: 0,
        avgVoltage: 0,
        rCharge: 0,
        rDischarge: 0
    };
}

export function createInitial555State(raw: Timer555Params): Timer555State {
    const p = clamp555Params(raw);
    const m = compute555Metrics(p);
    const isAstable = p.mode === 'astable';
    const initQ = isAstable;
    const vc = isAstable ? m.vTrigger : 0;
    const vOut = initQ ? p.vcc : 0;
    return {
        time: 0,
        vc,
        flipFlopQ: initQ,
        vOut,
        dischargeOn: !initQ,
        upperComp: false,
        lowerComp: isAstable,
        triggerBtnLow: false,
        resetBtnLow: false,
        monostableArmed: false,
        triggerPulseRem: 0,
        samples: [{ t: 0, vOut, vCap: vc, vTrig: p.vcc }]
    };
}

/**
 * Advances the 555 analog simulation by `dt` seconds using sub-stepping
 * so threshold crossings remain crisp and accurate.
 */
export function step555State(
    prev: Timer555State,
    rawParams: Timer555Params,
    dt: number,
    maxSamples = 480
): Timer555State {
    const p = clamp555Params(rawParams);
    const m = compute555Metrics(p);

    let time = prev.time;
    let vc = prev.vc;
    let q = prev.flipFlopQ;
    let triggerPulseRem = prev.triggerPulseRem;
    let upperComp = prev.upperComp;
    let lowerComp = prev.lowerComp;
    let monostableArmed = prev.monostableArmed;

    const subSteps = 8;
    const subDt = Math.max(1e-9, dt / subSteps);

    for (let i = 0; i < subSteps; i++) {
        time += subDt;
        const trigActive = prev.triggerBtnLow || triggerPulseRem > 0;
        if (triggerPulseRem > 0) {
            triggerPulseRem = Math.max(0, triggerPulseRem - subDt);
        }

        if (prev.resetBtnLow) {
            // Master reset overrides everything
            q = false;
            monostableArmed = false;
            upperComp = false;
            lowerComp = false;
            if (p.mode === 'monostable') {
                vc = 0;
            } else if (p.mode === 'astable') {
                const tauDis = m.rDischarge * p.c;
                vc = vc * Math.exp(-subDt / Math.max(1e-12, tauDis));
            }
            continue;
        }

        if (p.mode === 'astable') {
            if (q) {
                const tauChg = m.rCharge * p.c;
                vc = p.vcc + (vc - p.vcc) * Math.exp(-subDt / Math.max(1e-12, tauChg));
            } else {
                const tauDis = m.rDischarge * p.c;
                vc = vc * Math.exp(-subDt / Math.max(1e-12, tauDis));
            }
            upperComp = vc >= m.vThreshold;
            lowerComp = vc <= m.vTrigger;
            if (upperComp) {
                q = false;
            } else if (lowerComp) {
                q = true;
            }
        } else if (p.mode === 'monostable') {
            lowerComp = trigActive;
            if (trigActive && !q) {
                q = true;
                monostableArmed = true;
            }
            if (q) {
                const tauChg = p.r1 * p.c;
                vc = p.vcc + (vc - p.vcc) * Math.exp(-subDt / Math.max(1e-12, tauChg));
                upperComp = vc >= m.vThreshold;
                if (upperComp && !trigActive) {
                    q = false;
                    monostableArmed = false;
                }
            } else {
                // Discharge transistor rapidly pulls C to 0 V
                const tauFast = 20 * p.c; // ~20 Ohm internal discharge transistor saturation
                vc = vc * Math.exp(-subDt / Math.max(1e-12, tauFast));
                if (vc < 1e-4) vc = 0;
                upperComp = false;
            }
        } else {
            // Bistable mode: Pin 2 sets Q=true, Pin 4 resets Q=false (handled above)
            lowerComp = trigActive;
            upperComp = false;
            if (trigActive) {
                q = true;
            }
            vc = q ? p.vcc : 0;
        }
    }

    const vOut = q ? p.vcc : 0;
    const vTrig = prev.triggerBtnLow || prev.triggerPulseRem > 0 ? 0 : p.vcc;
    const samples = prev.samples.length >= maxSamples
        ? [...prev.samples.slice(prev.samples.length - maxSamples + 1), { t: time, vOut, vCap: vc, vTrig }]
        : [...prev.samples, { t: time, vOut, vCap: vc, vTrig }];

    return {
        ...prev,
        time,
        vc,
        flipFlopQ: q,
        vOut,
        dischargeOn: !q,
        upperComp,
        lowerComp,
        monostableArmed,
        triggerPulseRem,
        samples
    };
}

/**
 * Generates an analytical waveform window for instant steady-state oscilloscope
 * display or trigger-locked alignment.
 */
export function generateSteadyWaveform(
    rawParams: Timer555Params,
    windowSeconds: number,
    numPoints = 320,
    triggerEdge: TriggerEdge = 'rising'
): ScopeSample[] {
    const p = clamp555Params(rawParams);
    const m = compute555Metrics(p);
    const out: ScopeSample[] = [];

    if (p.mode !== 'astable' || m.period <= 0) {
        return out;
    }

    const phaseOffset = triggerEdge === 'falling' ? m.tHigh : 0;
    const tauChg = m.rCharge * p.c;
    const tauDis = m.rDischarge * p.c;

    for (let i = 0; i < numPoints; i++) {
        const t = (i / (numPoints - 1)) * windowSeconds;
        const tMod = ((t + phaseOffset) % m.period + m.period) % m.period;
        let vOut: number;
        let vCap: number;
        if (tMod < m.tHigh) {
            vOut = p.vcc;
            vCap = p.vcc + (m.vTrigger - p.vcc) * Math.exp(-tMod / Math.max(1e-12, tauChg));
        } else {
            vOut = 0;
            const dtDis = tMod - m.tHigh;
            vCap = m.vThreshold * Math.exp(-dtDis / Math.max(1e-12, tauDis));
        }
        out.push({ t, vOut, vCap, vTrig: vCap });
    }
    return out;
}

export function formatOhms(ohms: number): string {
    if (ohms >= 1_000_000) return `${(ohms / 1_000_000).toFixed(2).replace(/\.00$/, '')} MΩ`;
    if (ohms >= 1_000) return `${(ohms / 1_000).toFixed(2).replace(/\.00$/, '')} kΩ`;
    return `${Math.round(ohms)} Ω`;
}

export function formatFarads(f: number): string {
    if (f >= 1e-3) return `${(f * 1e3).toFixed(2).replace(/\.00$/, '')} mF`;
    if (f >= 1e-6) return `${(f * 1e6).toFixed(2).replace(/\.00$/, '')} µF`;
    return `${(f * 1e9).toFixed(1).replace(/\.0$/, '')} nF`;
}

export function formatFrequency(hz: number): string {
    if (!Number.isFinite(hz) || hz <= 0) return '—';
    if (hz >= 1_000_000) return `${(hz / 1_000_000).toFixed(3)} MHz`;
    if (hz >= 1_000) return `${(hz / 1_000).toFixed(2)} kHz`;
    if (hz >= 10) return `${hz.toFixed(1)} Hz`;
    return `${hz.toFixed(3)} Hz`;
}

export function formatTime(sec: number): string {
    if (!Number.isFinite(sec) || sec <= 0) return '—';
    if (sec >= 1) return `${sec.toFixed(3)} s`;
    if (sec >= 1e-3) return `${(sec * 1e3).toFixed(2)} ms`;
    return `${(sec * 1e6).toFixed(1)} µs`;
}
