'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, Shield, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    ARM_M4_SRAM_BASE,
    assembleArmM4,
    cloneArmM4State,
    createInitialArmM4State,
    floatToBits,
    ISA_ARM_M4,
    PRESETS_ARM_M4,
    stepArmM4,
    type ArmM4Flags,
    type ArmM4State
} from '../../lib/emulators/armM4';

const OP_RE_M4 = /^(?:MOVS?|MOVW|ADDS?|SUBS?|MULS?|SDIV|UDIV|ANDS?|ORRS?|EORS?|BICS?|MVNS?|NEGS?|LSLS?|LSRS?|ASRS?|RORS?|CMP|TST|MLA|MLS|SADD16|QADD16|SSUB16|UADD8|SSAT|CLZ|RBIT|REV|VMOV(?:\.F32)?|VADD\.F32|VSUB\.F32|VMUL\.F32|VDIV\.F32|VFMA\.F32|VSQRT\.F32|VABS\.F32|VNEG\.F32|VCMP\.F32|VMRS|VCVT\.F32\.S32|VCVT\.S32\.F32|LDR[BH]?|STR[BH]?|VLDR\.F32|VSTR\.F32|PUSH|POP|B|BEQ|BNE|BCS|BHS|BCC|BLO|BMI|BPL|BVS|BVC|BHI|BLS|BGE|BLT|BGT|BLE|BL|BX|NOP|BKPT|WFI)$/i;
const REG_RE_M4 = /^(?:R(?:1[0-5]|[0-9])|S(?:3[0-1]|[12][0-9]|[0-9])|SP|LR|PC|APSR_nzcv|FPSCR)$/i;
const DIR_RE_M4 = /^(?:\.TEXT|\.GLOBAL|\.THUMB|\.SYNTAX|\.FPU|\.ALIGN)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_ARM_M4).map(([key, p]) => ({ key, label: p.label }));

const M4_ISA_GUIDE: IsaGuideItem[] = ISA_ARM_M4.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: item.category.startsWith('FPU') ? '1–14' : item.category === 'Memory' ? '2' : '1',
    summary: item.desc,
    example: item.mnemonic
}));

const CORE_LABELS = [
    'R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7',
    'R8', 'R9', 'R10', 'R11', 'R12', 'SP', 'LR', 'PC'
];

const IRQ_NAMES = ['WWDG', 'PVD', 'TAMP', 'RTC', 'FLASH', 'RCC', 'EXTI0', 'EXTI1'];

function fmtFloat(v: number): string {
    if (!Number.isFinite(v)) return String(v);
    if (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3)) return v.toExponential(2);
    return Number(v.toFixed(4)).toString();
}

export default function EmulatorArmM4() {
    const [selectedPreset, setSelectedPreset] = useState('fpu_vector_norm');
    const [code, setCode] = useState(PRESETS_ARM_M4.fpu_vector_norm.code);
    const assembled = useMemo(() => assembleArmM4(code), [code]);

    const [cpu, setCpu] = useState<ArmM4State>(() => createInitialArmM4State(assembleArmM4(PRESETS_ARM_M4.fpu_vector_norm.code)));
    const [history, setHistory] = useState<ArmM4State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [rightTab, setRightTab] = useState<'fpu' | 'periph' | 'sram'>('fpu');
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
        setCpu(createInitialArmM4State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneArmM4State(prev)]);
            return stepArmM4(prev);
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
        setCpu(createInitialArmM4State(assembled));
        showToast('STM32 / ARM Cortex-M4F reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialArmM4State(assembled));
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
            let cur = prev.halted ? createInitialArmM4State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepArmM4(cur);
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
                    cur = stepArmM4(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_ARM_M4[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof ArmM4Flags) => {
        setCpu(prev => {
            const next = cloneArmM4State(prev);
            next.flags[key] = !next.flags[key];
            return next;
        });
    };

    const toggleGpioIn = (bit: number) => {
        setCpu(prev => {
            const next = cloneArmM4State(prev);
            next.gpioaIdr ^= (1 << bit);
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.regs[15]] ?? null;
    const activeLine = currentInst ? currentInst.line : null;

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-100">
            {/* Header */}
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
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-indigo-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">STM32 / ARM Cortex-M4F Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                    Thumb-2 · FPU · DSP
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                VFPv4-SP S0–S31 FPU · MLA/SIMD/SSAT DSP · STM32 RCC, GPIOA &amp; NVIC
                            </p>
                        </div>
                    </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={handleToggleRun}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            running
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        }`}
                    >
                        {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{running ? 'Pause' : 'Run'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStep}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <StepForward className="w-3.5 h-3.5 text-sky-400" />
                        <span>Step</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStepBack}
                        disabled={history.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium transition"
                    >
                        <StepBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={handleRunInstant}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <FastForward className="w-3.5 h-3.5 text-indigo-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input
                            type="range"
                            min={1}
                            max={120}
                            value={speedHz}
                            onChange={e => setSpeedHz(Number(e.target.value))}
                            className="w-16 accent-indigo-500"
                            aria-label="Execution speed"
                        />
                        <span className="w-10 text-right">{speedHz}Hz</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsaOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-medium transition"
                    >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>ISA Guide</span>
                    </button>
                </div>
            </header>

            {/* Main 3-Column Grid */}
            <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
                {/* Left: Code Editor */}
                <section className="lg:col-span-5 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full rounded-xl overflow-hidden border border-slate-800">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="ARM Thumb-2"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`0x${hex8(cpu.regs[15])}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_M4}
                        opcodePattern={OP_RE_M4}
                        directivePattern={DIR_RE_M4}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Middle: Core Registers & APSR Flags */}
                <section className="lg:col-span-3 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto pr-0.5">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Core Registers (R0–R15)</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${cpu.halted ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                {cpu.halted ? 'HALTED' : 'RUN'}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {CORE_LABELS.map((label, i) => {
                                const val = cpu.regs[i];
                                const changed = cpu.lastChangedReg === i;
                                return (
                                    <div
                                        key={label}
                                        className={`px-2 py-1 rounded-lg border flex items-center justify-between transition ${
                                            changed
                                                ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                                                : 'bg-slate-950/90 border-slate-800 text-slate-300'
                                        }`}
                                    >
                                        <span className="text-slate-500 font-semibold">{label}</span>
                                        <span className={val !== 0 ? 'text-sky-300 font-semibold' : 'text-slate-600'}>
                                            {hex8(val)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* APSR + Q Saturation Flag */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>APSR Flags (+DSP Q)</span>
                            <span className="text-slate-500">Clickable</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                            {(['N', 'Z', 'C', 'V', 'Q'] as const).map(f => (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => toggleFlag(f)}
                                    className={`py-2 rounded-lg font-mono text-xs font-bold border transition ${
                                        cpu.flags[f]
                                            ? f === 'Q'
                                                ? 'bg-amber-500/25 border-amber-500/60 text-amber-300'
                                                : 'bg-indigo-500/25 border-indigo-500/60 text-indigo-200'
                                            : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                                    }`}
                                >
                                    <div>{f}</div>
                                    <div className="text-[10px] opacity-80">{cpu.flags[f] ? '1' : '0'}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* FPSCR Readout */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">FPSCR (FPU Flags)</div>
                        <div className="grid grid-cols-4 gap-1.5 font-mono text-xs">
                            {(['N', 'Z', 'C', 'V'] as const).map(f => (
                                <div
                                    key={f}
                                    className={`py-1.5 rounded-lg text-center border ${
                                        cpu.fpscr[f]
                                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold'
                                            : 'bg-slate-950 border-slate-800 text-slate-600'
                                    }`}
                                >
                                    {f}={cpu.fpscr[f] ? '1' : '0'}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Right: FPU S0-S15 / STM32 Peripherals / SRAM */}
                <section className="lg:col-span-4 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto">
                    <div className="flex items-center gap-1 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button
                            type="button"
                            onClick={() => setRightTab('fpu')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'fpu' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            FPU (S0–S15)
                        </button>
                        <button
                            type="button"
                            onClick={() => setRightTab('periph')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'periph' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            STM32 &amp; NVIC
                        </button>
                        <button
                            type="button"
                            onClick={() => setRightTab('sram')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'sram' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            SRAM
                        </button>
                    </div>

                    {rightTab === 'fpu' && (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                <span>VFPv4-SP Single-Precision Bank</span>
                                <span className="text-indigo-300">IEEE-754 float32</span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                                {Array.from({ length: 16 }, (_, i) => {
                                    const fv = cpu.fpu[i];
                                    const bits = floatToBits(fv);
                                    const changed = cpu.lastChangedFpu === i;
                                    return (
                                        <div
                                            key={i}
                                            className={`px-2 py-1.5 rounded-lg border transition ${
                                                changed
                                                    ? 'bg-indigo-500/20 border-indigo-500/50'
                                                    : 'bg-slate-950/90 border-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-slate-400 font-bold">S{i}</span>
                                                <span className={fv !== 0 ? 'text-emerald-300 font-bold' : 'text-slate-600'}>
                                                    {fmtFloat(fv)}
                                                </span>
                                            </div>
                                            <div className="text-[9px] text-slate-500 text-right">0x{hex8(bits)}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {rightTab === 'periph' && (
                        <div className="space-y-3">
                            {/* GPIOA_ODR */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>GPIOA_ODR (0x40020014)</span>
                                    <span className="text-indigo-300">0x{hex2(cpu.gpioaOdr)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {Array.from({ length: 8 }, (_, idx) => {
                                        const bit = 7 - idx;
                                        const on = ((cpu.gpioaOdr >>> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                                                <span className={`w-3.5 h-3.5 rounded-full transition ${on ? 'bg-indigo-400 shadow-[0_0_8px_#818cf8]' : 'bg-slate-800'}`} />
                                                <span className="text-[9px] font-mono text-slate-500">PA{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* GPIOA_IDR Switches */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>GPIOA_IDR Input (0x40020010)</span>
                                    <span className="text-slate-500">0x{hex2(cpu.gpioaIdr)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1">
                                    {Array.from({ length: 8 }, (_, bit) => {
                                        const high = ((cpu.gpioaIdr >>> bit) & 1) === 1;
                                        return (
                                            <button
                                                key={bit}
                                                type="button"
                                                onClick={() => toggleGpioIn(bit)}
                                                className={`py-1.5 rounded-lg font-mono text-[10px] font-bold border transition ${
                                                    high
                                                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                                        : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                                                }`}
                                            >
                                                IN{bit}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* RCC & NVIC */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span className="flex items-center gap-1.5">
                                        <Shield className="w-3.5 h-3.5 text-indigo-400" />
                                        RCC &amp; NVIC Controller
                                    </span>
                                    <span className="text-sky-300">AHB1: 0x{hex8(cpu.rccAhb1Enr)}</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px]">
                                    {IRQ_NAMES.map((name, irq) => {
                                        const enabled = ((cpu.nvicIser0 >>> irq) & 1) === 1;
                                        return (
                                            <div
                                                key={name}
                                                className={`px-2 py-1.5 rounded-lg border text-center ${
                                                    enabled
                                                        ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300 font-bold'
                                                        : 'bg-slate-950 border-slate-800 text-slate-500'
                                                }`}
                                            >
                                                <div>{name}</div>
                                                <div className="text-[9px] opacity-75">IRQ{irq}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {rightTab === 'sram' && (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                SRAM Inspector (0x20000000 – 0x2000007F)
                            </div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const off = row * 8;
                                    const addr = (ARM_M4_SRAM_BASE + off) >>> 0;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-20 shrink-0">0x{hex8(addr)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const byteOff = off + col;
                                                    const val = cpu.sram[byteOff];
                                                    const changed = cpu.lastChangedSram === byteOff;
                                                    return (
                                                        <span
                                                            key={col}
                                                            className={`px-1 py-0.5 rounded text-center ${
                                                                changed
                                                                    ? 'bg-indigo-500/30 text-indigo-200 font-bold'
                                                                    : val !== 0
                                                                        ? 'bg-slate-800/80 text-sky-300'
                                                                        : 'bg-slate-950 text-slate-600'
                                                            }`}
                                                        >
                                                            {hex2(val)}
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
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="ARM Cortex-M4F ISA Reference"
                subtitle="Thumb-2 core, VFPv4-SP FPU, and DSP/SIMD extensions"
                items={M4_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-indigo-500/40 text-xs font-medium text-indigo-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
