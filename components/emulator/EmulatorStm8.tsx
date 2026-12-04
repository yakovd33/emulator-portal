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
    assembleStm8,
    cloneStm8State,
    createInitialStm8State,
    ISA_STM8,
    packCc,
    PRESETS_STM8,
    stepStm8,
    type Stm8Flags,
    type Stm8State
} from '../../lib/emulators/stm8';

const OP_RE_STM8 = /^(?:LDW?|MOV|CLRW?|ADDW?|ADC|SUBW?|SBC|CPW?|MUL|DIV|INCW?|DECW?|AND|OR|XOR|CPL|NEG|SWAPW?|SLL|SRL|SRA|RLC|RRC|BSET|BRES|BCPL|PUSHW?|POPW?|JP|JRA|JREQ|JRNE|JRC|JRULT|JRNC|JRUGE|JRMI|JRPL|CALL|RET|NOP|HALT|WFI)$/i;
const REG_RE_STM8 = /^(?:A|X|Y|SP|PC|CC|PB_ODR|PB_IDR|PD_ODR|TIM1_CCR1)$/i;
const DIR_RE_STM8 = /^(?:\.TEXT|\.DATA|\.ORG|\.BYTE|\.WORD)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const hex6 = (n: number) => (n & 0xffffff).toString(16).toUpperCase().padStart(6, '0');

const PRESET_LIST = Object.entries(PRESETS_STM8).map(([key, p]) => ({ key, label: p.label }));

const STM8_ISA_GUIDE: IsaGuideItem[] = ISA_STM8.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1–4',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorStm8() {
    const [selectedPreset, setSelectedPreset] = useState('gpio_shift');
    const [code, setCode] = useState(PRESETS_STM8.gpio_shift.code);
    const assembled = useMemo(() => assembleStm8(code), [code]);

    const [cpu, setCpu] = useState<Stm8State>(() => createInitialStm8State(assembleStm8(PRESETS_STM8.gpio_shift.code)));
    const [history, setHistory] = useState<Stm8State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [rightTab, setRightTab] = useState<'periph' | 'ram'>('periph');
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
        setCpu(createInitialStm8State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before stepping.'); return; }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneStm8State(prev)]);
            return stepStm8(prev);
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
        setCpu(createInitialStm8State(assembled));
        showToast('STM8S MCU reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialStm8State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialStm8State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) cur = stepStm8(cur);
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
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) cur = stepStm8(cur);
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_STM8[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof Stm8Flags) => {
        setCpu(prev => {
            const next = cloneStm8State(prev);
            next.cc[key] = !next.cc[key];
            return next;
        });
    };

    const togglePbIn = (bit: number) => {
        setCpu(prev => {
            const next = cloneStm8State(prev);
            next.pbIdr ^= (1 << bit);
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.PC] ?? null;
    const activeLine = currentInst && !cpu.halted ? currentInst.line : null;
    const pwmPct = Math.round((cpu.tim1Ccr1 / 255) * 100);

    return (
        <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href="/" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/35 flex items-center justify-center">
                            <Cpu className="w-4 h-4 text-sky-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">STM8S / STM8 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                    8-Bit CISC · 24-Bit PC
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                A / X / Y / SP · Hardware MUL/DIV · Atomic BSET/BRES · GPIO &amp; TIM1 PWM
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={handleToggleRun} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${running ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-sky-600 hover:bg-sky-500 text-white'}`}>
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
                        <FastForward className="w-3.5 h-3.5 text-sky-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button type="button" onClick={handleReset} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input type="range" min={1} max={120} value={speedHz} onChange={e => setSpeedHz(Number(e.target.value))} className="w-16 accent-sky-500" aria-label="Execution speed" />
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
                        langLabel="STM8 ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`$${hex6(cpu.PC)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_STM8}
                        opcodePattern={OP_RE_STM8}
                        directivePattern={DIR_RE_STM8}
                    />
                </section>

                <section className="lg:col-span-3 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto pr-0.5">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">STM8 Core Registers</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${cpu.halted ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                {cpu.halted ? 'HALTED' : 'READY'}
                            </span>
                        </div>
                        <div className="space-y-1.5 font-mono text-xs">
                            {[
                                { k: 'A', label: 'A (8-bit Acc)', val: `$${hex2(cpu.A)} (${cpu.A})` },
                                { k: 'X', label: 'X (16-bit Idx)', val: `$${hex4(cpu.X)} (${cpu.X})` },
                                { k: 'Y', label: 'Y (16-bit Idx)', val: `$${hex4(cpu.Y)} (${cpu.Y})` },
                                { k: 'SP', label: 'SP (16-bit)', val: `$${hex4(cpu.SP)}` },
                                { k: 'PC', label: 'PC (24-bit)', val: `$${hex6(cpu.PC)}` }
                            ].map(r => (
                                <div key={r.k} className={`px-2.5 py-2 rounded-lg border flex items-center justify-between ${cpu.lastChangedReg === r.k ? 'bg-sky-500/20 border-sky-500/50 text-sky-100' : 'bg-slate-950/90 border-slate-800 text-slate-300'}`}>
                                    <span className="text-slate-400">{r.label}</span>
                                    <span className="text-sky-300 font-bold">{r.val}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Condition Code (CC)</span>
                            <span className="text-slate-500">${hex2(packCc(cpu.cc))}</span>
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                            {(['V', 'I1', 'H', 'I0', 'N', 'Z', 'C'] as const).map(f => (
                                <button key={f} type="button" onClick={() => toggleFlag(f)} className={`py-1.5 rounded-lg font-mono text-[10px] font-bold border transition ${cpu.cc[f] ? 'bg-sky-500/25 border-sky-500/55 text-sky-200' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                    <div>{f}</div>
                                    <div className="text-[9px] opacity-80">{cpu.cc[f] ? '1' : '0'}</div>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="lg:col-span-4 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button type="button" onClick={() => setRightTab('periph')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'periph' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            GPIO &amp; TIM1 PWM
                        </button>
                        <button type="button" onClick={() => setRightTab('ram')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'ram' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            RAM ($0000–$03FF)
                        </button>
                    </div>

                    {rightTab === 'periph' ? (
                        <div className="space-y-3">
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>PB_ODR LEDs ($5005)</span>
                                    <span className="text-sky-300">${hex2(cpu.pbOdr)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {Array.from({ length: 8 }, (_, idx) => {
                                        const bit = 7 - idx;
                                        const on = ((cpu.pbOdr >> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                                                <span className={`w-3.5 h-3.5 rounded-full transition ${on ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]' : 'bg-slate-800'}`} />
                                                <span className="text-[9px] font-mono text-slate-500">PB{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>PD_ODR LEDs ($500F)</span>
                                    <span className="text-emerald-300">${hex2(cpu.pdOdr)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {Array.from({ length: 8 }, (_, idx) => {
                                        const bit = 7 - idx;
                                        const on = ((cpu.pdOdr >> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                                                <span className={`w-3.5 h-3.5 rounded-full transition ${on ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-800'}`} />
                                                <span className="text-[9px] font-mono text-slate-500">PD{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>TIM1_CCR1 PWM ($5265)</span>
                                    <span className="text-amber-300">{cpu.tim1Ccr1} / 255 ({pwmPct}%)</span>
                                </div>
                                <div className="h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                                    <div className="h-full bg-gradient-to-r from-sky-500 to-amber-400 transition-all duration-150" style={{ width: `${pwmPct}%` }} />
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>PB_IDR Switches ($5006)</span>
                                    <span className="text-slate-500">${hex2(cpu.pbIdr)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1">
                                    {Array.from({ length: 8 }, (_, bit) => {
                                        const high = ((cpu.pbIdr >> bit) & 1) === 1;
                                        return (
                                            <button key={bit} type="button" onClick={() => togglePbIn(bit)} className={`py-1.5 rounded-lg font-mono text-[10px] font-bold border transition ${high ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                                B{bit}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">SRAM Inspector ($0000 – $007F)</div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const off = row * 8;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-11 shrink-0">${hex4(off)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const byteOff = off + col;
                                                    const val = cpu.ram[byteOff];
                                                    const changed = cpu.lastChangedRam === byteOff;
                                                    return (
                                                        <span key={col} className={`px-1 py-0.5 rounded text-center ${changed ? 'bg-sky-500/35 text-sky-100 font-bold' : val !== 0 ? 'bg-slate-800/80 text-sky-300' : 'bg-slate-950 text-slate-600'}`}>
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

            <IsaDrawer open={isaOpen} onClose={() => setIsaOpen(false)} title="STM8 ISA Reference" subtitle="STM8S 8-bit CISC instructions, MUL/DIV, and atomic bit ops" items={STM8_ISA_GUIDE} />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-sky-500/40 text-xs font-medium text-sky-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
