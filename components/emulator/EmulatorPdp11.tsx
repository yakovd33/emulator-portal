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
    assemblePdp11,
    clonePdp11State,
    createInitialPdp11State,
    ISA_PDP11,
    PRESETS_PDP11,
    stepPdp11,
    toOct6,
    type Pdp11Flags,
    type Pdp11State
} from '../../lib/emulators/pdp11';

const OP_RE_PDP11 = /^(?:MOVB?|ADD|SUB|CMPB?|BITB?|BICB?|BISB?|CLRB?|INCB?|DECB?|NEGB?|COMB?|TSTB?|ASLB?|ASRB?|ROLB?|RORB?|SWAB|SOB|BR|BEQ|BNE|BMI|BPL|BCS|BCC|BLO|BHIS|BGT|BLT|BGE|BLE|JSR|RTS|JMP|HALT|NOP)$/i;
const REG_RE_PDP11 = /^(?:R[0-7]|SP|PC)$/i;
const DIR_RE_PDP11 = /^(?:\.?ORG|\.WORD|\.ASCII)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_PDP11).map(([key, p]) => ({ key, label: p.label }));

const PDP11_ISA_GUIDE: IsaGuideItem[] = ISA_PDP11.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1–4',
    summary: item.desc,
    example: item.mnemonic
}));

const REG_LABELS = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'SP (R6)', 'PC (R7)'];

export default function EmulatorPdp11() {
    const [selectedPreset, setSelectedPreset] = useState('tty_hello');
    const [code, setCode] = useState(PRESETS_PDP11.tty_hello.code);
    const assembled = useMemo(() => assemblePdp11(code), [code]);

    const [cpu, setCpu] = useState<Pdp11State>(() => createInitialPdp11State(assemblePdp11(PRESETS_PDP11.tty_hello.code)));
    const [history, setHistory] = useState<Pdp11State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [rightTab, setRightTab] = useState<'panel' | 'mem'>('panel');
    const [memBase, setMemBase] = useState(0o002000);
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
        setCpu(createInitialPdp11State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) { showToast('Fix MACRO-11 errors before stepping.'); return; }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), clonePdp11State(prev)]);
            return stepPdp11(prev);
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
        setCpu(createInitialPdp11State(assembled));
        showToast('DEC PDP-11 reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) { showToast('Fix MACRO-11 errors before running.'); return; }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialPdp11State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) { showToast('Fix MACRO-11 errors before running.'); return; }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialPdp11State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) cur = stepPdp11(cur);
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
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) cur = stepPdp11(cur);
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_PDP11[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof Pdp11Flags) => {
        setCpu(prev => {
            const next = clonePdp11State(prev);
            next.psw[key] = !next.psw[key];
            return next;
        });
    };

    const toggleSwitch = (bit: number) => {
        setCpu(prev => {
            const next = clonePdp11State(prev);
            next.switchReg ^= (1 << bit);
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.regs[7]] ?? null;
    const activeLine = currentInst && !cpu.halted ? currentInst.line : null;

    return (
        <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href="/" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-fuchsia-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">DEC PDP-11 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30">
                                    16-Bit Minicomputer · Octal
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                MACRO-11 Octal · Orthogonal R0–R7 · Front-Panel Switches · KL11 Teletype
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={handleToggleRun} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${running ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'}`}>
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
                        <FastForward className="w-3.5 h-3.5 text-fuchsia-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button type="button" onClick={handleReset} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input type="range" min={1} max={120} value={speedHz} onChange={e => setSpeedHz(Number(e.target.value))} className="w-16 accent-fuchsia-500" aria-label="Execution speed" />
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
                        langLabel="MACRO-11 (Octal)"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC (Oct)"
                        pcValue={toOct6(cpu.regs[7])}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_PDP11}
                        opcodePattern={OP_RE_PDP11}
                        directivePattern={DIR_RE_PDP11}
                    />
                </section>

                <section className="lg:col-span-3 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto pr-0.5">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Registers (Octal / Hex)</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${cpu.halted ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                {cpu.halted ? 'HALTED' : 'RUN'}
                            </span>
                        </div>
                        <div className="space-y-1.5 font-mono text-[11px]">
                            {REG_LABELS.map((label, i) => {
                                const val = cpu.regs[i];
                                const changed = cpu.lastChangedReg === i;
                                return (
                                    <div key={label} className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between ${changed ? 'bg-fuchsia-500/20 border-fuchsia-500/50 text-fuchsia-100' : 'bg-slate-950/90 border-slate-800 text-slate-300'}`}>
                                        <span className="text-slate-400 font-semibold">{label}</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-fuchsia-300 font-bold">{toOct6(val)}</span>
                                            <span className="text-[10px] text-slate-500">0x{hex4(val)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">PSW Condition Codes</div>
                        <div className="grid grid-cols-4 gap-1.5">
                            {(['N', 'Z', 'V', 'C'] as const).map(f => (
                                <button key={f} type="button" onClick={() => toggleFlag(f)} className={`py-2 rounded-lg font-mono text-xs font-bold border transition ${cpu.psw[f] ? 'bg-fuchsia-500/25 border-fuchsia-500/55 text-fuchsia-200' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                    <div>{f}</div>
                                    <div className="text-[10px] opacity-80">{cpu.psw[f] ? '1' : '0'}</div>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="lg:col-span-4 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button type="button" onClick={() => setRightTab('panel')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'panel' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            Front Panel &amp; Teletype
                        </button>
                        <button type="button" onClick={() => setRightTab('mem')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'mem' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            Core Memory
                        </button>
                    </div>

                    {rightTab === 'panel' ? (
                        <div className="space-y-3">
                            {/* Front Panel Display LEDs */}
                            <div className="rounded-xl bg-slate-900/80 border border-fuchsia-500/30 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>Display Register LEDs</span>
                                    <span className="text-fuchsia-300 font-bold">{toOct6(cpu.displayReg)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1">
                                    {Array.from({ length: 16 }, (_, idx) => {
                                        const bit = 15 - idx;
                                        const on = ((cpu.displayReg >> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1 rounded bg-slate-950 border border-slate-800">
                                                <span className={`w-2.5 h-2.5 rounded-full ${on ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]' : 'bg-slate-800'}`} />
                                                <span className="text-[8px] font-mono text-slate-500">{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Interactive Switch Register (177570) */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>Switch Register (177570)</span>
                                    <span className="text-amber-300 font-bold">{toOct6(cpu.switchReg)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1">
                                    {Array.from({ length: 16 }, (_, idx) => {
                                        const bit = 15 - idx;
                                        const on = ((cpu.switchReg >> bit) & 1) === 1;
                                        return (
                                            <button key={bit} type="button" onClick={() => toggleSwitch(bit)} className={`py-1.5 rounded font-mono text-[9px] font-bold border transition ${on ? 'bg-fuchsia-600/30 border-fuchsia-400 text-fuchsia-100' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                                {bit}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* KL11 Teletype Console */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span className="flex items-center gap-1.5"><Terminal className="w-3.5 h-3.5 text-emerald-400" /> KL11 Teletype (177566)</span>
                                    <span className="text-slate-500">Unibus MMIO</span>
                                </div>
                                <pre className="min-h-[64px] max-h-32 overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-2.5 font-mono text-xs text-emerald-300 whitespace-pre-wrap">
                                    {cpu.ttyOutput || 'Waiting for KL11 Teletype output...'}
                                </pre>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
                            <div className="flex flex-wrap gap-1">
                                {[
                                    ['Code 001000', 0o001000],
                                    ['Data 002000', 0o002000],
                                    ['Stack 003760', 0o003760]
                                ].map(([lbl, addr]) => (
                                    <button key={lbl as string} type="button" onClick={() => setMemBase(addr as number)} className={`px-2 py-1 rounded-md text-[10px] font-mono border transition ${memBase === addr ? 'bg-fuchsia-600 text-white border-fuchsia-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'}`}>
                                        {lbl}
                                    </button>
                                ))}
                            </div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const base = (memBase + row * 8) & 0xffff;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-14 shrink-0">{toOct6(base)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const a = (base + col) & 0xffff;
                                                    const val = cpu.memory[a];
                                                    const changed = cpu.lastChangedMem === a;
                                                    return (
                                                        <span key={col} className={`px-1 py-0.5 rounded text-center ${changed ? 'bg-fuchsia-500/35 text-fuchsia-100 font-bold' : val !== 0 ? 'bg-slate-800/80 text-sky-300' : 'bg-slate-950 text-slate-600'}`}>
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

            <IsaDrawer open={isaOpen} onClose={() => setIsaOpen(false)} title="DEC PDP-11 ISA Reference" subtitle="MACRO-11 orthogonal 16-bit minicomputer instructions" items={PDP11_ISA_GUIDE} />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-fuchsia-500/40 text-xs font-medium text-fuchsia-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
