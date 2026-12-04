'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    Activity, ArrowLeft, BookOpen, Pause, Play, Radio,
    RotateCcw, Sliders, StepForward, X, Zap
} from 'lucide-react';
import {
    compute555Metrics,
    createInitial555State,
    formatFarads,
    formatFrequency,
    formatOhms,
    formatTime,
    generateSteadyWaveform,
    PINOUT_555,
    PRESETS_555,
    step555State,
    type ScopeSample,
    type Timer555Mode,
    type Timer555Params,
    type Timer555State,
    type TriggerEdge
} from '../../lib/emulators/timer555';

const PRESET_LIST = Object.entries(PRESETS_555).map(([key, p]) => ({ key, label: p.label }));

function logSliderToValue(pos: number, minVal: number, maxVal: number): number {
    const minLog = Math.log10(minVal);
    const maxLog = Math.log10(maxVal);
    return Math.pow(10, minLog + (pos / 1000) * (maxLog - minLog));
}

function valueToLogSlider(val: number, minVal: number, maxVal: number): number {
    const minLog = Math.log10(minVal);
    const maxLog = Math.log10(maxVal);
    const clamped = Math.min(maxVal, Math.max(minVal, val));
    return Math.round(((Math.log10(clamped) - minLog) / (maxLog - minLog)) * 1000);
}

export default function Emulator555() {
    const [selectedPreset, setSelectedPreset] = useState('blink_1hz');
    const [params, setParams] = useState<Timer555Params>(() => ({ ...PRESETS_555.blink_1hz.params }));
    const [simState, setSimState] = useState<Timer555State>(() =>
        createInitial555State(PRESETS_555.blink_1hz.params)
    );
    const [running, setRunning] = useState(true);
    const [triggerEdge, setTriggerEdge] = useState<TriggerEdge>('rising');
    const [timeScale, setTimeScale] = useState<number>(1);
    const [showCh1, setShowCh1] = useState(true);
    const [showCh2, setShowCh2] = useState(true);
    const [showThresholds, setShowThresholds] = useState(true);
    const [refOpen, setRefOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const paramsRef = useRef(params);
    paramsRef.current = params;

    const metrics = useMemo(() => compute555Metrics(params), [params]);

    const showToast = useCallback((msg: string) => {
        setToast(msg);
    }, []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    // Determine appropriate simulation time window & time step based on mode and frequency
    const scopeWindowSec = useMemo(() => {
        if (params.mode === 'astable' && metrics.period > 0) {
            return metrics.period * 3.5 * timeScale;
        }
        if (params.mode === 'monostable' && metrics.tHigh > 0) {
            return Math.max(0.05, metrics.tHigh * 3.0 * timeScale);
        }
        return 4.0 * timeScale;
    }, [params.mode, metrics.period, metrics.tHigh, timeScale]);

    // Real-time / time-scaled animation loop
    useEffect(() => {
        if (!running) return;
        let rafId = 0;
        let lastTs = performance.now();

        const tick = (now: number) => {
            const wallDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
            lastTs = now;

            // Scale simulation dt so even high-frequency oscillators (e.g. 440Hz) animate smoothly on screen
            // Target ~3.5 seconds of wall time per full scope window
            const p = paramsRef.current;
            const m = compute555Metrics(p);
            let simDt = wallDt;
            if (p.mode === 'astable' && m.period > 0) {
                const naturalWindow = m.period * 3.5;
                if (naturalWindow < 0.8) {
                    // Slow-motion time dilation so user can watch the RC curve charge & discharge
                    simDt = wallDt * (naturalWindow / 2.2);
                } else if (naturalWindow > 12) {
                    // Speed-up for very slow multi-second timers
                    simDt = wallDt * (naturalWindow / 5.0);
                }
            } else if (p.mode === 'monostable' && m.tHigh > 0) {
                const naturalWindow = m.tHigh * 3.0;
                if (naturalWindow < 0.6) {
                    simDt = wallDt * (naturalWindow / 2.0);
                } else if (naturalWindow > 10) {
                    simDt = wallDt * (naturalWindow / 4.0);
                }
            }

            setSimState(prev => step555State(prev, p, simDt, 360));
            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [running]);

    const handleReset = useCallback(() => {
        setSimState(createInitial555State(params));
        showToast('555 Timer circuit reset.');
    }, [params, showToast]);

    const handleStep = useCallback(() => {
        setRunning(false);
        const stepDt = scopeWindowSec / 40;
        setSimState(prev => step555State(prev, params, stepDt, 360));
    }, [params, scopeWindowSec]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_555[key];
        if (!preset) return;
        setSelectedPreset(key);
        const nextParams = { ...preset.params };
        setParams(nextParams);
        setSimState(createInitial555State(nextParams));
        setTimeScale(1);
        showToast(`Loaded: ${preset.label}`);
    };

    const handleModeChange = (mode: Timer555Mode) => {
        const nextParams = { ...params, mode };
        setParams(nextParams);
        setSimState(createInitial555State(nextParams));
        setTimeScale(1);
    };

    const handleFireTrigger = () => {
        const pulseDur =
            params.mode === 'monostable'
                ? Math.max(1e-5, Math.min(0.05, metrics.tHigh * 0.08))
                : 0.08;
        setSimState(prev => ({
            ...prev,
            triggerPulseRem: Math.max(prev.triggerPulseRem, pulseDur)
        }));
        if (!running) {
            setRunning(true);
        }
    };

    const handleSetReset = (low: boolean) => {
        setSimState(prev => ({
            ...prev,
            resetBtnLow: low
        }));
    };

    // Build displayed scope trace: either trigger-locked steady waveform (in astable rising/falling) or live rolling buffer
    const scopeTrace = useMemo(() => {
        if (params.mode === 'astable' && (triggerEdge === 'rising' || triggerEdge === 'falling')) {
            const steady = generateSteadyWaveform(params, scopeWindowSec, 320, triggerEdge);
            return { samples: steady, tStart: 0, tEnd: scopeWindowSec, locked: true };
        }
        const live = simState.samples;
        const tEnd = live.length > 0 ? live[live.length - 1].t : scopeWindowSec;
        const tStart = Math.max(0, tEnd - scopeWindowSec);
        const visible = live.filter(s => s.t >= tStart - scopeWindowSec * 0.05);
        return {
            samples: visible,
            tStart,
            tEnd: Math.max(tStart + scopeWindowSec, tEnd),
            locked: false
        };
    }, [params, scopeWindowSec, triggerEdge, simState.samples]);

    // SVG Oscilloscope coordinates
    const svgW = 760;
    const svgH = 290;
    const padL = 48;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const vMax = Math.ceil(params.vcc + 1);

    const xOf = (t: number) => {
        const span = Math.max(1e-9, scopeTrace.tEnd - scopeTrace.tStart);
        return padL + ((t - scopeTrace.tStart) / span) * plotW;
    };
    const yOf = (v: number) => padT + plotH - (Math.max(0, Math.min(vMax, v)) / vMax) * plotH;

    const buildPath = (samples: ScopeSample[], pick: (s: ScopeSample) => number) => {
        if (samples.length === 0) return '';
        return samples
            .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(s.t).toFixed(1)},${yOf(pick(s)).toFixed(1)}`)
            .join(' ');
    };

    const ch1Path = useMemo(() => buildPath(scopeTrace.samples, s => s.vOut), [scopeTrace, vMax]);
    const ch2Path = useMemo(() => buildPath(scopeTrace.samples, s => s.vCap), [scopeTrace, vMax]);

    // Live indicator dot on locked scope trace
    const livePhaseX = useMemo(() => {
        if (!scopeTrace.locked || metrics.period <= 0) return null;
        const offset = triggerEdge === 'falling' ? metrics.tHigh : 0;
        const tMod = ((simState.time - offset) % scopeWindowSec + scopeWindowSec) % scopeWindowSec;
        return xOf(tMod);
    }, [scopeTrace.locked, metrics.period, triggerEdge, metrics.tHigh, simState.time, scopeWindowSec]);

    const pinVoltages = [
        { pin: 1, name: 'GND', val: '0.00 V', high: false },
        {
            pin: 2,
            name: 'TRIG',
            val: params.mode === 'astable'
                ? `${simState.vc.toFixed(2)} V`
                : simState.triggerBtnLow || simState.triggerPulseRem > 0 ? '0.00 V' : `${params.vcc.toFixed(1)} V`,
            high: simState.lowerComp
        },
        { pin: 3, name: 'OUT', val: `${simState.vOut.toFixed(2)} V`, high: simState.flipFlopQ },
        { pin: 4, name: 'RST', val: simState.resetBtnLow ? '0.00 V' : `${params.vcc.toFixed(1)} V`, high: !simState.resetBtnLow },
        { pin: 5, name: 'CTRL', val: `${metrics.vThreshold.toFixed(2)} V`, high: params.cvOverride !== null },
        { pin: 6, name: 'THRS', val: `${simState.vc.toFixed(2)} V`, high: simState.upperComp },
        { pin: 7, name: 'DSCH', val: simState.dischargeOn ? '0.05 V (ON)' : 'Hi-Z (OFF)', high: simState.dischargeOn },
        { pin: 8, name: 'VCC', val: `${params.vcc.toFixed(1)} V`, high: true }
    ];

    const timePerDiv = scopeWindowSec / 10;

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-200 font-sans select-none">
            {/* Top Toolbar */}
            <header className="shrink-0 bg-slate-900/95 border-b border-slate-800 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 z-30">
                <div className="flex items-center gap-3 flex-wrap">
                    <Link
                        href="/"
                        className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium transition"
                        title="Back to SiliconBench Portal"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Portal</span>
                    </Link>

                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md shadow-emerald-500/20">
                            <Activity className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">555 Timer &amp; Analog Lab</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded">
                                    NE555
                                </span>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 rounded uppercase">
                                    {params.mode}
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">Astable / Monostable / Bistable RC Oscillator &amp; Dual-Channel Scope</p>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-slate-800 hidden md:block" />

                    <div className="flex items-center gap-1.5 sm:gap-2">
                        <button
                            type="button"
                            onClick={() => setRunning(r => !r)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm transition active:scale-95 ${
                                running ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                        >
                            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                            <span>{running ? 'Pause' : 'Run'}</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleStep}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition active:scale-95"
                            title="Advance One Time Slice"
                        >
                            <StepForward className="w-3.5 h-3.5" />
                            <span>Step</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleReset}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-rose-950/70 hover:text-rose-300 hover:border-rose-700/70 text-slate-300 border border-slate-700 transition active:scale-95"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Reset</span>
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                    <select
                        value={selectedPreset}
                        onChange={e => handleSelectPreset(e.target.value)}
                        className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 max-w-[220px]"
                        aria-label="Circuit Presets"
                    >
                        {PRESET_LIST.map(p => (
                            <option key={p.key} value={p.key}>{p.label}</option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => setRefOpen(true)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                    >
                        <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="hidden sm:inline">Pinout &amp; Formulas</span>
                    </button>
                </div>
            </header>

            {/* Main 3-Panel Studio Grid */}
            <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-y-auto lg:overflow-hidden">
                {/* Left Panel: Mode & Component Controls */}
                <section className="lg:col-span-4 flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-0.5">
                    {/* Mode Switcher */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Sliders className="w-3.5 h-3.5 text-emerald-400" /> Circuit Topology
                            </span>
                            <span className="text-[11px] font-mono text-slate-500">VCC = {params.vcc.toFixed(1)}V</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            {(['astable', 'monostable', 'bistable'] as Timer555Mode[]).map(mode => (
                                <button
                                    key={mode}
                                    type="button"
                                    onClick={() => handleModeChange(mode)}
                                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold capitalize border transition ${
                                        params.mode === mode
                                            ? 'bg-emerald-600/25 text-emerald-300 border-emerald-500/50'
                                            : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                                    }`}
                                >
                                    {mode}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Interactive RC Component Sliders */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Component Values
                        </div>

                        {/* R1 */}
                        {params.mode !== 'bistable' && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-slate-300 font-medium">
                                        Resistor R1 <span className="text-slate-500 text-[10px]">(VCC → Pin 7)</span>
                                    </span>
                                    <span className="font-mono font-bold text-sky-300">{formatOhms(params.r1)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={1000}
                                    value={valueToLogSlider(params.r1, 100, 1_000_000)}
                                    onChange={e =>
                                        setParams(p => ({ ...p, r1: Math.round(logSliderToValue(Number(e.target.value), 100, 1_000_000)) }))
                                    }
                                    className="w-full accent-sky-500 cursor-pointer"
                                    aria-label="Resistor R1"
                                />
                                <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                    <span>100 Ω</span>
                                    <span>10 kΩ</span>
                                    <span>1 MΩ</span>
                                </div>
                            </div>
                        )}

                        {/* R2 (Astable only) */}
                        {params.mode === 'astable' && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-slate-300 font-medium">
                                        Resistor R2 <span className="text-slate-500 text-[10px]">(Pin 7 → Pin 6/2)</span>
                                    </span>
                                    <span className="font-mono font-bold text-amber-300">{formatOhms(params.r2)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={1000}
                                    value={valueToLogSlider(params.r2, 100, 1_000_000)}
                                    onChange={e =>
                                        setParams(p => ({ ...p, r2: Math.round(logSliderToValue(Number(e.target.value), 100, 1_000_000)) }))
                                    }
                                    className="w-full accent-amber-500 cursor-pointer"
                                    aria-label="Resistor R2"
                                />
                                <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                    <span>100 Ω</span>
                                    <span>10 kΩ</span>
                                    <span>1 MΩ</span>
                                </div>
                            </div>
                        )}

                        {/* Capacitor C */}
                        {params.mode !== 'bistable' && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-slate-300 font-medium">
                                        Capacitor C <span className="text-slate-500 text-[10px]">(Pin 6/2 → GND)</span>
                                    </span>
                                    <span className="font-mono font-bold text-emerald-300">{formatFarads(params.c)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={1000}
                                    value={valueToLogSlider(params.c, 10e-9, 1000e-6)}
                                    onChange={e =>
                                        setParams(p => ({ ...p, c: logSliderToValue(Number(e.target.value), 10e-9, 1000e-6) }))
                                    }
                                    className="w-full accent-emerald-500 cursor-pointer"
                                    aria-label="Capacitor C"
                                />
                                <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                    <span>10 nF</span>
                                    <span>1 µF</span>
                                    <span>1000 µF</span>
                                </div>
                            </div>
                        )}

                        {/* Supply VCC */}
                        <div className="space-y-1 pt-1 border-t border-slate-800/80">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-300 font-medium">Supply Voltage (VCC)</span>
                                <span className="font-mono font-bold text-rose-300">{params.vcc.toFixed(1)} V</span>
                            </div>
                            <input
                                type="range"
                                min={4.5}
                                max={15}
                                step={0.5}
                                value={params.vcc}
                                onChange={e => {
                                    const nextVcc = Number(e.target.value);
                                    setParams(p => ({
                                        ...p,
                                        vcc: nextVcc,
                                        cvOverride: p.cvOverride !== null ? Math.min(nextVcc - 0.5, p.cvOverride) : null
                                    }));
                                }}
                                className="w-full accent-rose-500 cursor-pointer"
                                aria-label="Supply Voltage VCC"
                            />
                        </div>

                        {/* Pin 5 Control Voltage */}
                        <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-300 font-medium">Pin 5 Control (V_TH)</span>
                                <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-purple-300">{metrics.vThreshold.toFixed(2)} V</span>
                                    {params.cvOverride !== null && (
                                        <button
                                            type="button"
                                            onClick={() => setParams(p => ({ ...p, cvOverride: null }))}
                                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                                        >
                                            2/3 Vcc
                                        </button>
                                    )}
                                </div>
                            </div>
                            <input
                                type="range"
                                min={1.0}
                                max={Math.max(1.5, params.vcc - 0.5)}
                                step={0.1}
                                value={metrics.vThreshold}
                                onChange={e => setParams(p => ({ ...p, cvOverride: Number(e.target.value) }))}
                                className="w-full accent-purple-500 cursor-pointer"
                                aria-label="Pin 5 Control Voltage"
                            />
                        </div>

                        {/* Bypass Diode Toggle */}
                        {params.mode === 'astable' && (
                            <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 cursor-pointer">
                                <div>
                                    <div className="text-xs font-medium text-slate-200">Bypass Diode Across R2</div>
                                    <div className="text-[10px] text-slate-400">Allows duty cycle &lt; 50% (charges via R1 only)</div>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={params.bypassDiode}
                                    onChange={e => setParams(p => ({ ...p, bypassDiode: e.target.checked }))}
                                    className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                                />
                            </label>
                        )}
                    </div>

                    {/* Interactive Pushbuttons (Trigger & Reset) */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                            Manual Pin Controls
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={handleFireTrigger}
                                disabled={params.mode === 'astable'}
                                className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-lg border text-xs font-bold transition active:scale-95 ${
                                    params.mode === 'astable'
                                        ? 'bg-slate-950/50 border-slate-800 text-slate-600 cursor-not-allowed'
                                        : 'bg-sky-600/20 hover:bg-sky-600/35 border-sky-500/50 text-sky-200 shadow-sm'
                                }`}
                            >
                                <Zap className="w-4 h-4 mb-0.5 text-sky-400" />
                                <span>TRIGGER (Pin 2)</span>
                                <span className="text-[10px] font-mono text-slate-400 font-normal">
                                    {params.mode === 'monostable' ? 'Fire One-Shot' : params.mode === 'bistable' ? 'SET Output HIGH' : 'Auto via C'}
                                </span>
                            </button>

                            <button
                                type="button"
                                onMouseDown={() => handleSetReset(true)}
                                onMouseUp={() => handleSetReset(false)}
                                onMouseLeave={() => handleSetReset(false)}
                                onTouchStart={() => handleSetReset(true)}
                                onTouchEnd={() => handleSetReset(false)}
                                className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-lg border text-xs font-bold transition active:scale-95 ${
                                    simState.resetBtnLow
                                        ? 'bg-rose-600 text-white border-rose-400'
                                        : 'bg-rose-600/15 hover:bg-rose-600/30 border-rose-500/40 text-rose-200'
                                }`}
                            >
                                <RotateCcw className="w-4 h-4 mb-0.5 text-rose-400" />
                                <span>RESET (Pin 4)</span>
                                <span className="text-[10px] font-mono text-slate-400 font-normal">Hold Active-LOW</span>
                            </button>
                        </div>
                    </div>
                </section>

                {/* Right Panel: Oscilloscope + Metrics + DIP-8 Pinout */}
                <section className="lg:col-span-8 flex flex-col gap-3 min-h-0 lg:overflow-y-auto">
                    {/* Dual-Channel Oscilloscope */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                                    <Radio className="w-3.5 h-3.5 text-emerald-400" /> Dual-Channel Oscilloscope
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowCh1(v => !v)}
                                    className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                                        showCh1
                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                            : 'bg-slate-950 text-slate-500 border-slate-800'
                                    }`}
                                >
                                    CH1: OUT (Pin 3)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowCh2(v => !v)}
                                    className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                                        showCh2
                                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                            : 'bg-slate-950 text-slate-500 border-slate-800'
                                    }`}
                                >
                                    CH2: Vc (Pin 2/6)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowThresholds(v => !v)}
                                    className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                                        showThresholds
                                            ? 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                                            : 'bg-slate-950 text-slate-500 border-slate-800'
                                    }`}
                                >
                                    V_TH / V_TR
                                </button>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] font-mono">
                                <select
                                    value={triggerEdge}
                                    onChange={e => setTriggerEdge(e.target.value as TriggerEdge)}
                                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200"
                                    aria-label="Oscilloscope Trigger Mode"
                                >
                                    <option value="rising">Trig: Rising ↑</option>
                                    <option value="falling">Trig: Falling ↓</option>
                                    <option value="free">Trig: Free Run</option>
                                </select>
                                <select
                                    value={timeScale}
                                    onChange={e => setTimeScale(Number(e.target.value))}
                                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200"
                                    aria-label="Timebase Scale"
                                >
                                    <option value={0.5}>0.5× Zoom</option>
                                    <option value={1}>1× Auto</option>
                                    <option value={2}>2× Wide</option>
                                    <option value={4}>4× Wide</option>
                                </select>
                            </div>
                        </div>

                        {/* Scope Screen */}
                        <div className="relative rounded-lg bg-[#060d18] border border-slate-800 overflow-hidden">
                            <svg
                                viewBox={`0 0 ${svgW} ${svgH}`}
                                className="w-full h-auto block"
                                role="img"
                                aria-label="555 Timer Dual-Channel Oscilloscope Waveform"
                            >
                                {/* Graticule Grid */}
                                {Array.from({ length: 11 }).map((_, i) => {
                                    const x = padL + (i / 10) * plotW;
                                    return (
                                        <line
                                            key={`gx-${i}`}
                                            x1={x}
                                            y1={padT}
                                            x2={x}
                                            y2={padT + plotH}
                                            stroke="#1e293b"
                                            strokeWidth={i === 0 || i === 10 ? 1.2 : 0.7}
                                            strokeDasharray={i === 0 || i === 10 ? undefined : '3,3'}
                                        />
                                    );
                                })}
                                {Array.from({ length: 6 }).map((_, i) => {
                                    const y = padT + (i / 5) * plotH;
                                    const vLabel = ((1 - i / 5) * vMax).toFixed(1);
                                    return (
                                        <g key={`gy-${i}`}>
                                            <line
                                                x1={padL}
                                                y1={y}
                                                x2={padL + plotW}
                                                y2={y}
                                                stroke="#1e293b"
                                                strokeWidth={i === 5 ? 1.2 : 0.7}
                                                strokeDasharray={i === 5 ? undefined : '3,3'}
                                            />
                                            <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                                                {vLabel}V
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* Threshold & Trigger Dashed Cursors */}
                                {showThresholds && (
                                    <>
                                        <line
                                            x1={padL}
                                            y1={yOf(metrics.vThreshold)}
                                            x2={padL + plotW}
                                            y2={yOf(metrics.vThreshold)}
                                            stroke="#a855f7"
                                            strokeWidth="1"
                                            strokeDasharray="5,4"
                                            opacity="0.75"
                                        />
                                        <text
                                            x={padL + plotW - 4}
                                            y={yOf(metrics.vThreshold) - 4}
                                            textAnchor="end"
                                            fontSize="9.5"
                                            fill="#c084fc"
                                            fontFamily="monospace"
                                        >
                                            V_TH ({metrics.vThreshold.toFixed(2)}V)
                                        </text>
                                        <line
                                            x1={padL}
                                            y1={yOf(metrics.vTrigger)}
                                            x2={padL + plotW}
                                            y2={yOf(metrics.vTrigger)}
                                            stroke="#38bdf8"
                                            strokeWidth="1"
                                            strokeDasharray="5,4"
                                            opacity="0.75"
                                        />
                                        <text
                                            x={padL + plotW - 4}
                                            y={yOf(metrics.vTrigger) + 11}
                                            textAnchor="end"
                                            fontSize="9.5"
                                            fill="#7dd3fc"
                                            fontFamily="monospace"
                                        >
                                            V_TR ({metrics.vTrigger.toFixed(2)}V)
                                        </text>
                                    </>
                                )}

                                {/* CH1: Pin 3 Output */}
                                {showCh1 && ch1Path && (
                                    <path d={ch1Path} fill="none" stroke="#34d399" strokeWidth="2.2" strokeLinejoin="round" />
                                )}

                                {/* CH2: Capacitor Voltage Vc */}
                                {showCh2 && ch2Path && (
                                    <path d={ch2Path} fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinejoin="round" />
                                )}

                                {/* Live Sweep Cursor on Trigger-Locked View */}
                                {livePhaseX !== null && (
                                    <line
                                        x1={livePhaseX}
                                        y1={padT}
                                        x2={livePhaseX}
                                        y2={padT + plotH}
                                        stroke="#f8fafc"
                                        strokeWidth="1"
                                        opacity="0.3"
                                    />
                                )}

                                {/* Bottom Timebase Axis Label */}
                                <text x={padL} y={svgH - 8} fontSize="10" fill="#94a3b8" fontFamily="monospace">
                                    Timebase: {formatTime(timePerDiv)}/div  |  Window: {formatTime(scopeWindowSec)}
                                </text>
                                <text x={padL + plotW} y={svgH - 8} textAnchor="end" fontSize="10" fill="#34d399" fontFamily="monospace">
                                    {scopeTrace.locked ? 'TRIG LOCKED' : 'LIVE ROLL'}
                                </text>
                            </svg>
                        </div>

                        {/* Live Status Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                            <div className="flex items-center gap-3 flex-wrap">
                                <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
                                    <span
                                        className={`w-3 h-3 rounded-full transition-all ${
                                            simState.flipFlopQ
                                                ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]'
                                                : 'bg-slate-700'
                                        }`}
                                    />
                                    <span className="font-mono text-[11px] text-slate-300">
                                        PIN 3 OUT: <strong className={simState.flipFlopQ ? 'text-emerald-300' : 'text-slate-400'}>
                                            {simState.flipFlopQ ? `HIGH (${params.vcc.toFixed(1)}V)` : 'LOW (0.0V)'}
                                        </strong>
                                    </span>
                                </div>
                                <span className="font-mono text-[11px] text-amber-300">
                                    Vc: {simState.vc.toFixed(2)} V
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">
                                    DISCH Q1: <strong className={simState.dischargeOn ? 'text-rose-300' : 'text-slate-300'}>
                                        {simState.dischargeOn ? 'SINKING' : 'OPEN'}
                                    </strong>
                                </span>
                            </div>
                            <span className="font-mono text-[11px] text-slate-500">
                                t = {formatTime(simState.time)}
                            </span>
                        </div>
                    </div>

                    {/* Analytical Readout Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                            <div className="text-[10px] font-mono uppercase text-slate-400">
                                {params.mode === 'monostable' ? 'Pulse Width (tw)' : 'Frequency (f)'}
                            </div>
                            <div className="text-base font-mono font-bold text-emerald-300 mt-0.5">
                                {params.mode === 'monostable'
                                    ? formatTime(metrics.tHigh)
                                    : formatFrequency(metrics.frequency)}
                            </div>
                        </div>
                        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                            <div className="text-[10px] font-mono uppercase text-slate-400">Duty Cycle</div>
                            <div className="text-base font-mono font-bold text-sky-300 mt-0.5">
                                {params.mode === 'astable' ? `${metrics.dutyCycle.toFixed(1)}%` : '—'}
                            </div>
                        </div>
                        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                            <div className="text-[10px] font-mono uppercase text-slate-400">Time High (tH)</div>
                            <div className="text-base font-mono font-bold text-amber-300 mt-0.5">
                                {formatTime(metrics.tHigh)}
                            </div>
                        </div>
                        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                            <div className="text-[10px] font-mono uppercase text-slate-400">Time Low (tL)</div>
                            <div className="text-base font-mono font-bold text-purple-300 mt-0.5">
                                {params.mode === 'astable' ? formatTime(metrics.tLow) : '—'}
                            </div>
                        </div>
                    </div>

                    {/* Bottom Row: Live DIP-8 IC Package + Active Formula Box */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* Live DIP-8 Pinout */}
                        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                NE555 DIP-8 Live Pin Monitor
                            </div>
                            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                                <div className="space-y-1.5">
                                    {pinVoltages.slice(0, 4).map(p => (
                                        <div key={p.pin} className="flex items-center justify-between px-2 py-1 rounded bg-slate-950 border border-slate-800">
                                            <span className="text-slate-300">
                                                <span className="text-slate-500 mr-1.5">{p.pin}</span>
                                                {p.name}
                                            </span>
                                            <span className={p.high ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                                                {p.val}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                                <div className="space-y-1.5">
                                    {[pinVoltages[7], pinVoltages[6], pinVoltages[5], pinVoltages[4]].map(p => (
                                        <div key={p.pin} className="flex items-center justify-between px-2 py-1 rounded bg-slate-950 border border-slate-800">
                                            <span className={p.high ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                                                {p.val}
                                            </span>
                                            <span className="text-slate-300">
                                                {p.name}
                                                <span className="text-slate-500 ml-1.5">{p.pin}</span>
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Active Formula Summary */}
                        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex flex-col justify-between">
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                    Active Circuit Equations
                                </div>
                                {params.mode === 'astable' ? (
                                    <div className="space-y-1.5 font-mono text-xs text-slate-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                                        <div>
                                            tH = 0.693 × {params.bypassDiode ? 'R1' : '(R1 + R2)'} × C = <span className="text-amber-300">{formatTime(metrics.tHigh)}</span>
                                        </div>
                                        <div>
                                            tL = 0.693 × R2 × C = <span className="text-purple-300">{formatTime(metrics.tLow)}</span>
                                        </div>
                                        <div>
                                            f  = 1 / (tH + tL) = <span className="text-emerald-300">{formatFrequency(metrics.frequency)}</span>
                                        </div>
                                        <div>
                                            D  = tH / (tH + tL) = <span className="text-sky-300">{metrics.dutyCycle.toFixed(1)}%</span>
                                        </div>
                                    </div>
                                ) : params.mode === 'monostable' ? (
                                    <div className="space-y-1.5 font-mono text-xs text-slate-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                                        <div>tw = 1.099 × R1 × C = <span className="text-emerald-300">{formatTime(metrics.tHigh)}</span></div>
                                        <div>V_TH = <span className="text-purple-300">{metrics.vThreshold.toFixed(2)} V</span></div>
                                        <div>Trigger fires when Pin 2 &lt; <span className="text-sky-300">{metrics.vTrigger.toFixed(2)} V</span></div>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5 font-mono text-xs text-slate-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                                        <div>SET (Pin 2 LOW) → Output Q = HIGH</div>
                                        <div>RESET (Pin 4 LOW) → Output Q = LOW</div>
                                        <div>State: <span className={simState.flipFlopQ ? 'text-emerald-300' : 'text-slate-400'}>{simState.flipFlopQ ? 'SET (HIGH)' : 'RESET (LOW)'}</span></div>
                                    </div>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-2">
                                {params.cvOverride !== null
                                    ? 'Custom Pin 5 Control Voltage active: exact logarithmic thresholds are used.'
                                    : 'Standard 5kΩ internal divider sets V_TR = 1/3 Vcc and V_TH = 2/3 Vcc.'}
                            </p>
                        </div>
                    </div>
                </section>
            </main>

            {/* Reference & Pinout Drawer */}
            {refOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                            <h2 className="text-sm font-bold text-slate-100">NE555 Pinout &amp; Design Reference</h2>
                            <button
                                type="button"
                                onClick={() => setRefOpen(false)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                                aria-label="Close reference"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs text-slate-300">
                            <div>
                                <h3 className="font-semibold text-emerald-300 uppercase tracking-wider text-[11px] mb-2">
                                    8-Pin DIP Pinout
                                </h3>
                                <div className="space-y-1.5">
                                    {PINOUT_555.map(p => (
                                        <div key={p.pin} className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                                            <div className="font-mono font-bold text-slate-100">
                                                Pin {p.pin} — {p.name}
                                            </div>
                                            <p className="text-slate-400 mt-0.5">{p.desc}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <h3 className="font-semibold text-sky-300 uppercase tracking-wider text-[11px] mb-2">
                                    Practical Design Tips
                                </h3>
                                <ul className="list-disc pl-4 space-y-1 text-slate-400">
                                    <li>Keep R1 ≥ 1 kΩ to prevent excessive current through the Pin 7 discharge transistor.</li>
                                    <li>Standard astable duty cycle is always &gt; 50% because C charges through R1 + R2 and discharges through R2.</li>
                                    <li>Placing a signal diode (e.g. 1N4148) in parallel with R2 lets you achieve any duty cycle from 5% to 95%.</li>
                                    <li>Modulating Pin 5 (CTRL) shifts the upper threshold voltage, enabling PWM and FM synthesis.</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Toast Notification */}
            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-slate-900 border border-emerald-500/40 text-xs text-emerald-200 shadow-lg">
                    {toast}
                </div>
            )}
        </div>
    );
}
