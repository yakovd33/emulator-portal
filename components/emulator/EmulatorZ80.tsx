'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleZ80,
    cloneZ80State,
    createInitialZ80State,
    ISA_Z80,
    packZ80Flags,
    PRESETS_Z80,
    stepZ80,
    unpackZ80Flags,
    type Z80Flags,
    type Z80State
} from '../../lib/emulators/z80';

const OP_RE_Z80 = /^(?:LD|EX|EXX|LDI|LDIR|LDD|LDDR|CPI|CPIR|ADD|ADC|SUB|SBC|AND|OR|XOR|CP|INC|DEC|DAA|CPL|NEG|CCF|SCF|RLCA|RRCA|RLA|RRA|RLC|RRC|RL|RR|SLA|SRA|SRL|BIT|SET|RES|JP|JR|DJNZ|CALL|RET|RST|PUSH|POP|IN|OUT|NOP|HALT|DI|EI)$/i;
const REG_RE_Z80 = /^(?:A|F|B|C|D|E|H|L|AF|AF'|BC|DE|HL|IX|IY|SP|PC|I|R|NZ|Z|NC|PO|PE|P|M)$/i;
const DIR_RE_Z80 = /^(?:ORG|DB|DW|DEFB|DEFW|EQU|END)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_Z80).map(([key, p]) => ({ key, label: p.label }));

const Z80_ISA_GUIDE: IsaGuideItem[] = ISA_Z80.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.mnemonic.startsWith('LD') || item.mnemonic.startsWith('EX') ? 'Transfer' : item.mnemonic.startsWith('JP') || item.mnemonic.startsWith('DJNZ') || item.mnemonic.startsWith('CALL') ? 'Control' : 'ALU / Bit',
    flags: item.flags,
    cycles: '4–21',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorZ80() {
    const [selectedPreset, setSelectedPreset] = useState('block_ldir');
    const [code, setCode] = useState(PRESETS_Z80.block_ldir.code);
    const assembled = useMemo(() => assembleZ80(code), [code]);

    const [cpu, setCpu] = useState<Z80State>(() => createInitialZ80State(assembleZ80(PRESETS_Z80.block_ldir.code)));
    const [history, setHistory] = useState<Z80State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(14);
    const [memBase, setMemBase] = useState(0x2000);
    const [memInput, setMemInput] = useState('2000');
    const [editAddr, setEditAddr] = useState<number | null>(null);
    const [editVal, setEditVal] = useState('');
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
        setCpu(createInitialZ80State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-299), cloneZ80State(prev)]);
            return stepZ80(prev);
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
        setCpu(createInitialZ80State(assembled));
        showToast('Zilog Z80 reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialZ80State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast('Z80 Halted (HALT).');
            return;
        }
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-299), cloneZ80State(prev)]);
                return stepZ80(prev);
            });
        }, Math.max(12, Math.round(1000 / speedHz)));
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, showToast]);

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
        const preset = PRESETS_Z80[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded: ${preset.label}`);
    };

    const toggleFlag = (key: keyof Z80Flags) => {
        setCpu(prev => {
            const next = cloneZ80State(prev);
            const fl = unpackZ80Flags(next.F);
            fl[key] = !fl[key];
            next.F = packZ80Flags(fl);
            return next;
        });
    };

    const jumpMem = (addr: number) => {
        const aligned = addr & 0xfff0;
        setMemBase(aligned);
        setMemInput(hex4(aligned));
    };

    const commitMemEdit = (addr: number) => {
        const parsed = parseInt(editVal.trim(), 16);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0xff) {
            setCpu(prev => {
                const next = cloneZ80State(prev);
                next.memory[addr & 0xffff] = parsed;
                return next;
            });
        }
        setEditAddr(null);
    };

    const flags = unpackZ80Flags(cpu.F);
    const activeLine = assembled.addrToLine[cpu.PC] ?? null;

    const mainPairs = [
        { name: 'AF', val: (cpu.A << 8) | cpu.F, hi: `A:${hex2(cpu.A)}`, lo: `F:${hex2(cpu.F)}` },
        { name: 'BC', val: (cpu.B << 8) | cpu.C, hi: `B:${hex2(cpu.B)}`, lo: `C:${hex2(cpu.C)}` },
        { name: 'DE', val: (cpu.D << 8) | cpu.E, hi: `D:${hex2(cpu.D)}`, lo: `E:${hex2(cpu.E)}` },
        { name: 'HL', val: (cpu.H << 8) | cpu.L, hi: `H:${hex2(cpu.H)}`, lo: `L:${hex2(cpu.L)}` }
    ];
    const shadowPairs = [
        { name: "AF'", val: (cpu.Ap << 8) | cpu.Fp, hi: `A':${hex2(cpu.Ap)}`, lo: `F':${hex2(cpu.Fp)}` },
        { name: "BC'", val: (cpu.Bp << 8) | cpu.Cp, hi: `B':${hex2(cpu.Bp)}`, lo: `C':${hex2(cpu.Cp)}` },
        { name: "DE'", val: (cpu.Dp << 8) | cpu.Ep, hi: `D':${hex2(cpu.Dp)}`, lo: `E':${hex2(cpu.Ep)}` },
        { name: "HL'", val: (cpu.Hp << 8) | cpu.Lp, hi: `H':${hex2(cpu.Hp)}`, lo: `L':${hex2(cpu.Lp)}` }
    ];

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-200 font-sans select-none">
            <header className="shrink-0 bg-slate-900/95 border-b border-slate-800 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 z-30">
                <div className="flex items-center gap-3 flex-wrap">
                    <Link
                        href="/"
                        className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium transition"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Portal</span>
                    </Link>

                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-md shadow-violet-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">Zilog Z80 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30 rounded">
                                    Z80 / 8-Bit
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                        HALTED
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">Main &amp; Shadow Registers • IX/IY Index • LDIR Block Ops • 64KB RAM</p>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-slate-800 hidden md:block" />

                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={handleStepBack}
                            disabled={history.length === 0}
                            className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition disabled:opacity-40"
                            title="Step Backward"
                        >
                            <StepBack className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={handleStep}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition active:scale-95"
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
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-rose-950/70 hover:text-rose-300 text-slate-300 border border-slate-700 transition"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Reset</span>
                        </button>
                        <div className="hidden xl:flex items-center gap-2 bg-slate-800/80 border border-slate-700/80 rounded-lg px-2.5 py-1">
                            <Gauge className="w-3.5 h-3.5 text-sky-400" />
                            <input
                                type="range"
                                min={1}
                                max={60}
                                value={speedHz}
                                onChange={e => setSpeedHz(Number(e.target.value))}
                                className="w-20 accent-sky-500 cursor-pointer"
                            />
                            <span className="text-[11px] font-mono text-sky-400 w-10 text-right">{speedHz} Hz</span>
                        </div>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setIsaOpen(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition ml-auto"
                >
                    <BookOpen className="w-3.5 h-3.5 text-violet-400" />
                    <span className="hidden sm:inline">Z80 ISA</span>
                </button>
            </header>

            <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                <CodeEditor
                    code={code}
                    onChange={setCode}
                    activeLine={activeLine}
                    diagnostics={assembled.diagnostics}
                    langLabel="Z80 ASM"
                    cycles={cpu.cycles}
                    totalBytes={assembled.instructions.length * 2}
                    instCount={assembled.instructions.length}
                    pcLabel="PC"
                    pcValue={`0x${hex4(cpu.PC)}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_Z80}
                    opcodePattern={OP_RE_Z80}
                    directivePattern={DIR_RE_Z80}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 bg-slate-950/95">
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* Main & Shadow Registers, IX/IY, Flags, I/O Ports */}
                        <div className="xl:col-span-6 flex flex-col gap-3">
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="grid grid-cols-2 gap-2.5">
                            {/* Main Set */}
                            <div>
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-300 mb-1.5">
                                    Main Registers
                                </div>
                                <div className="space-y-1.5 font-mono">
                                    {mainPairs.map(r => (
                                        <div
                                            key={r.name}
                                            className={`p-2 rounded-lg border transition-colors ${
                                                cpu.lastChangedRegs.includes(r.name)
                                                    ? 'bg-violet-500/20 border-violet-400'
                                                    : 'bg-slate-950 border-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold text-slate-300">{r.name}</span>
                                                <span className="text-sm font-bold text-emerald-300">{hex4(r.val)}</span>
                                            </div>
                                            <div className="text-[10px] text-slate-500 flex justify-between mt-0.5">
                                                <span>{r.hi}</span>
                                                <span>{r.lo}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Shadow Set */}
                            <div>
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300 mb-1.5">
                                    Shadow (Alternate)
                                </div>
                                <div className="space-y-1.5 font-mono">
                                    {shadowPairs.map(r => (
                                        <div
                                            key={r.name}
                                            className={`p-2 rounded-lg border transition-colors ${
                                                cpu.lastChangedRegs.includes(r.name)
                                                    ? 'bg-sky-500/20 border-sky-400'
                                                    : 'bg-slate-950/70 border-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold text-slate-400">{r.name}</span>
                                                <span className="text-sm font-bold text-sky-300">{hex4(r.val)}</span>
                                            </div>
                                            <div className="text-[10px] text-slate-500 flex justify-between mt-0.5">
                                                <span>{r.hi}</span>
                                                <span>{r.lo}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Index & Pointer Registers */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                            Index &amp; Control Pointers
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono">
                            {[
                                { label: 'IX', val: hex4(cpu.IX), hi: cpu.lastChangedRegs.includes('IX') },
                                { label: 'IY', val: hex4(cpu.IY), hi: cpu.lastChangedRegs.includes('IY') },
                                { label: 'SP', val: hex4(cpu.SP), hi: cpu.lastChangedRegs.includes('SP') },
                                { label: 'PC', val: hex4(cpu.PC), hi: false }
                            ].map(p => (
                                <div
                                    key={p.label}
                                    className={`p-2 rounded-lg border text-center ${
                                        p.hi ? 'bg-amber-500/20 border-amber-400' : 'bg-slate-950 border-slate-800'
                                    }`}
                                >
                                    <div className="text-[10px] text-slate-400">{p.label}</div>
                                    <div className="text-xs font-bold text-amber-300">{p.val}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Clickable Flags */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                F Register Flags (Clickable)
                            </span>
                            <span className="text-[11px] font-mono text-violet-300">0x{hex2(cpu.F)}</span>
                        </div>
                        <div className="grid grid-cols-6 gap-1.5 font-mono">
                            {([
                                ['S', flags.S],
                                ['Z', flags.Z],
                                ['H', flags.H],
                                ['PV', flags.PV],
                                ['N', flags.N],
                                ['C', flags.C]
                            ] as [keyof Z80Flags, boolean][]).map(([k, on]) => (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() => toggleFlag(k)}
                                    className={`py-1.5 rounded-lg border flex flex-col items-center transition ${
                                        on
                                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                            : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-700'
                                    }`}
                                >
                                    <span className="text-[10px]">{k === 'PV' ? 'P/V' : k}</span>
                                    <span className="text-xs font-bold">{on ? '1' : '0'}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* I/O Port LED Monitor */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            I/O Port Monitor (OUT / IN)
                        </div>
                        {[0x00, 0x01].map(port => {
                            const val = cpu.ports[port];
                            return (
                                <div key={port} className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px] font-mono">
                                        <span className="text-slate-400">Port 0x{hex2(port)}</span>
                                        <span className="text-emerald-300 font-bold">0x{hex2(val)}</span>
                                    </div>
                                    <div className="grid grid-cols-8 gap-1">
                                        {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                            const lit = Boolean((val >> bit) & 1);
                                            return (
                                                <button
                                                    key={bit}
                                                    type="button"
                                                    onClick={() => {
                                                        setCpu(prev => {
                                                            const next = cloneZ80State(prev);
                                                            next.ports[port] ^= (1 << bit);
                                                            return next;
                                                        });
                                                    }}
                                                    className={`py-1 rounded border flex flex-col items-center font-mono text-[9px] ${
                                                        lit
                                                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                                            : 'bg-slate-950 border-slate-800 text-slate-500'
                                                    }`}
                                                >
                                                    <span>b{bit}</span>
                                                    <span className={`w-2 h-2 rounded-full mt-0.5 ${lit ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'bg-slate-800'}`} />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                        </div>

                        {/* 64KB Memory Hex Editor */}
                        <div className="xl:col-span-6 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col min-h-[360px] xl:max-h-[calc(100dvh-90px)] overflow-hidden">
                    <div className="shrink-0 p-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100">64KB Memory Hex View</span>
                        <div className="flex items-center gap-1 font-mono text-[11px]">
                            <input
                                value={memInput}
                                onChange={e => setMemInput(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                        const v = parseInt(memInput, 16);
                                        if (!Number.isNaN(v)) jumpMem(v);
                                    }
                                }}
                                className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200"
                                aria-label="Memory base hex address"
                            />
                            <button type="button" onClick={() => jumpMem(0x2000)} className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">2000</button>
                            <button type="button" onClick={() => jumpMem(cpu.SP)} className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">SP</button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 font-mono text-[11px] space-y-1">
                        {Array.from({ length: 16 }).map((_, row) => {
                            const rowAddr = (memBase + row * 8) & 0xffff;
                            return (
                                <div key={row} className="flex items-center gap-1">
                                    <span className="w-10 text-slate-500 shrink-0">{hex4(rowAddr)}</span>
                                    <div className="grid grid-cols-8 gap-1 flex-1">
                                        {Array.from({ length: 8 }).map((__, col) => {
                                            const addr = (rowAddr + col) & 0xffff;
                                            const val = cpu.memory[addr];
                                            const changed = cpu.lastChangedMem.includes(addr);
                                            return (
                                                <div
                                                    key={col}
                                                    onClick={() => {
                                                        setEditAddr(addr);
                                                        setEditVal(hex2(val));
                                                    }}
                                                    className={`py-0.5 rounded border text-center cursor-pointer ${
                                                        changed
                                                            ? 'bg-violet-500/30 border-violet-400 text-white'
                                                            : val !== 0
                                                            ? 'bg-slate-950 border-slate-700 text-emerald-300'
                                                            : 'bg-slate-950/60 border-slate-800/70 text-slate-500'
                                                    }`}
                                                >
                                                    {editAddr === addr ? (
                                                        <input
                                                            autoFocus
                                                            value={editVal}
                                                            onChange={e => setEditVal(e.target.value)}
                                                            onBlur={() => commitMemEdit(addr)}
                                                            onKeyDown={e => e.key === 'Enter' && commitMemEdit(addr)}
                                                            className="w-full bg-slate-900 text-center text-white outline-none"
                                                        />
                                                    ) : (
                                                        hex2(val)
                                                    )}
                                                </div>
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
                title="Zilog Z80 Instruction Set"
                subtitle="Main/Shadow registers, IX/IY indexing, and block transfers"
                items={Z80_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-slate-900 border border-violet-500/40 text-xs text-violet-200 shadow-lg">
                    {toast}
                </div>
            )}
        </div>
    );
}
