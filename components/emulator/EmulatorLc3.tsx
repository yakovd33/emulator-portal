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
    assembleLc3,
    cloneLc3State,
    createInitialLc3State,
    decodeLc3Word,
    ISA_LC3,
    PRESETS_LC3,
    stepLc3,
    type Lc3State
} from '../../lib/emulators/lc3';

const OP_RE_LC3 = /^(?:ADD|AND|NOT|LD|LDI|LDR|LEA|ST|STI|STR|BR(?:N|Z|P|NZ|NP|ZP|NZP)?|JMP|RET|JSR|JSRR|RTI|TRAP|GETC|OUT|PUTS|IN|PUTSP|HALT|NOP)$/i;
const REG_RE_LC3 = /^R[0-7]$/i;
const DIR_RE_LC3 = /^(?:\.ORIG|\.END|\.FILL|\.BLKW|\.STRINGZ)$/i;

const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const toSigned16 = (n: number) => {
    const v = n & 0xffff;
    return v >= 0x8000 ? v - 0x10000 : v;
};

const PRESET_LIST = Object.entries(PRESETS_LC3).map(([key, p]) => ({ key, label: p.label }));

const LC3_ISA_GUIDE: IsaGuideItem[] = ISA_LC3.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorLc3() {
    const [selectedPreset, setSelectedPreset] = useState('hello_puts');
    const [code, setCode] = useState(PRESETS_LC3.hello_puts.code);
    const assembled = useMemo(() => assembleLc3(code), [code]);

    const [cpu, setCpu] = useState<Lc3State>(() => createInitialLc3State(assembleLc3(PRESETS_LC3.hello_puts.code)));
    const [history, setHistory] = useState<Lc3State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(20);
    const [keyInput, setKeyInput] = useState('');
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
        setCpu(createInitialLc3State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneLc3State(prev)]);
            return stepLc3(prev);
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
        setCpu(createInitialLc3State(assembled));
        showToast('LC-3 CPU reset to .ORIG.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialLc3State(assembled));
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
            let cur = prev.halted ? createInitialLc3State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted && !cur.waitingForInput; i++) {
                cur = stepLc3(cur);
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
                if (prev.halted || prev.waitingForInput) {
                    setRunning(false);
                    return prev;
                }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted && !cur.waitingForInput; i++) {
                    cur = stepLc3(cur);
                }
                if (cur.halted || cur.waitingForInput) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_LC3[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const setConditionCode = (bit: 4 | 2 | 1) => {
        setCpu(prev => {
            const next = cloneLc3State(prev);
            next.psr = (next.psr & ~7) | bit;
            return next;
        });
    };

    const sendKeyboardInput = () => {
        if (!keyInput) return;
        setCpu(prev => {
            const next = cloneLc3State(prev);
            next.inputQueue += keyInput;
            next.waitingForInput = false;
            return next;
        });
        setKeyInput('');
    };

    const nextWord = cpu.memory[cpu.pc & 0xffff];
    const decoded = useMemo(() => decodeLc3Word(nextWord), [nextWord]);
    const activeLine = assembled.addrToLine[cpu.pc & 0xffff] ?? null;
    const isN = (cpu.psr & 4) !== 0;
    const isZ = (cpu.psr & 2) !== 0;
    const isP = (cpu.psr & 1) !== 0;

    // Memory rows around .ORIG
    const memStart = assembled.orig & 0xffff;
    const memRows = Array.from({ length: 24 }, (_, idx) => (memStart + idx) & 0xffff);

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
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-indigo-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">LC-3 Educational CPU</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                    16-bit · Patt &amp; Patel
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">R0–R7 · PC/IR/PSR (N/Z/P) · 16-bit Binary Decoder · TRAP x20–x25</p>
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
                        title="Run to HALT"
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
                            className="w-20 accent-indigo-500"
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
                        <span className="hidden sm:inline">LC-3 ISA</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
                {/* Left: LC-3 Assembly Editor */}
                <section className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="LC-3 ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalWords * 2}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`x${hex4(cpu.pc)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_LC3}
                        opcodePattern={OP_RE_LC3}
                        directivePattern={DIR_RE_LC3}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Right: 16-bit Binary Decoder, Registers, Console & x3000 Memory */}
                <section className="lg:col-span-7 p-4 lg:min-h-0 lg:h-full overflow-y-auto space-y-4">
                    {/* 16-bit Binary Instruction Decoder */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                    16-Bit Binary Decoder (MEM[PC])
                                </span>
                                <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                                    x{hex4(nextWord)} · {decoded.name}
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">CC (PSR)</span>
                                {([
                                    { key: 'N', bit: 4 as const, on: isN },
                                    { key: 'Z', bit: 2 as const, on: isZ },
                                    { key: 'P', bit: 1 as const, on: isP }
                                ]).map(f => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        onClick={() => setConditionCode(f.bit)}
                                        className={`w-7 h-7 rounded-lg font-mono text-xs font-bold border transition ${
                                            f.on
                                                ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/60'
                                                : 'bg-slate-950 text-slate-500 border-slate-800 hover:border-slate-700'
                                        }`}
                                        title={`Set PSR condition code to ${f.key}`}
                                    >
                                        {f.key}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 font-mono">
                            {decoded.fields.map((field, idx) => (
                                <div
                                    key={idx}
                                    className="flex-1 min-w-[72px] rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-center"
                                >
                                    <div className="text-[10px] text-slate-500">{field.label}</div>
                                    <div className="text-xs font-bold text-amber-300 tracking-widest mt-0.5">
                                        {field.bits}
                                    </div>
                                    <div className="text-[11px] text-sky-300 mt-0.5">{field.value}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* R0-R7 + PC / IR / PSR */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                        <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                Registers (R0–R7) &amp; Control
                            </h2>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                cpu.halted
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                    : cpu.waitingForInput
                                        ? 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35'
                                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            }`}>
                                {cpu.halted ? 'HALTED (TRAP x25)' : cpu.waitingForInput ? 'WAITING FOR KEYBOARD' : 'ACTIVE'}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                            {Array.from({ length: 8 }, (_, idx) => {
                                const val = cpu.regs[idx];
                                const changed = cpu.lastChangedReg === idx;
                                return (
                                    <div
                                        key={idx}
                                        className={`rounded-lg px-2.5 py-2 border transition ${
                                            changed
                                                ? 'bg-indigo-500/15 border-indigo-400/50'
                                                : 'bg-slate-950/80 border-slate-800'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-[10px]">
                                            <span className="text-emerald-400 font-bold">R{idx}</span>
                                            <span className="text-slate-500">{toSigned16(val)}</span>
                                        </div>
                                        <div className="text-xs text-slate-100 mt-0.5">x{hex4(val)}</div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-2 font-mono text-xs">
                            <div className="rounded-lg bg-slate-950 border border-indigo-500/30 px-2.5 py-1.5 flex items-center justify-between">
                                <span className="text-indigo-300 font-bold">PC</span>
                                <span className="text-slate-100">x{hex4(cpu.pc)}</span>
                            </div>
                            <div className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                                <span className="text-slate-400 font-bold">IR</span>
                                <span className="text-slate-100">x{hex4(cpu.ir)}</span>
                            </div>
                            <div className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                                <span className="text-slate-400 font-bold">PSR</span>
                                <span className="text-slate-100">x{hex4(cpu.psr)}</span>
                            </div>
                        </div>
                    </div>

                    {/* TRAP Console + x3000 Memory Inspector */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* TRAP Console */}
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-col">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-1.5">
                                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                        TRAP x20–x25 Console
                                    </h3>
                                </div>
                                <span className="text-[10px] font-mono text-slate-500">OUT / PUTS / GETC</span>
                            </div>
                            <pre className="flex-1 min-h-[140px] max-h-[220px] overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-2.5 font-mono text-xs text-emerald-300 whitespace-pre-wrap">
                                {cpu.consoleOut || <span className="text-slate-600">(No console output yet)</span>}
                            </pre>
                            <div className="mt-2 flex gap-1.5">
                                <input
                                    type="text"
                                    value={keyInput}
                                    onChange={e => setKeyInput(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') sendKeyboardInput(); }}
                                    placeholder="Queue keyboard input for GETC / IN..."
                                    className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                                />
                                <button
                                    type="button"
                                    onClick={sendKeyboardInput}
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition"
                                >
                                    Send
                                </button>
                            </div>
                        </div>

                        {/* x3000 Memory Inspector */}
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-col">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                    Memory Inspector (x{hex4(memStart)}+)
                                </h3>
                                <span className="text-[10px] font-mono text-slate-500">16-bit words</span>
                            </div>
                            <div className="max-h-[220px] overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 divide-y divide-slate-800/70 font-mono text-[11px]">
                                {memRows.map(addr => {
                                    const val = cpu.memory[addr];
                                    const isPc = addr === (cpu.pc & 0xffff);
                                    const hot = addr === cpu.lastChangedAddr;
                                    const ch = val >= 32 && val <= 126 ? String.fromCharCode(val) : '·';
                                    return (
                                        <div
                                            key={addr}
                                            className={`px-2.5 py-1 flex items-center justify-between ${
                                                isPc
                                                    ? 'bg-sky-500/15 text-sky-200'
                                                    : hot
                                                        ? 'bg-emerald-500/15 text-emerald-200'
                                                        : 'text-slate-300'
                                            }`}
                                        >
                                            <span className="text-slate-500">
                                                {isPc ? '▶ ' : '  '}x{hex4(addr)}
                                            </span>
                                            <span className="font-semibold">x{hex4(val)}</span>
                                            <span className="text-slate-500 w-14 text-right">{toSigned16(val)}</span>
                                            <span className="text-amber-300/80 w-6 text-right">{ch}</span>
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
                title="LC-3 Instruction Set Architecture"
                subtitle="16-bit Patt & Patel educational ISA, condition codes & TRAP vectors"
                items={LC3_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
