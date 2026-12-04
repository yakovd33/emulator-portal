'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BatteryCharging, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward, Timer
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleMsp430,
    cloneMsp430State,
    computeLpmMode,
    createInitialMsp430State,
    ISA_MSP430,
    MSP430_RAM_BASE,
    packSr,
    PRESETS_MSP430,
    stepMsp430,
    type Msp430Flags,
    type Msp430State
} from '../../lib/emulators/msp430';

const OP_RE_MSP = /^(?:(?:MOV|ADD|ADDC|SUB|SUBC|CMP|BIT|BIC|BIS|XOR|AND|INC|INCD|DEC|DECD|CLR|TST|INV|RLA|RLC|RRA|RRC|PUSH|POP)(?:\.[WB])?|SWPB|SXT|CALL|RET|RETI|JMP|JZ|JEQ|JNZ|JNE|JC|JHS|JNC|JLO|JN|JGE|JL|NOP|DINT|EINT|SETC|CLRC|SETZ|CLRZ|SETN|CLRN)$/i;
const REG_RE_MSP = /^(?:R(?:1[0-5]|[0-9])|PC|SP|SR|CG2|P1DIR|P1OUT|P1IN|P2OUT|TACTL|TAR|TACCR0|LPM[0-4]|GIE)$/i;
const DIR_RE_MSP = /^(?:\.TEXT|\.DATA|\.GLOBAL|\.WORD|\.BYTE|\.ORG)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_MSP430).map(([key, p]) => ({ key, label: p.label }));

const MSP_ISA_GUIDE: IsaGuideItem[] = ISA_MSP430.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1–4',
    summary: item.desc,
    example: item.mnemonic
}));

const REG_NAMES = ['PC', 'SP', 'SR', 'CG2', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12', 'R13', 'R14', 'R15'];

export default function EmulatorMsp430() {
    const [selectedPreset, setSelectedPreset] = useState('p1_led_chaser');
    const [code, setCode] = useState(PRESETS_MSP430.p1_led_chaser.code);
    const assembled = useMemo(() => assembleMsp430(code), [code]);

    const [cpu, setCpu] = useState<Msp430State>(() => createInitialMsp430State(assembleMsp430(PRESETS_MSP430.p1_led_chaser.code)));
    const [history, setHistory] = useState<Msp430State[]>([]);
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
        setCpu(createInitialMsp430State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before stepping.'); return; }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneMsp430State(prev)]);
            return stepMsp430(prev);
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
        setCpu(createInitialMsp430State(assembled));
        showToast('TI MSP430 reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialMsp430State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialMsp430State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) cur = stepMsp430(cur);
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
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) cur = stepMsp430(cur);
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_MSP430[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof Msp430Flags) => {
        setCpu(prev => {
            const next = cloneMsp430State(prev);
            next.flags[key] = !next.flags[key];
            next.regs[2] = packSr(next.flags);
            next.lpmMode = computeLpmMode(next.flags);
            return next;
        });
    };

    const toggleP1In = (bit: number) => {
        setCpu(prev => {
            const next = cloneMsp430State(prev);
            next.p1In ^= (1 << bit);
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.regs[0]] ?? null;
    const activeLine = currentInst && !cpu.halted ? currentInst.line : null;

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-100">
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href="/" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-rose-500/15 border border-rose-500/35 flex items-center justify-center">
                            <BatteryCharging className="w-4 h-4 text-rose-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">TI MSP430 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                    16-Bit Ultra-Low-Power
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                Orthogonal R0–R15 · SR &amp; LPM0–LPM4 · Port 1/2 I/O · Timer_A
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={handleToggleRun} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${running ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-rose-600 hover:bg-rose-500 text-white'}`}>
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
                        <FastForward className="w-3.5 h-3.5 text-rose-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button type="button" onClick={handleReset} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input type="range" min={1} max={120} value={speedHz} onChange={e => setSpeedHz(Number(e.target.value))} className="w-16 accent-rose-500" aria-label="Execution speed" />
                        <span className="w-10 text-right">{speedHz}Hz</span>
                    </div>
                    <button type="button" onClick={() => setIsaOpen(true)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-medium transition">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>ISA Guide</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
                <section className="lg:col-span-5 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full rounded-xl overflow-hidden border border-slate-800">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="MSP430 ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`0x${hex4(cpu.regs[0])}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_MSP}
                        opcodePattern={OP_RE_MSP}
                        directivePattern={DIR_RE_MSP}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                <section className="lg:col-span-3 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto pr-0.5">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-rose-400" />
                                Registers (R0–R15)
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${cpu.lpmMode === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                {cpu.lpmMode}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {REG_NAMES.map((name, i) => {
                                const val = cpu.regs[i];
                                const changed = cpu.lastChangedReg === i;
                                return (
                                    <div key={name} className={`px-2 py-1 rounded-lg border flex items-center justify-between ${changed ? 'bg-rose-500/20 border-rose-500/50 text-rose-200' : 'bg-slate-950/90 border-slate-800 text-slate-300'}`}>
                                        <span className="text-slate-500 font-semibold">{name}</span>
                                        <span className={val !== 0 ? 'text-sky-300 font-semibold' : 'text-slate-600'}>0x{hex4(val)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Status Register (SR)</span>
                            <span className="text-slate-500">0x{hex4(cpu.regs[2])}</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                            {(['V', 'N', 'Z', 'C', 'GIE'] as const).map(f => (
                                <button key={f} type="button" onClick={() => toggleFlag(f)} className={`py-1.5 rounded-lg font-mono text-[11px] font-bold border transition ${cpu.flags[f] ? 'bg-rose-500/25 border-rose-500/55 text-rose-200' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                    <div>{f}</div>
                                    <div className="text-[9px] opacity-80">{cpu.flags[f] ? '1' : '0'}</div>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="lg:col-span-4 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button type="button" onClick={() => setRightTab('periph')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'periph' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            Port 1/2 &amp; Timer_A
                        </button>
                        <button type="button" onClick={() => setRightTab('ram')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'ram' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            RAM (0x0200)
                        </button>
                    </div>

                    {rightTab === 'periph' ? (
                        <div className="space-y-3">
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>P1OUT LEDs (0x0021)</span>
                                    <span className="text-rose-300">DIR: 0x{hex2(cpu.p1Dir)} · OUT: 0x{hex2(cpu.p1Out)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {Array.from({ length: 8 }, (_, idx) => {
                                        const bit = 7 - idx;
                                        const on = ((cpu.p1Out >> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                                                <span className={`w-3.5 h-3.5 rounded-full transition ${on ? 'bg-rose-400 shadow-[0_0_8px_#fb7185]' : 'bg-slate-800'}`} />
                                                <span className="text-[9px] font-mono text-slate-500">P1.{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>P2OUT LEDs (0x0029)</span>
                                    <span className="text-sky-300">0x{hex2(cpu.p2Out)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {Array.from({ length: 8 }, (_, idx) => {
                                        const bit = 7 - idx;
                                        const on = ((cpu.p2Out >> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                                                <span className={`w-3.5 h-3.5 rounded-full transition ${on ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-800'}`} />
                                                <span className="text-[9px] font-mono text-slate-500">P2.{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>P1IN Switches (0x0020)</span>
                                    <span className="text-slate-500">0x{hex2(cpu.p1In)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1">
                                    {Array.from({ length: 8 }, (_, bit) => {
                                        const high = ((cpu.p1In >> bit) & 1) === 1;
                                        return (
                                            <button key={bit} type="button" onClick={() => toggleP1In(bit)} className={`py-1.5 rounded-lg font-mono text-[10px] font-bold border transition ${high ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'}`}>
                                                S{bit}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span className="flex items-center gap-1.5"><Timer className="w-3.5 h-3.5 text-amber-400" /> Timer_A Peripheral</span>
                                    <span className="text-amber-300">{cpu.timerTicks} rollovers</span>
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                                    <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">TACTL</span><span className="text-sky-300">0x{hex4(cpu.tactl)}</span></div>
                                    <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">TAR</span><span className="text-emerald-300">{cpu.tar}</span></div>
                                    <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">CCR0</span><span className="text-amber-300">{cpu.taccr0}</span></div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">RAM Inspector (0x0200 – 0x027F)</div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const off = row * 8;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-12 shrink-0">0x{hex4(MSP430_RAM_BASE + off)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const byteOff = off + col;
                                                    const val = cpu.ram[byteOff];
                                                    const changed = cpu.lastChangedRam === byteOff;
                                                    return (
                                                        <span key={col} className={`px-1 py-0.5 rounded text-center ${changed ? 'bg-rose-500/35 text-rose-100 font-bold' : val !== 0 ? 'bg-slate-800/80 text-sky-300' : 'bg-slate-950 text-slate-600'}`}>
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

            <IsaDrawer open={isaOpen} onClose={() => setIsaOpen(false)} title="TI MSP430 ISA Reference" subtitle="16-bit orthogonal RISC instructions & low-power modes" items={MSP_ISA_GUIDE} />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-rose-500/40 text-xs font-medium text-rose-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
