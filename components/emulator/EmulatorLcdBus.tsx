'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, Gauge, Monitor, Pause, Play,
    RotateCcw, StepBack, StepForward, X, Zap
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import {
    cloneLcdBusState,
    createInitialLcdBusState,
    executeHd44780Byte,
    getGlyphRows,
    getVisibleLcdGrid,
    HD44780_COMMANDS_REF,
    parseBusScript,
    PRESETS_LCD,
    pulseEnablePin,
    SEG7_CHAR_MAP,
    stepBusScript,
    type LcdBusState
} from '../../lib/emulators/lcdBus';

const OP_RE_BUS = /^(?:CMD|NIB|DAT|STR|SEG|SEG4|NOP|WAIT)$/i;
const REG_RE_BUS = /^(?:RS|RW|E|D0|D1|D2|D3|D4|D5|D6|D7)$/i;
const DIR_RE_BUS = /^$/;

const PRESET_LIST = Object.entries(PRESETS_LCD).map(([key, p]) => ({ key, label: p.label }));
const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const bin8 = (n: number) => (n & 0xff).toString(2).padStart(8, '0');

function SevenSegmentSvg({
    mask,
    commonAnode,
    selected,
    onSelect,
    onToggleSegment,
    label
}: {
    mask: number;
    commonAnode: boolean;
    selected: boolean;
    onSelect: () => void;
    onToggleSegment: (bit: number) => void;
    label: string;
}) {
    const onColor = '#f43f5e';
    const offColor = '#1e293b';
    const bitOn = (bit: number) => Boolean((mask >> bit) & 1);
    const busByte = commonAnode ? (~mask) & 0xff : mask & 0xff;

    return (
        <div
            onClick={onSelect}
            className={`flex flex-col items-center p-2 rounded-xl border transition cursor-pointer ${
                selected
                    ? 'bg-slate-950 border-rose-500/60 shadow-md shadow-rose-950/30'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
            }`}
        >
            <span className="text-[10px] font-mono text-slate-400 mb-1">{label}</span>
            <svg viewBox="0 0 64 96" className="w-12 h-18 sm:w-14 sm:h-20">
                {/* a (bit 0) */}
                <polygon
                    points="12,8 46,8 42,14 16,14"
                    fill={bitOn(0) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(0); }}
                />
                {/* b (bit 1) */}
                <polygon
                    points="48,10 52,14 49,44 45,46 43,42 46,14"
                    fill={bitOn(1) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(1); }}
                />
                {/* c (bit 2) */}
                <polygon
                    points="45,50 49,52 46,82 42,86 40,82 43,54"
                    fill={bitOn(2) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(2); }}
                />
                {/* d (bit 3) */}
                <polygon
                    points="10,88 42,88 38,82 14,82"
                    fill={bitOn(3) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(3); }}
                />
                {/* e (bit 4) */}
                <polygon
                    points="10,52 14,50 12,80 8,86 6,82 8,54"
                    fill={bitOn(4) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(4); }}
                />
                {/* f (bit 5) */}
                <polygon
                    points="12,10 16,14 14,42 10,46 8,44 10,14"
                    fill={bitOn(5) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(5); }}
                />
                {/* g (bit 6) */}
                <polygon
                    points="13,48 17,44 41,44 44,48 40,52 16,52"
                    fill={bitOn(6) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(6); }}
                />
                {/* dp (bit 7) */}
                <circle
                    cx="55"
                    cy="85"
                    r="4"
                    fill={bitOn(7) ? onColor : offColor}
                    className="cursor-pointer"
                    onClick={e => { e.stopPropagation(); onSelect(); onToggleSegment(7); }}
                />
            </svg>
            <span className="text-[10px] font-mono text-rose-300/90 mt-1">0x{hex2(busByte)}</span>
        </div>
    );
}

export default function EmulatorLcdBus() {
    const [selectedPreset, setSelectedPreset] = useState('hello_8bit');
    const [code, setCode] = useState(PRESETS_LCD.hello_8bit.code);
    const parsed = useMemo(() => parseBusScript(code), [code]);

    const [state, setState] = useState<LcdBusState>(() => createInitialLcdBusState());
    const [history, setHistory] = useState<LcdBusState[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(14);
    const [lcdTheme, setLcdTheme] = useState<'green' | 'blue'>('green');
    const [inspectorTab, setInspectorTab] = useState<'log' | 'ddram' | 'cgram'>('log');
    const [cgramSlot, setCgramSlot] = useState(0);
    const [blinkPhase, setBlinkPhase] = useState(true);
    const [refOpen, setRefOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const showToast = useCallback((msg: string) => setToast(msg), []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    // Cursor blink timer (~2 Hz)
    useEffect(() => {
        const id = setInterval(() => setBlinkPhase(b => !b), 500);
        return () => clearInterval(id);
    }, []);

    // Reset state when script changes
    useEffect(() => {
        setRunning(false);
        setHistory([]);
        setState(createInitialLcdBusState());
    }, [parsed]);

    const handleStep = useCallback(() => {
        if (!parsed.ok) {
            showToast('Fix bus script errors before stepping.');
            return;
        }
        setState(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-299), cloneLcdBusState(prev)]);
            return stepBusScript(prev, parsed);
        });
    }, [parsed, showToast]);

    const handleStepBack = useCallback(() => {
        setRunning(false);
        setHistory(h => {
            if (h.length === 0) return h;
            const last = h[h.length - 1];
            setState(last);
            return h.slice(0, -1);
        });
    }, []);

    const handleReset = useCallback(() => {
        setRunning(false);
        setHistory([]);
        setState(createInitialLcdBusState());
        showToast('LCD controller & 7-segment bus reset.');
    }, [showToast]);

    const handleToggleRun = useCallback(() => {
        if (!parsed.ok) {
            showToast('Fix bus script errors before running.');
            return;
        }
        if (state.halted) {
            setHistory([]);
            setState(createInitialLcdBusState());
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [parsed.ok, state.halted, showToast]);

    // Run loop
    useEffect(() => {
        if (!running) return;
        if (state.halted) {
            setRunning(false);
            showToast('Bus sequence complete.');
            return;
        }
        const intervalMs = Math.max(15, Math.round(1000 / speedHz));
        const timer = setInterval(() => {
            setState(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-299), cloneLcdBusState(prev)]);
                return stepBusScript(prev, parsed);
            });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [running, speedHz, state.halted, parsed, showToast]);

    // F10 step shortcut
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'F10') {
                e.preventDefault();
                handleStep();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [handleStep]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_LCD[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded preset: ${preset.label}`);
    };

    // Pin-level manual bus controls
    const toggleDataBit = (bit: number) => {
        setState(prev => {
            const next = cloneLcdBusState(prev);
            next.dataBus ^= (1 << bit);
            return next;
        });
    };

    const handlePulseE = () => {
        setState(prev => {
            setHistory(h => [...h.slice(-299), cloneLcdBusState(prev)]);
            return pulseEnablePin(prev);
        });
    };

    const handleQuickCmd = (byte: number) => {
        setState(prev => {
            setHistory(h => [...h.slice(-299), cloneLcdBusState(prev)]);
            return executeHd44780Byte(prev, 0, byte);
        });
    };

    const handleToggleSegBit = (digitIdx: number, bit: number) => {
        setState(prev => {
            const next = cloneLcdBusState(prev);
            next.segDigits[digitIdx] ^= (1 << bit);
            return next;
        });
    };

    const handleToggleCgramPixel = (row: number, col: number) => {
        setState(prev => {
            const next = cloneLcdBusState(prev);
            const addr = cgramSlot * 8 + row;
            next.cgram[addr] ^= (1 << (4 - col));
            return next;
        });
    };

    const [row0, row1] = useMemo(() => getVisibleLcdGrid(state), [state]);
    const activeLine = parsed.instructions[state.pc]?.line ?? null;

    // Determine visible cursor position (row 0/1, col 0..15) if in DDRAM mode
    const cursorPos = useMemo(() => {
        if (!state.displayOn || state.ramMode !== 'ddram') return null;
        const shift = state.displayShift % 40;
        if (state.ac < 0x28) {
            const col = (state.ac - shift + 40) % 40;
            return col < 16 ? { row: 0, col } : null;
        }
        if (state.twoLines && state.ac >= 0x40 && state.ac < 0x68) {
            const col = (state.ac - 0x40 - shift + 40) % 40;
            return col < 16 ? { row: 1, col } : null;
        }
        return null;
    }, [state.displayOn, state.ramMode, state.ac, state.displayShift, state.twoLines]);

    const lcdBg = lcdTheme === 'green'
        ? 'bg-[#8db600] border-[#4f6d00] shadow-inner'
        : 'bg-[#1552b8] border-[#0c3170] shadow-inner';
    const lcdCellBg = lcdTheme === 'green' ? 'bg-[#7ea300]/75' : 'bg-[#11449a]/75';
    const dotOn = lcdTheme === 'green' ? 'bg-[#1a2600]' : 'bg-[#e8f2ff]';
    const dotOff = lcdTheme === 'green' ? 'bg-[#749700]/45' : 'bg-[#1959c4]/45';

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-200 font-sans select-none">
            {/* Top Studio Toolbar */}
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
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-md shadow-sky-500/20">
                            <Monitor className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">LCD 16×2 &amp; 7-Segment Bus Lab</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 rounded">
                                    HD44780
                                </span>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded">
                                    {state.busMode}-BIT
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">Parallel Character LCD Controller, DDRAM/CGRAM &amp; Multiplexed 7-Seg Bank</p>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-slate-800 hidden md:block" />

                    {/* Execution Controls */}
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={handleStepBack}
                            disabled={history.length === 0}
                            className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition active:scale-95 disabled:opacity-40"
                            title="Step Backward"
                            aria-label="Step Backward"
                        >
                            <StepBack className="w-3.5 h-3.5" />
                        </button>

                        <button
                            type="button"
                            onClick={handleStep}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition active:scale-95"
                            title="Step One Bus Operation (F10)"
                        >
                            <StepForward className="w-3.5 h-3.5" />
                            <span>Step</span>
                            <kbd className="hidden md:inline-block text-[10px] font-mono bg-sky-700/80 px-1 rounded">F10</kbd>
                        </button>

                        <button
                            type="button"
                            onClick={handleToggleRun}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm transition active:scale-95 ${
                                running ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                        >
                            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                            <span>{running ? 'Pause' : 'Run'}</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleReset}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-rose-950/70 hover:text-rose-300 hover:border-rose-700/70 text-slate-300 border border-slate-700 transition active:scale-95"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Reset</span>
                        </button>

                        <div className="hidden xl:flex items-center gap-2 bg-slate-800/80 border border-slate-700/80 rounded-lg px-2.5 py-1">
                            <Gauge className="w-3.5 h-3.5 text-sky-400" />
                            <input
                                type="range"
                                min={1}
                                max={40}
                                value={speedHz}
                                onChange={e => setSpeedHz(Number(e.target.value))}
                                className="w-20 accent-sky-500 cursor-pointer"
                                aria-label="Execution speed in Hz"
                            />
                            <span className="text-[11px] font-mono text-sky-400 w-10 text-right">{speedHz} Hz</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                    <button
                        type="button"
                        onClick={() => setRefOpen(true)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                    >
                        <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                        <span className="hidden sm:inline">HD44780 Reference</span>
                    </button>
                </div>
            </header>

            {/* Main Split Workbench (matches SiliconBench Studio layout) */}
            <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                <CodeEditor
                    code={code}
                    onChange={setCode}
                    activeLine={activeLine}
                    diagnostics={parsed.diagnostics}
                    langLabel="Bus Sequence"
                    cycles={state.stepCount}
                    totalBytes={parsed.instructions.length}
                    instCount={parsed.instructions.length}
                    pcLabel="STEP"
                    pcValue={`${state.pc}/${parsed.instructions.length}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_BUS}
                    opcodePattern={OP_RE_BUS}
                    directivePattern={DIR_RE_BUS}
                />

                {/* Right Hardware Bench & Inspectors */}
                <section className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 flex flex-col gap-3 bg-slate-950/95">
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* Hardware Display Bench (16x2 LCD + Pin Bus + 7-Seg Bank) */}
                        <div className="xl:col-span-7 flex flex-col gap-3">
                    {/* 16x2 HD44780 Character LCD Module */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-100">HD44780 16×2 Character LCD</span>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                    state.displayOn
                                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}>
                                    {state.displayOn ? 'DISP ON' : 'DISP OFF'}
                                </span>
                            </div>
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => setLcdTheme('green')}
                                    className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                                        lcdTheme === 'green' ? 'bg-lime-500/20 text-lime-300 border-lime-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'
                                    }`}
                                >
                                    Green
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLcdTheme('blue')}
                                    className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                                        lcdTheme === 'blue' ? 'bg-blue-500/20 text-blue-300 border-blue-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'
                                    }`}
                                >
                                    Blue
                                </button>
                            </div>
                        </div>

                        {/* Dark PCB Bezel + Backlit LCD Glass */}
                        <div className="rounded-xl bg-slate-950 border-2 border-slate-800 p-2.5">
                            <div className={`rounded-lg border-2 p-2.5 transition-colors ${lcdBg}`}>
                                <div className="flex flex-col gap-1.5">
                                    {[row0, row1].map((rowChars, rIdx) => (
                                        <div key={rIdx} className="grid grid-cols-16 gap-1" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
                                            {rowChars.map((ch, cIdx) => {
                                                const rows5x8 = state.displayOn ? getGlyphRows(state, ch) : [0, 0, 0, 0, 0, 0, 0, 0];
                                                const isCursor = cursorPos?.row === rIdx && cursorPos?.col === cIdx;
                                                const showBlink = isCursor && state.blinkOn && blinkPhase;
                                                const showUnderline = isCursor && state.cursorOn;
                                                return (
                                                    <div
                                                        key={cIdx}
                                                        className={`p-[2px] rounded-[2px] ${lcdCellBg}`}
                                                        title={`Row ${rIdx + 1}, Col ${cIdx + 1}: 0x${hex2(ch)}`}
                                                    >
                                                        <div className="grid grid-rows-8 gap-[1px]">
                                                            {rows5x8.map((rowBits, py) => (
                                                                <div key={py} className="grid grid-cols-5 gap-[1px]">
                                                                    {[4, 3, 2, 1, 0].map(bit => {
                                                                        const lit =
                                                                            showBlink ||
                                                                            (showUnderline && py === 7) ||
                                                                            Boolean((rowBits >> bit) & 1);
                                                                        return (
                                                                            <span
                                                                                key={bit}
                                                                                className={`block aspect-square rounded-[0.5px] ${lit ? dotOn : dotOff}`}
                                                                            />
                                                                        );
                                                                    })}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Controller Status Strip */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                                AC: <strong className="text-sky-300">0x{hex2(state.ac)}</strong>
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                                RAM: <strong className="text-amber-300 uppercase">{state.ramMode}</strong>
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                                Shift: <strong className="text-emerald-300">{state.displayShift}</strong>
                            </span>
                            {state.busMode === 4 && (
                                <span className="px-2 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-purple-300">
                                    {state.nibbleHigh === null
                                        ? '4-bit: Ready (Hi Nibble)'
                                        : `4-bit: Hi=0x${state.nibbleHigh.toString(16).toUpperCase()} (Need Lo)`}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Interactive Pin-Level Parallel Bus Controller */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-sky-400" /> Parallel Bus Pin Toggles (RS / RW / D7–D0)
                            </span>
                            <span className="text-[11px] font-mono text-sky-300">
                                0x{hex2(state.dataBus)} ({bin8(state.dataBus)})
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                            {/* RS Toggle */}
                            <button
                                type="button"
                                onClick={() => setState(p => ({ ...cloneLcdBusState(p), rs: p.rs ? 0 : 1 }))}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold border transition ${
                                    state.rs === 1
                                        ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-300'
                                        : 'bg-amber-600/20 border-amber-500/45 text-amber-300'
                                }`}
                                title="Register Select: 0 = Command (IR), 1 = Data (DR)"
                            >
                                RS={state.rs} ({state.rs ? 'DAT' : 'CMD'})
                            </button>

                            {/* RW Toggle */}
                            <button
                                type="button"
                                onClick={() => setState(p => ({ ...cloneLcdBusState(p), rw: p.rw ? 0 : 1 }))}
                                className={`px-2 py-1.5 rounded-lg text-xs font-mono font-bold border transition ${
                                    state.rw === 0
                                        ? 'bg-slate-950 border-slate-700 text-slate-300'
                                        : 'bg-purple-600/25 border-purple-500/50 text-purple-300'
                                }`}
                                title="Read/Write: 0 = Write, 1 = Read"
                            >
                                RW={state.rw}
                            </button>

                            {/* Pulse E Button */}
                            <button
                                type="button"
                                onClick={handlePulseE}
                                className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition active:scale-95"
                            >
                                <Zap className="w-3.5 h-3.5" />
                                <span>Pulse E (Latch)</span>
                            </button>
                        </div>

                        {/* D7..D0 Bit Switches */}
                        <div className="grid grid-cols-8 gap-1">
                            {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                const on = Boolean((state.dataBus >> bit) & 1);
                                const unused4Bit = state.busMode === 4 && bit < 4;
                                return (
                                    <button
                                        key={bit}
                                        type="button"
                                        onClick={() => toggleDataBit(bit)}
                                        className={`flex flex-col items-center py-1.5 rounded-lg border font-mono transition ${
                                            unused4Bit
                                                ? 'bg-slate-950/40 border-slate-800/60 text-slate-600'
                                                : on
                                                ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                                        }`}
                                        title={`Toggle D${bit}${unused4Bit ? ' (unused in 4-bit mode)' : ''}`}
                                    >
                                        <span className="text-[10px]">D{bit}</span>
                                        <span className="text-xs font-bold">{on ? '1' : '0'}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Quick Command Shortcuts */}
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {[
                                { label: 'Init 8b (0x38)', val: 0x38 },
                                { label: 'Disp ON (0x0E)', val: 0x0e },
                                { label: 'Clear (0x01)', val: 0x01 },
                                { label: 'Line 2 (0xC0)', val: 0xc0 },
                                { label: 'Shift ← (0x18)', val: 0x18 },
                                { label: 'Shift → (0x1C)', val: 0x1c }
                            ].map(q => (
                                <button
                                    key={q.label}
                                    type="button"
                                    onClick={() => handleQuickCmd(q.val)}
                                    className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-slate-300 transition"
                                >
                                    {q.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 4-Digit Multiplexed 7-Segment Display Bank */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                            <span className="text-xs font-bold text-slate-100">
                                Multiplexed 4-Digit 7-Segment Bank
                            </span>
                            <button
                                type="button"
                                onClick={() => setState(p => ({ ...cloneLcdBusState(p), commonAnode: !p.commonAnode }))}
                                className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-950 hover:bg-slate-800 border border-slate-700 text-rose-300"
                            >
                                {state.commonAnode ? 'Common Anode (Active-LOW)' : 'Common Cathode (Active-HIGH)'}
                            </button>
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                            {([0, 1, 2, 3] as const).map(idx => (
                                <SevenSegmentSvg
                                    key={idx}
                                    label={`DIG${idx}`}
                                    mask={state.segDigits[idx]}
                                    commonAnode={state.commonAnode}
                                    selected={state.activeDigit === idx}
                                    onSelect={() => setState(p => ({ ...cloneLcdBusState(p), activeDigit: idx }))}
                                    onToggleSegment={bit => handleToggleSegBit(idx, bit)}
                                />
                            ))}
                        </div>

                        {/* Quick Hex Character Keypad for Active Digit */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1">
                            <span className="text-[10px] font-mono text-slate-400 mr-1">Set DIG{state.activeDigit}:</span>
                            {'0123456789ABCDEF- '.split('').map(ch => (
                                <button
                                    key={ch}
                                    type="button"
                                    onClick={() => {
                                        setState(prev => {
                                            const next = cloneLcdBusState(prev);
                                            next.segDigits[next.activeDigit] = SEG7_CHAR_MAP[ch] ?? 0;
                                            return next;
                                        });
                                    }}
                                    className="w-6 h-6 rounded bg-slate-950 hover:bg-rose-600/30 border border-slate-800 text-[11px] font-mono text-slate-200 transition"
                                >
                                    {ch === ' ' ? '∅' : ch}
                                </button>
                            ))}
                        </div>
                    </div>
                        </div>

                        {/* Bus Init Log, DDRAM Map & CGRAM Editor */}
                        <div className="xl:col-span-5 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col min-h-[360px] xl:max-h-[calc(100dvh-90px)] overflow-hidden">
                    <div className="shrink-0 flex items-center border-b border-slate-800 px-2 pt-2 gap-1">
                        {([
                            { id: 'log', label: `Bus Log (${state.log.length})` },
                            { id: 'ddram', label: 'DDRAM' },
                            { id: 'cgram', label: 'CGRAM' }
                        ] as const).map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setInspectorTab(tab.id)}
                                className={`px-2.5 py-1.5 rounded-t-lg text-xs font-semibold border-b-2 transition ${
                                    inspectorTab === tab.id
                                        ? 'border-sky-400 text-sky-300 bg-slate-950/70'
                                        : 'border-transparent text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5">
                        {inspectorTab === 'log' && (
                            <div className="space-y-1.5 font-mono text-[11px]">
                                {state.log.length === 0 ? (
                                    <p className="text-slate-500 text-xs font-sans p-2">
                                        Step or run the bus sequence, or toggle RS/D0–D7 and click <strong>Pulse E</strong> to log transactions.
                                    </p>
                                ) : (
                                    [...state.log].reverse().map(entry => (
                                        <div key={entry.step} className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                                                <span>#{entry.step} • {entry.busMode}b • RS={entry.rs}</span>
                                                <span className="text-sky-300 font-bold">
                                                    {entry.isNibble ? `0x${entry.value.toString(16).toUpperCase()}` : `0x${hex2(entry.value)}`}
                                                </span>
                                            </div>
                                            <div className="text-slate-200 mt-0.5">{entry.decoded}</div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}

                        {inspectorTab === 'ddram' && (
                            <div className="space-y-3 font-mono text-[10px]">
                                {([
                                    { title: 'Line 1 (0x00–0x27)', base: 0x00 },
                                    { title: 'Line 2 (0x40–0x67)', base: 0x40 }
                                ] as const).map(line => (
                                    <div key={line.title}>
                                        <div className="text-slate-400 font-sans font-semibold text-[11px] mb-1.5">
                                            {line.title}
                                        </div>
                                        <div className="grid grid-cols-8 gap-1">
                                            {Array.from({ length: 40 }).map((_, i) => {
                                                const addr = line.base + i;
                                                const val = state.ddram[addr];
                                                const ch = val >= 0x20 && val <= 0x7e ? String.fromCharCode(val) : '·';
                                                const isAc = state.ramMode === 'ddram' && state.ac === addr;
                                                const shift = state.displayShift % 40;
                                                const rel = (i - shift + 40) % 40;
                                                const visible = rel < 16;
                                                return (
                                                    <div
                                                        key={addr}
                                                        className={`p-1 rounded border text-center ${
                                                            isAc
                                                                ? 'bg-sky-600/30 border-sky-400 text-white'
                                                                : visible
                                                                ? 'bg-slate-950 border-emerald-500/35 text-slate-200'
                                                                : 'bg-slate-950/50 border-slate-800/70 text-slate-500'
                                                        }`}
                                                        title={`Addr 0x${hex2(addr)}: 0x${hex2(val)} ('${ch}')`}
                                                    >
                                                        <div className="text-[9px] text-slate-500">{hex2(addr)}</div>
                                                        <div className="font-bold">{ch}</div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {inspectorTab === 'cgram' && (
                            <div className="space-y-3">
                                <div className="text-xs text-slate-400">
                                    Select a custom character slot (0x00–0x07) and click pixels to edit live CGRAM:
                                </div>
                                <div className="grid grid-cols-4 gap-1.5">
                                    {[0, 1, 2, 3, 4, 5, 6, 7].map(slot => (
                                        <button
                                            key={slot}
                                            type="button"
                                            onClick={() => setCgramSlot(slot)}
                                            className={`py-1 rounded-lg text-xs font-mono border transition ${
                                                cgramSlot === slot
                                                    ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400'
                                            }`}
                                        >
                                            Slot {slot}
                                        </button>
                                    ))}
                                </div>

                                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center gap-2">
                                    <div className="grid grid-rows-8 gap-1">
                                        {Array.from({ length: 8 }).map((_, row) => {
                                            const rowByte = state.cgram[cgramSlot * 8 + row] & 0x1f;
                                            return (
                                                <div key={row} className="flex items-center gap-1">
                                                    <span className="text-[10px] font-mono text-slate-500 w-7">
                                                        0x{hex2(rowByte)}
                                                    </span>
                                                    {[0, 1, 2, 3, 4].map(col => {
                                                        const lit = Boolean((rowByte >> (4 - col)) & 1);
                                                        return (
                                                            <button
                                                                key={col}
                                                                type="button"
                                                                onClick={() => handleToggleCgramPixel(row, col)}
                                                                className={`w-6 h-6 rounded border transition ${
                                                                    lit
                                                                        ? 'bg-emerald-400 border-emerald-300'
                                                                        : 'bg-slate-900 border-slate-700 hover:border-slate-500'
                                                                }`}
                                                                aria-label={`Toggle CGRAM slot ${cgramSlot} row ${row} col ${col}`}
                                                            />
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setState(prev => executeHd44780Byte(prev, 1, cgramSlot))}
                                        className="mt-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
                                    >
                                        Write Slot {cgramSlot} to LCD
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                    </div>
                </section>
            </main>

            {/* HD44780 & 7-Segment Reference Drawer */}
            {refOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                            <h2 className="text-sm font-bold text-slate-100">HD44780 &amp; Bus Script Reference</h2>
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
                                <h3 className="font-semibold text-sky-300 uppercase tracking-wider text-[11px] mb-2">
                                    HD44780 Command Set (RS = 0)
                                </h3>
                                <div className="space-y-1.5">
                                    {HD44780_COMMANDS_REF.map(cmd => (
                                        <div key={cmd.hex} className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                                            <div className="font-mono font-bold text-slate-100">
                                                {cmd.hex} — {cmd.name}
                                            </div>
                                            <p className="text-slate-400 mt-0.5">{cmd.desc}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <h3 className="font-semibold text-emerald-300 uppercase tracking-wider text-[11px] mb-2">
                                    Bus Sequence Script Commands
                                </h3>
                                <div className="space-y-1 font-mono text-[11px] bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-slate-300">
                                    <div><span className="text-sky-300">CMD 0x38</span> ; Send LCD command (RS=0)</div>
                                    <div><span className="text-sky-300">NIB 0x2</span>  ; Send 4-bit init nibble (D7..D4)</div>
                                    <div><span className="text-sky-300">DAT &apos;H&apos;</span>  ; Write ASCII/hex byte (RS=1)</div>
                                    <div><span className="text-sky-300">STR &quot;HI&quot;</span> ; Write string to DDRAM</div>
                                    <div><span className="text-sky-300">SEG 0 &apos;8&apos;</span>; Set 7-seg digit 0..3</div>
                                    <div><span className="text-sky-300">SEG4 &quot;12.34&quot;</span> ; Set all 4 7-seg digits</div>
                                </div>
                            </div>

                            <div>
                                <h3 className="font-semibold text-rose-300 uppercase tracking-wider text-[11px] mb-2">
                                    7-Segment Bit Mapping
                                </h3>
                                <p className="text-slate-400">
                                    Bit 0 = <code className="text-slate-200">a</code>, Bit 1 = <code className="text-slate-200">b</code>, Bit 2 = <code className="text-slate-200">c</code>, Bit 3 = <code className="text-slate-200">d</code>, Bit 4 = <code className="text-slate-200">e</code>, Bit 5 = <code className="text-slate-200">f</code>, Bit 6 = <code className="text-slate-200">g</code>, Bit 7 = <code className="text-slate-200">dp</code>.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Toast Notification */}
            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-slate-900 border border-sky-500/40 text-xs text-sky-200 shadow-lg">
                    {toast}
                </div>
            )}
        </div>
    );
}
