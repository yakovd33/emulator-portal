'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward, Timer
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleArmM0,
    cloneArmM0State,
    createInitialArmM0State,
    ISA_ARM_M0,
    PRESETS_ARM_M0,
    SRAM_BASE,
    stepArmM0,
    type ApsrFlags,
    type ArmM0State
} from '../../lib/emulators/armM0';

const OP_RE_ARM = /^(?:MOVS?|ADDS?|SUBS?|MULS?|ANDS?|ORRS?|EORS?|BICS?|MVNS?|NEGS?|RSBS|LSLS?|LSRS?|ASRS?|RORS?|CMP|CMN|TST|LDRB?|STRB?|PUSH|POP|B|BEQ|BNE|BCS|BHS|BCC|BLO|BMI|BPL|BVS|BVC|BHI|BLS|BGE|BLT|BGT|BLE|BLX?|BX|NOP|BKPT|WFI|SVC)$/i;
const REG_RE_ARM = /^(?:R(?:1[0-5]|[0-9])|SP|LR|PC)$/i;
const DIR_RE_ARM = /^(?:\.TEXT|\.GLOBAL|\.THUMB|\.SYNTAX|\.ALIGN|\.ORG)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_ARM_M0).map(([key, p]) => ({ key, label: p.label }));

const ARM_ISA_GUIDE: IsaGuideItem[] = ISA_ARM_M0.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: item.category === 'Branch' ? '1–4' : item.category === 'Memory' ? '2' : '1',
    summary: item.desc,
    example: item.mnemonic
}));

const REG_LABELS = [
    'R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7',
    'R8', 'R9', 'R10', 'R11', 'R12', 'SP', 'LR', 'PC'
];

export default function EmulatorArmM0() {
    const [selectedPreset, setSelectedPreset] = useState('gpio_knight_rider');
    const [code, setCode] = useState(PRESETS_ARM_M0.gpio_knight_rider.code);
    const assembled = useMemo(() => assembleArmM0(code), [code]);

    const [cpu, setCpu] = useState<ArmM0State>(() => createInitialArmM0State(assembleArmM0(PRESETS_ARM_M0.gpio_knight_rider.code)));
    const [history, setHistory] = useState<ArmM0State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [rightTab, setRightTab] = useState<'periph' | 'sram'>('periph');
    const [isaOpen, setIsaOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const showToast = useCallback((msg: string) => setToast(msg), []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    useEffect(() => {
        setRunning(false);
        setHistory([]);
        setCpu(createInitialArmM0State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneArmM0State(prev)]);
            return stepArmM0(prev);
        });
    }, [assembled.ok, showToast]);

    const handleStepBack = useCallback(() => {
        setRunning(false);
        setHistory(h => {
            if (h.length === 0) return h;
            const last = h[h.length - 1];
            setCpu(last);
            return h.slice(0, -1);
        });
    }, []);

    const handleReset = useCallback(() => {
        setRunning(false);
        setHistory([]);
        setCpu(createInitialArmM0State(assembled));
        showToast('ARM Cortex-M0+ reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialArmM0State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialArmM0State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepArmM0(cur);
            }
            return cur;
        });
    }, [assembled, showToast]);

    useEffect(() => {
        if (!running) return;
        const intervalMs = Math.max(16, Math.round(1000 / speedHz));
        const stepsPerTick = speedHz > 60 ? Math.ceil(speedHz / 60) : 1;
        const id = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) {
                    cur = stepArmM0(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_ARM_M0[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof ApsrFlags) => {
        setCpu(prev => {
            const next = cloneArmM0State(prev);
            next.flags[key] = !next.flags[key];
            return next;
        });
    };

    const toggleGpioIn = (bit: number) => {
        setCpu(prev => {
            const next = cloneArmM0State(prev);
            next.gpioIn ^= (1 << bit);
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.regs[15]] ?? null;
    const activeLine = currentInst ? currentInst.line : null;

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-100">
            {/* Top Bar */}
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-sky-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">ARM Cortex-M0+ Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                    Thumb-2 · 32-bit
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">R0–R15 · APSR Flags · SysTick &amp; GPIO MMIO · Link Register Trace</p>
                        </div>
                    </div>
                </div>

                {/* Execution Controls */}
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                        title="Reset CPU"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStepBack}
                        disabled={history.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium transition"
                        title="Step Back"
                    >
                        <StepBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={handleStep}
                        disabled={cpu.halted || !assembled.ok}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 disabled:opacity-40 text-sky-300 text-xs font-semibold transition"
                    >
                        <StepForward className="w-3.5 h-3.5" />
                        <span>Step</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleToggleRun}
                        disabled={!assembled.ok}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            running
                                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                    >
                        {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{running ? 'Pause' : 'Run'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleRunInstant}
                        disabled={!assembled.ok}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                        title="Run to BKPT / Halt"
                    >
                        <FastForward className="w-3.5 h-3.5" />
                    </button>

                    <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
                        <Gauge className="w-3.5 h-3.5 text-slate-400" />
                        <input
                            type="range"
                            min={1}
                            max={120}
                            value={speedHz}
                            onChange={e => setSpeedHz(Number(e.target.value))}
                            className="w-20 accent-sky-500"
                            aria-label="Execution speed in Hz"
                        />
                        <span className="font-mono text-[11px] text-slate-300 w-11 text-right">{speedHz} Hz</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsaOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition"
                    >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Thumb ISA</span>
                    </button>
                </div>
            </header>

            {/* Main Split Workspace */}
            <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
                {/* Left: ARM Thumb Assembly Editor */}
                <section className="lg:col-span-5 xl:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="ARM Thumb"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`0x${hex8(cpu.regs[15])}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_ARM}
                        opcodePattern={OP_RE_ARM}
                        directivePattern={DIR_RE_ARM}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Right: Registers, APSR, Thumb Decoder, Peripherals & SRAM */}
                <section className="lg:col-span-7 xl:col-span-7 p-4 lg:min-h-0 lg:h-full overflow-y-auto space-y-4">
                    {/* Thumb-2 Decoder Banner + Status */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                cpu.halted
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                    : running
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                        : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                            }`}>
                                {cpu.halted ? 'HALTED (BKPT)' : running ? 'RUNNING' : 'READY'}
                            </span>
                            <div className="font-mono text-xs text-slate-300">
                                <span className="text-slate-500">NEXT: </span>
                                {currentInst ? (
                                    <>
                                        <span className="text-sky-300 font-bold">{currentInst.op}</span>{' '}
                                        <span className="text-slate-200">{currentInst.args.join(', ')}</span>
                                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-amber-300">
                                            0x{hex4(currentInst.encoding)}
                                        </span>
                                    </>
                                ) : (
                                    <span className="text-slate-500">—</span>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">APSR</span>
                            {(['N', 'Z', 'C', 'V'] as const).map(flag => {
                                const on = cpu.flags[flag];
                                return (
                                    <button
                                        key={flag}
                                        type="button"
                                        onClick={() => toggleFlag(flag)}
                                        className={`w-7 h-7 rounded-lg font-mono text-xs font-bold border transition ${
                                            on
                                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                                                : 'bg-slate-950 text-slate-500 border-slate-800 hover:border-slate-700'
                                        }`}
                                        title={`Click to toggle APSR ${flag} flag`}
                                    >
                                        {flag}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* R0-R15 Register Bank */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                        <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                Core Registers (R0–R12, SP, LR, PC)
                            </h2>
                            <span className="text-[10px] font-mono text-slate-500">32-bit little-endian</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {REG_LABELS.map((label, idx) => {
                                const val = cpu.regs[idx];
                                const changed = cpu.lastChangedReg === idx;
                                const isSpecial = idx >= 13;
                                return (
                                    <div
                                        key={label}
                                        className={`rounded-lg px-2.5 py-2 border font-mono transition ${
                                            changed
                                                ? 'bg-sky-500/15 border-sky-500/50'
                                                : isSpecial
                                                    ? 'bg-slate-950/90 border-indigo-500/30'
                                                    : 'bg-slate-950/70 border-slate-800'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-[10px]">
                                            <span className={isSpecial ? 'text-indigo-300 font-bold' : 'text-emerald-400 font-bold'}>
                                                {label}
                                            </span>
                                            <span className="text-slate-500">{val | 0}</span>
                                        </div>
                                        <div className="text-xs text-slate-100 mt-0.5 tracking-tight">
                                            0x{hex8(val)}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Tabs: Peripherals & LR Trace vs SRAM */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
                        <div className="flex items-center justify-between px-3.5 pt-2.5 border-b border-slate-800">
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setRightTab('periph')}
                                    className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition ${
                                        rightTab === 'periph'
                                            ? 'border-sky-400 text-sky-300'
                                            : 'border-transparent text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    GPIO, SysTick &amp; LR Trace
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRightTab('sram')}
                                    className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition ${
                                        rightTab === 'sram'
                                            ? 'border-sky-400 text-sky-300'
                                            : 'border-transparent text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    SRAM Inspector (0x20000000)
                                </button>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 pb-1">
                                Cycles: {cpu.cycles}
                            </span>
                        </div>

                        {rightTab === 'periph' ? (
                            <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                {/* GPIO Output LEDs & Input Switches */}
                                <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-200">GPIO_OUT (0x40000000)</span>
                                        <span className="font-mono text-[11px] text-emerald-400">0x{hex2(cpu.gpioOut)}</span>
                                    </div>
                                    <div className="grid grid-cols-8 gap-1.5">
                                        {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                            const on = ((cpu.gpioOut >> bit) & 1) === 1;
                                            return (
                                                <div key={bit} className="flex flex-col items-center gap-1">
                                                    <div
                                                        className={`w-6 h-6 rounded-full border transition ${
                                                            on
                                                                ? 'bg-emerald-400 border-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.8)]'
                                                                : 'bg-slate-900 border-slate-700'
                                                        }`}
                                                    />
                                                    <span className="font-mono text-[9px] text-slate-500">P{bit}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div className="pt-2 border-t border-slate-800/80">
                                        <div className="flex items-center justify-between mb-1.5">
                                            <span className="text-[11px] font-semibold text-slate-400">GPIO_IN Switches (0x40000004)</span>
                                            <span className="font-mono text-[10px] text-sky-400">0x{hex2(cpu.gpioIn)}</span>
                                        </div>
                                        <div className="grid grid-cols-8 gap-1">
                                            {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                                const on = ((cpu.gpioIn >> bit) & 1) === 1;
                                                return (
                                                    <button
                                                        key={bit}
                                                        type="button"
                                                        onClick={() => toggleGpioIn(bit)}
                                                        className={`py-1 rounded font-mono text-[10px] border transition ${
                                                            on
                                                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                                                                : 'bg-slate-900 text-slate-500 border-slate-800'
                                                        }`}
                                                    >
                                                        {on ? '1' : '0'}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>

                                {/* SysTick Timer + Call Stack */}
                                <div className="space-y-3">
                                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-1.5">
                                                <Timer className="w-3.5 h-3.5 text-amber-400" />
                                                <span className="text-xs font-bold text-slate-200">SysTick Timer</span>
                                            </div>
                                            <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                                                cpu.sysTick.enabled
                                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                                    : 'bg-slate-900 text-slate-500 border-slate-700'
                                            }`}>
                                                {cpu.sysTick.enabled ? 'ENABLED' : 'STOPPED'}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                                            <div className="rounded bg-slate-900 px-2 py-1.5 border border-slate-800">
                                                <div className="text-[9px] text-slate-500">LOAD</div>
                                                <div className="text-slate-200">{cpu.sysTick.load}</div>
                                            </div>
                                            <div className="rounded bg-slate-900 px-2 py-1.5 border border-slate-800">
                                                <div className="text-[9px] text-slate-500">VAL</div>
                                                <div className="text-sky-300">{cpu.sysTick.val}</div>
                                            </div>
                                            <div className="rounded bg-slate-900 px-2 py-1.5 border border-slate-800">
                                                <div className="text-[9px] text-slate-500">WRAPS</div>
                                                <div className="text-amber-300">{cpu.sysTick.ticks}</div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                                        <div className="flex items-center justify-between mb-1.5">
                                            <span className="text-xs font-bold text-slate-200">Link Register (LR) Call Stack</span>
                                            <span className="font-mono text-[10px] text-slate-500">{cpu.callStack.length} active</span>
                                        </div>
                                        {cpu.callStack.length === 0 ? (
                                            <p className="text-[11px] text-slate-500 font-mono">No active BL frames (top-level execution)</p>
                                        ) : (
                                            <div className="space-y-1 max-h-24 overflow-y-auto font-mono text-[11px]">
                                                {cpu.callStack.map((frame, i) => (
                                                    <div key={i} className="flex items-center justify-between px-2 py-1 rounded bg-slate-900 border border-slate-800">
                                                        <span className="text-sky-300 font-semibold">BL {frame.label}</span>
                                                        <span className="text-slate-400">LR=0x{hex8(frame.lr)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="p-3.5 font-mono text-[11px] overflow-x-auto">
                                <div className="grid grid-cols-1 gap-1">
                                    {Array.from({ length: 16 }, (_, row) => {
                                        const baseOff = row * 16;
                                        return (
                                            <div key={row} className="flex items-center gap-2">
                                                <span className="text-slate-500 w-24 shrink-0">0x{hex8(SRAM_BASE + baseOff)}</span>
                                                <div className="grid grid-cols-16 gap-1 flex-1">
                                                    {Array.from({ length: 16 }, (_, col) => {
                                                        const off = baseOff + col;
                                                        const byte = cpu.sram[off];
                                                        const hot = cpu.lastChangedSram !== null && off >= cpu.lastChangedSram && off < cpu.lastChangedSram + 4;
                                                        return (
                                                            <span
                                                                key={col}
                                                                className={`px-1 py-0.5 rounded text-center ${
                                                                    hot
                                                                        ? 'bg-sky-500/30 text-sky-200 font-bold'
                                                                        : byte !== 0
                                                                            ? 'bg-slate-800 text-emerald-300'
                                                                            : 'text-slate-600'
                                                                }`}
                                                            >
                                                                {hex2(byte)}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="ARM Cortex-M0+ Thumb ISA"
                subtitle="Supported 16/32-bit Thumb-2 instructions, APSR flags & MMIO"
                items={ARM_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
