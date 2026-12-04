'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward, Terminal
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleMips32,
    cloneMipsState,
    createInitialMipsState,
    ISA_MIPS32,
    MIPS_DATA_BASE,
    MIPS_REG_NAMES,
    PRESETS_MIPS32,
    stepMips32,
    type MipsState
} from '../../lib/emulators/mips32';

const OP_RE_MIPS = /^(?:ADDU?|SUBU?|ADDIU?|MULTU?|MUL|DIVU?|MFHI|MFLO|MTHI|MTLO|ANDI?|ORI?|XORI?|NOR|SLL|SRL|SRA|SLTU?|SLTIU?|LW|SW|LBU?|SB|LI|LA|LUI|MOVE|BEQ|BNE|BLT|BGT|BLE|BGE|BLEZ|BGTZ|J|JAL|JR|JALR|B|SYSCALL|NOP)$/i;
const REG_RE_MIPS = /^\$(?:zero|at|v[01]|a[0-3]|t[0-9]|s[0-7]|k[01]|gp|sp|fp|ra|[0-9]|[12][0-9]|3[01])$/i;
const DIR_RE_MIPS = /^(?:\.text|\.data|\.globl|\.global|\.align|\.asciiz|\.ascii|\.word|\.space)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_MIPS32).map(([key, p]) => ({ key, label: p.label }));

const MIPS_ISA_GUIDE: IsaGuideItem[] = ISA_MIPS32.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorMips32() {
    const [selectedPreset, setSelectedPreset] = useState('hello_syscall');
    const [code, setCode] = useState(PRESETS_MIPS32.hello_syscall.code);
    const [delaySlot, setDelaySlot] = useState(false);
    const assembled = useMemo(() => assembleMips32(code), [code]);

    const [cpu, setCpu] = useState<MipsState>(() => createInitialMipsState(assembleMips32(PRESETS_MIPS32.hello_syscall.code), false));
    const [history, setHistory] = useState<MipsState[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(20);
    const [regFilter, setRegFilter] = useState<'common' | 'all'>('common');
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
        setCpu(createInitialMipsState(assembled, delaySlot));
    }, [assembled, delaySlot]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneMipsState(prev)]);
            return stepMips32(prev);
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
        setCpu(createInitialMipsState(assembled, delaySlot));
        showToast('MIPS32 R2000 reset.');
    }, [assembled, delaySlot, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialMipsState(assembled, delaySlot));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, delaySlot, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialMipsState(assembled, delaySlot) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepMips32(cur);
            }
            return cur;
        });
    }, [assembled, delaySlot, showToast]);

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
                    cur = stepMips32(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_MIPS32[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const currentInst = assembled.addrToInst[cpu.pc] ?? null;
    const activeLine = currentInst ? currentInst.line : null;

    const visibleRegs = regFilter === 'all'
        ? Array.from({ length: 32 }, (_, i) => i)
        : [0, 2, 3, 4, 5, 8, 9, 10, 11, 16, 17, 18, 19, 29, 30, 31];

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
                        <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-cyan-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">MIPS32 R2000 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                    32-bit RISC · 5-Stage
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">32 GPRs + HI/LO · Pipeline Diagram · Branch Delay Slot · Syscall Console</p>
                        </div>
                    </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={delaySlot}
                            onChange={e => setDelaySlot(e.target.checked)}
                            className="accent-cyan-500"
                        />
                        <span>Delay Slot</span>
                    </label>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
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
                        title="Run to syscall 10"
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
                            className="w-20 accent-cyan-500"
                            aria-label="Execution speed in Hz"
                        />
                        <span className="font-mono text-[11px] text-slate-300 w-11 text-right">{speedHz} Hz</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsaOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-300 text-xs font-semibold transition"
                    >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">MIPS ISA</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
                {/* Left: MIPS32 Editor */}
                <section className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="MIPS ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`0x${hex8(cpu.pc)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_MIPS}
                        opcodePattern={OP_RE_MIPS}
                        directivePattern={DIR_RE_MIPS}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Right: 5-Stage Pipeline, GPRs + HI/LO, Console & Data Segment */}
                <section className="lg:col-span-7 p-4 lg:min-h-0 lg:h-full overflow-y-auto space-y-4">
                    {/* 5-Stage Pipeline Diagram */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                        <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                5-Stage Classic RISC Pipeline
                            </h2>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                cpu.halted
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                    : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                            }`}>
                                {cpu.halted ? 'EXITED (syscall 10)' : `CYCLE ${cpu.cycles}`}
                            </span>
                        </div>
                        <div className="grid grid-cols-5 gap-2 font-mono">
                            {(['IF', 'ID', 'EX', 'MEM', 'WB'] as const).map((stage, i) => {
                                const colors = [
                                    'border-sky-500/40 text-sky-300',
                                    'border-indigo-500/40 text-indigo-300',
                                    'border-amber-500/40 text-amber-300',
                                    'border-fuchsia-500/40 text-fuchsia-300',
                                    'border-emerald-500/40 text-emerald-300'
                                ];
                                return (
                                    <div key={stage} className={`rounded-lg bg-slate-950 border p-2 ${colors[i]}`}>
                                        <div className="text-[10px] font-bold opacity-80">{stage}</div>
                                        <div className="text-[11px] text-slate-200 truncate mt-1" title={cpu.pipeline[stage]}>
                                            {cpu.pipeline[stage]}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Registers + HI/LO */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                General-Purpose Registers + HI / LO
                            </h2>
                            <div className="flex gap-1 text-[10px] font-mono">
                                <button
                                    type="button"
                                    onClick={() => setRegFilter('common')}
                                    className={`px-2 py-0.5 rounded border ${
                                        regFilter === 'common'
                                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/45'
                                            : 'bg-slate-950 text-slate-400 border-slate-800'
                                    }`}
                                >
                                    Key 16
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRegFilter('all')}
                                    className={`px-2 py-0.5 rounded border ${
                                        regFilter === 'all'
                                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/45'
                                            : 'bg-slate-950 text-slate-400 border-slate-800'
                                    }`}
                                >
                                    All 32
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono">
                            {visibleRegs.map(idx => {
                                const val = cpu.regs[idx];
                                const hot = cpu.lastChangedReg === idx;
                                return (
                                    <div
                                        key={idx}
                                        className={`rounded-lg px-2.5 py-1.5 border transition ${
                                            hot ? 'bg-cyan-500/15 border-cyan-400/50' : 'bg-slate-950/80 border-slate-800'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-[10px]">
                                            <span className="text-emerald-400 font-bold">{MIPS_REG_NAMES[idx]}</span>
                                            <span className="text-slate-500">{val | 0}</span>
                                        </div>
                                        <div className="text-[11px] text-slate-200">0x{hex8(val)}</div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-xs">
                            <div className="rounded-lg bg-slate-950 border border-amber-500/30 px-3 py-1.5 flex items-center justify-between">
                                <span className="text-amber-300 font-bold">HI</span>
                                <span className="text-slate-100">0x{hex8(cpu.hi)} <span className="text-slate-500">({cpu.hi | 0})</span></span>
                            </div>
                            <div className="rounded-lg bg-slate-950 border border-amber-500/30 px-3 py-1.5 flex items-center justify-between">
                                <span className="text-amber-300 font-bold">LO</span>
                                <span className="text-slate-100">0x{hex8(cpu.lo)} <span className="text-slate-500">({cpu.lo | 0})</span></span>
                            </div>
                        </div>
                    </div>

                    {/* Syscall Console + .data Segment */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-col">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-1.5">
                                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Syscall Console</h3>
                                </div>
                                <span className="text-[10px] font-mono text-slate-500">$v0 = 1/4/10/11</span>
                            </div>
                            <pre className="flex-1 min-h-[140px] max-h-[200px] overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-2.5 font-mono text-xs text-emerald-300 whitespace-pre-wrap">
                                {cpu.consoleOut || <span className="text-slate-600">(Run syscall to print output)</span>}
                            </pre>
                        </div>

                        <div className="md:col-span-7 rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                    .data Segment (0x10010000+)
                                </h3>
                                <span className="text-[10px] font-mono text-slate-500">Little-endian bytes</span>
                            </div>
                            <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 8 }, (_, row) => {
                                    const baseOff = row * 8;
                                    return (
                                        <div key={row} className="flex items-center gap-2">
                                            <span className="text-slate-500 w-24 shrink-0">0x{hex8(MIPS_DATA_BASE + baseOff)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const off = baseOff + col;
                                                    const b = cpu.dataMem[off];
                                                    const addr = MIPS_DATA_BASE + off;
                                                    const hot = cpu.lastChangedMem !== null && addr >= cpu.lastChangedMem && addr < cpu.lastChangedMem + 4;
                                                    return (
                                                        <span
                                                            key={col}
                                                            className={`px-1 py-0.5 rounded text-center ${
                                                                hot
                                                                    ? 'bg-cyan-500/30 text-cyan-200 font-bold'
                                                                    : b !== 0
                                                                        ? 'bg-slate-800 text-emerald-300'
                                                                        : 'text-slate-600'
                                                            }`}
                                                        >
                                                            {hex2(b)}
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="MIPS32 R2000 ISA Reference"
                subtitle="Textbook 32-bit RISC instructions, pseudo-ops & SPIM syscalls"
                items={MIPS_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
