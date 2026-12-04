'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleM6809,
    cloneM6809State,
    createInitialM6809State,
    ISA_M6809,
    packCc6809,
    PRESETS_M6809,
    stepM6809,
    type M6809Flags,
    type M6809State
} from '../../lib/emulators/m6809';

const OP_RE_6809 = /^(?:LD[ABDXYUS]|ST[ABDXYUS]|ADD[ABD]|SUB[ABD]|AND[AB]|OR[AB]|EOR[AB]|CMP[ABDXY]|INC[AB]|DEC[AB]|CLR[AB]|NEG[AB]|COM[AB]|ASL[AB]|LSR[AB]|ASR[AB]|ROL[AB]|ROR[AB]|TST[AB]|MUL|ABX|SEX|TFR|EXG|LEA[XYUS]|PSH[SU]|PUL[SU]|BRA|BEQ|BNE|BCS|BCC|BLO|BHS|BMI|BPL|BGT|BLT|BGE|BLE|BSR|JSR|JMP|RTS|SWI|NOP)$/i;
const REG_RE_6809 = /^(?:A|B|D|X|Y|U|S|DP|PC|CC)$/i;
const DIR_RE_6809 = /^(?:\.?ORG|\.?DB|FCB)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_M6809).map(([key, p]) => ({ key, label: p.label }));

const M6809_ISA_GUIDE: IsaGuideItem[] = ISA_M6809.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '2–11',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorM6809() {
    const [selectedPreset, setSelectedPreset] = useState('mul_and_abx');
    const [code, setCode] = useState(PRESETS_M6809.mul_and_abx.code);
    const assembled = useMemo(() => assembleM6809(code), [code]);

    const [cpu, setCpu] = useState<M6809State>(() => createInitialM6809State(assembleM6809(PRESETS_M6809.mul_and_abx.code)));
    const [history, setHistory] = useState<M6809State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [memBase, setMemBase] = useState(0x0200);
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
        setCpu(createInitialM6809State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before stepping.'); return; }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneM6809State(prev)]);
            return stepM6809(prev);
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
        setCpu(createInitialM6809State(assembled));
        showToast('Motorola 6809 reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialM6809State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialM6809State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) cur = stepM6809(cur);
            return cur;
        });
    }, [assembled, showToast]);

    useEffect(() => {
        if (!running) return;
        const intervalMs = Math.max(16, Math.round(1000 / speedHz));
        const stepsPerTick = speedHz > 60 ? Math.ceil(speedHz / 60) : 1;
        const id = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) { setRunning(false); return prev; }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) cur = stepM6809(cur);
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_M6809[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof M6809Flags) => {
        setCpu(prev => {
            const next = cloneM6809State(prev);
            next.cc[key] = !next.cc[key];
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.PC] ?? null;
    const activeLine = currentInst && !cpu.halted ? currentInst.line : null;
    const dVal = (cpu.A << 8) | cpu.B;

    return (
        <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href="/" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-amber-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">Motorola 6809 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    8/16-Bit Big-Endian
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                A/B/D Accumulators · Dual U/S Stacks · Direct Page (DP) · LEAX Indexed Modes
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={handleToggleRun} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${running ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-amber-600 hover:bg-amber-500 text-white'}`}>
                        {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{running ? 'Pause' : 'Run'}</span>
                    </button>
                    <button type="button" onClick={handleStep} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <StepForward className="w-3.5 h-3.5 text-sky-400" />
                        <span>Step</span>
                    </button>
                    <button type="button" onClick={handleStepBack} disabled={history.length === 0} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium transition">
                        <StepBack className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={handleRunInstant} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <FastForward className="w-3.5 h-3.5 text-amber-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button type="button" onClick={handleReset} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input type="range" min={1} max={120} value={speedHz} onChange={e => setSpeedHz(Number(e.target.value))} className="w-16 accent-amber-500" aria-label="Execution speed" />
                        <span className="w-10 text-right">{speedHz}Hz</span>
                    </div>
                    <button type="button" onClick={() => setIsaOpen(true)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-medium transition">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>ISA Guide</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-0">
                <section className="lg:col-span-5 flex flex-col min-h-[420px] lg:h-[calc(100vh-84px)]">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="6809 ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`$${hex4(cpu.PC)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_6809}
                        opcodePattern={OP_RE_6809}
                        directivePattern={DIR_RE_6809}
                    />
                </section>

                <section className="lg:col-span-3 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto pr-0.5">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">6809 Registers</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${cpu.halted ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                {cpu.halted ? 'SWI HALT' : 'READY'}
                            </span>
                        </div>
                        <div className={`rounded-lg p-2 border font-mono text-xs ${['A', 'B', 'D'].includes(cpu.lastChangedReg ?? '') ? 'bg-amber-500/15 border-amber-500/50' : 'bg-slate-950 border-slate-800'}`}>
                            <div className="flex justify-between text-[10px] text-slate-400">
                                <span className="font-bold text-amber-300">D (16-bit A:B)</span>
                                <span className="text-amber-200 font-bold">${hex4(dVal)}</span>
                            </div>
                            <div className="mt-1 flex justify-between text-[11px]">
                                <span className="text-sky-300">A: ${hex2(cpu.A)}</span>
                                <span className="text-indigo-300">B: ${hex2(cpu.B)}</span>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {[
                                { k: 'X', v: `$${hex4(cpu.X)}` },
                                { k: 'Y', v: `$${hex4(cpu.Y)}` },
                                { k: 'U (User SP)', rk: 'U', v: `$${hex4(cpu.U)}` },
                                { k: 'S (Sys SP)', rk: 'S', v: `$${hex4(cpu.S)}` },
                                { k: 'DP (Page)', rk: 'DP', v: `$${hex2(cpu.DP)}00` },
                                { k: 'PC', rk: 'PC', v: `$${hex4(cpu.PC)}` }
                            ].map(r => (
                                <div key={r.k} className={`px-2 py-1.5 rounded-lg border flex items-center justify-between ${cpu.lastChangedReg === (r.rk ?? r.k) ? 'bg-amber-500/20 border-amber-500/50 text-amber-100' : 'bg-slate-950 border-slate-800 text-slate-300'}`}>
                                    <span className="text-slate-500">{r.k}</span>
                                    <span className="text-sky-300 font-bold">{r.v}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Condition Codes (CC)</span>
                            <span className="text-slate-500">${hex2(packCc6809(cpu.cc))}</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                            {(['E', 'F', 'H', 'I', 'N', 'Z', 'V', 'C'] as const).map(f => (
                                <button key={f} type="button" onClick={() => toggleFlag(f)} className={`py-1.5 rounded-lg font-mono text-[11px] font-bold border transition ${cpu.cc[f] ? 'bg-amber-500/25 border-amber-500/55 text-amber-200' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                    {f}={cpu.cc[f] ? '1' : '0'}
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="lg:col-span-4 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>64KB Memory (Big-Endian)</span>
                            <span className="text-amber-300">DP=${hex2(cpu.DP)}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                            {[
                                ['Code $0100', 0x0100],
                                ['Data $0200', 0x0200],
                                ['User U $03F0', 0x03f0],
                                ['Sys S $04F0', 0x04f0]
                            ].map(([lbl, addr]) => (
                                <button key={lbl as string} type="button" onClick={() => setMemBase(addr as number)} className={`px-2 py-1 rounded-md text-[10px] font-mono border transition ${memBase === addr ? 'bg-amber-600 text-white border-amber-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'}`}>
                                    {lbl}
                                </button>
                            ))}
                        </div>
                        <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                            {Array.from({ length: 16 }, (_, row) => {
                                const base = (memBase + row * 8) & 0xffff;
                                return (
                                    <div key={row} className="flex items-center gap-1.5">
                                        <span className="text-slate-500 w-11 shrink-0">${hex4(base)}</span>
                                        <div className="grid grid-cols-8 gap-1 flex-1">
                                            {Array.from({ length: 8 }, (_, col) => {
                                                const a = (base + col) & 0xffff;
                                                const val = cpu.memory[a];
                                                const changed = cpu.lastChangedMem === a;
                                                return (
                                                    <span key={col} className={`px-1 py-0.5 rounded text-center ${changed ? 'bg-amber-500/35 text-amber-100 font-bold' : val !== 0 ? 'bg-slate-800/80 text-sky-300' : 'bg-slate-950 text-slate-600'}`}>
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
                </section>
            </main>

            <IsaDrawer open={isaOpen} onClose={() => setIsaOpen(false)} title="Motorola 6809 ISA Reference" subtitle="Position-independent 8/16-bit CISC with dual stacks" items={M6809_ISA_GUIDE} />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-amber-500/40 text-xs font-medium text-amber-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
