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
    assembleM68k,
    cloneM68kState,
    createInitialM68kState,
    ISA_M68K,
    PRESETS_M68K,
    stepM68k,
    toggleM68kSupervisor,
    type M68kFlags,
    type M68kState
} from '../../lib/emulators/m68k';

const OP_RE_M68K = /^(?:MOVE[QA]?|LEA|EXG|ADD[IQA]?|SUB[IQA]?|MUL[US]|DIVU|ANDI?|ORI?|EORI?|NOT|LSL|LSR|ASL|ASR|ROL|ROR|SWAP|EXT|CLR|NEG|TST|CMP[IA]?|BRA|BSR|JMP|JSR|RTS|BEQ|BNE|BGT|BGE|BLT|BLE|BHI|BLS|BCC|BCS|BMI|BPL|BVC|BVS|DBRA|DBF|TRAP|NOP|STOP)(?:\.[BWLS])?$/i;
const REG_RE_M68K = /^(?:D[0-7]|A[0-7]|SP|USP|SSP|PC|SR|CCR)$/i;
const DIR_RE_M68K = /^(?:\.?ORG|\.?END|DC\.[BWL])$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_M68K).map(([key, p]) => ({ key, label: p.label }));

const M68K_ISA_GUIDE: IsaGuideItem[] = ISA_M68K.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '4–38',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorM68k() {
    const [selectedPreset, setSelectedPreset] = useState('hello_trap');
    const [code, setCode] = useState(PRESETS_M68K.hello_trap.code);
    const assembled = useMemo(() => assembleM68k(code), [code]);

    const [cpu, setCpu] = useState<M68kState>(() => createInitialM68kState(assembleM68k(PRESETS_M68K.hello_trap.code)));
    const [history, setHistory] = useState<M68kState[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(20);
    const [memBase, setMemBase] = useState(0x2000);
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
        setCpu(createInitialM68kState(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneM68kState(prev)]);
            return stepM68k(prev);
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
        setCpu(createInitialM68kState(assembled));
        showToast('Motorola 68000 reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialM68kState(assembled));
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
            let cur = prev.halted ? createInitialM68kState(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepM68k(cur);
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
                    cur = stepM68k(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_M68K[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleCcrFlag = (key: keyof M68kFlags) => {
        if (key === 'S') {
            setCpu(prev => toggleM68kSupervisor(prev));
            return;
        }
        setCpu(prev => {
            const next = cloneM68kState(prev);
            next.flags[key] = !next.flags[key];
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.pc & 0xffff] ?? null;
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
                        <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-amber-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">Motorola 68000 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    16/32-bit · Big-Endian
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">D0–D7 · A0–A7 · USP / SSP Dual Stacks · SR &amp; CCR Flags · TRAP #0</p>
                        </div>
                    </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2">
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
                        title="Run to TRAP #0 Halt"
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
                            className="w-20 accent-amber-500"
                            aria-label="Execution speed in Hz"
                        />
                        <span className="font-mono text-[11px] text-slate-300 w-11 text-right">{speedHz} Hz</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsaOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 text-amber-300 text-xs font-semibold transition"
                    >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">68000 ISA</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
                {/* Left: 68000 Assembly Editor */}
                <section className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="68000 ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`$${hex4(cpu.pc)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_M68K}
                        opcodePattern={OP_RE_M68K}
                        directivePattern={DIR_RE_M68K}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Right: SR/CCR, D0-D7, A0-A7, USP/SSP, Console & Big-Endian Memory */}
                <section className="lg:col-span-7 p-4 lg:min-h-0 lg:h-full overflow-y-auto space-y-4">
                    {/* SR / CCR & Dual Stack Bar */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 font-mono text-xs">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                cpu.halted
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            }`}>
                                {cpu.halted ? 'HALTED' : cpu.flags.S ? 'SUPERVISOR' : 'USER'}
                            </span>
                            <span className="text-slate-400">
                                USP: <strong className="text-slate-200">${hex4(cpu.usp)}</strong>
                            </span>
                            <span className="text-slate-400">
                                SSP: <strong className="text-amber-300">${hex4(cpu.ssp)}</strong>
                            </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">SR / CCR</span>
                            {(['S', 'X', 'N', 'Z', 'V', 'C'] as const).map(flag => {
                                const on = cpu.flags[flag];
                                return (
                                    <button
                                        key={flag}
                                        type="button"
                                        onClick={() => toggleCcrFlag(flag)}
                                        className={`w-7 h-7 rounded-lg font-mono text-xs font-bold border transition ${
                                            on
                                                ? flag === 'S'
                                                    ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                                                    : 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                                                : 'bg-slate-950 text-slate-500 border-slate-800 hover:border-slate-700'
                                        }`}
                                        title={flag === 'S' ? 'Toggle Supervisor / User Mode (swaps A7 between SSP & USP)' : `Toggle CCR ${flag} flag`}
                                    >
                                        {flag}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Orthogonal 32-bit Register Banks: D0-D7 & A0-A7 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Data Registers (D0–D7)</h2>
                                <span className="text-[10px] font-mono text-slate-500">32-bit</span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 font-mono">
                                {Array.from({ length: 8 }, (_, idx) => {
                                    const val = cpu.D[idx];
                                    const hot = cpu.lastChangedD === idx;
                                    return (
                                        <div
                                            key={idx}
                                            className={`rounded-lg px-2.5 py-1.5 border transition ${
                                                hot ? 'bg-sky-500/15 border-sky-500/50' : 'bg-slate-950/80 border-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between text-[10px]">
                                                <span className="text-emerald-400 font-bold">D{idx}</span>
                                                <span className="text-slate-500">{val | 0}</span>
                                            </div>
                                            <div className="text-xs text-slate-100">${hex8(val)}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Address Registers (A0–A7)</h2>
                                <span className="text-[10px] font-mono text-slate-500">A7 = {cpu.flags.S ? 'SSP' : 'USP'}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 font-mono">
                                {Array.from({ length: 8 }, (_, idx) => {
                                    const val = cpu.A[idx];
                                    const hot = cpu.lastChangedA === idx;
                                    return (
                                        <div
                                            key={idx}
                                            className={`rounded-lg px-2.5 py-1.5 border transition ${
                                                hot
                                                    ? 'bg-amber-500/15 border-amber-500/50'
                                                    : idx === 7
                                                        ? 'bg-slate-950 border-amber-500/30'
                                                        : 'bg-slate-950/80 border-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between text-[10px]">
                                                <span className={idx === 7 ? 'text-amber-300 font-bold' : 'text-sky-400 font-bold'}>
                                                    A{idx}{idx === 7 ? ' (SP)' : ''}
                                                </span>
                                                <span className="text-slate-500">${hex4(val)}</span>
                                            </div>
                                            <div className="text-xs text-slate-100">${hex8(val)}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* TRAP #0 Console + Big-Endian Memory Inspector */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-col">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-1.5">
                                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">TRAP #0 Console</h3>
                                </div>
                                <span className="text-[10px] font-mono text-slate-500">D0=1/2/3</span>
                            </div>
                            <pre className="flex-1 min-h-[150px] max-h-[200px] overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-2.5 font-mono text-xs text-emerald-300 whitespace-pre-wrap">
                                {cpu.consoleOut || <span className="text-slate-600">(Run TRAP #0 to print output)</span>}
                            </pre>
                        </div>

                        <div className="md:col-span-7 rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                    Big-Endian RAM (${hex4(memBase)})
                                </h3>
                                <div className="flex gap-1 font-mono text-[10px]">
                                    {[0x1000, 0x2000, 0xef80].map(addr => (
                                        <button
                                            key={addr}
                                            type="button"
                                            onClick={() => setMemBase(addr)}
                                            className={`px-2 py-0.5 rounded border transition ${
                                                memBase === addr
                                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                                                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                                            }`}
                                        >
                                            ${hex4(addr)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 8 }, (_, row) => {
                                    const rowAddr = (memBase + row * 8) & 0xffff;
                                    return (
                                        <div key={row} className="flex items-center gap-2">
                                            <span className="text-slate-500 w-12 shrink-0">${hex4(rowAddr)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const a = (rowAddr + col) & 0xffff;
                                                    const b = cpu.memory[a];
                                                    const hot = cpu.lastChangedMem !== null && a >= cpu.lastChangedMem && a < cpu.lastChangedMem + 4;
                                                    return (
                                                        <span
                                                            key={col}
                                                            className={`px-1 py-0.5 rounded text-center ${
                                                                hot
                                                                    ? 'bg-amber-500/30 text-amber-200 font-bold'
                                                                    : b !== 0
                                                                        ? 'bg-slate-800 text-sky-300'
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
                title="Motorola 68000 ISA Reference"
                subtitle="Orthogonal 16/32-bit CISC instructions, addressing modes & TRAP #0"
                items={M68K_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
