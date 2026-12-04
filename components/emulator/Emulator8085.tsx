'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FolderOpen, Gauge, Pause, Play,
    RotateCcw, Save, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer from './IsaDrawer';
import {
    assemble8085,
    cloneState8085,
    createInitialState8085,
    ISA_8085,
    packFlags8085,
    PRESETS_8085,
    step8085,
    type CpuState8085,
    type Flags8085
} from '../../lib/emulators/8085';

const REG_RE_8085 = /^(?:A|B|C|D|E|H|L|M|BC|DE|HL|SP|PSW|AF)$/i;
const DIR_RE_8085 = /^(?:ORG|DB|DW|DS|EQU|END)$/i;
const OP_RE_8085 = /^(?:MOV|MVI|LXI|LDA|STA|LHLD|SHLD|LDAX|STAX|XCHG|XTHL|SPHL|PCHL|ADD|ADI|ADC|ACI|SUB|SUI|SBB|SBI|INR|DCR|INX|DCX|DAD|DAA|ANA|ANI|ORA|ORI|XRA|XRI|CMP|CPI|RLC|RRC|RAL|RAR|CMA|CMC|STC|JMP|JZ|JNZ|JC|JNC|JP|JM|JPE|JPO|CALL|CZ|CNZ|CC|CNC|CP|CM|CPE|CPO|RET|RZ|RNZ|RC|RNC|RP|RM|RPE|RPO|RST|PUSH|POP|IN|OUT|NOP|HLT|EI|DI|RIM|SIM)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const bin8 = (n: number) => (n & 0xff).toString(2).padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_8085).map(([key, p]) => ({ key, label: p.label }));

export default function Emulator8085() {
    const [selectedPreset, setSelectedPreset] = useState('add16');
    const [code, setCode] = useState(PRESETS_8085.add16.code);
    const assembled = useMemo(() => assemble8085(code), [code]);

    const [cpu, setCpu] = useState<CpuState8085>(() => createInitialState8085(assemble8085(PRESETS_8085.add16.code)));
    const [history, setHistory] = useState<CpuState8085[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [isaOpen, setIsaOpen] = useState(false);
    const [memTab, setMemTab] = useState<'ram' | 'rom' | 'stack'>('ram');
    const [memBase, setMemBase] = useState(0x2000);
    const [memBaseInput, setMemBaseInput] = useState('2000');
    const [editingAddr, setEditingAddr] = useState<number | null>(null);
    const [editingVal, setEditingVal] = useState('');
    const [toast, setToast] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const showToast = useCallback((msg: string) => {
        setToast(msg);
    }, []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    // Reset CPU when code changes
    useEffect(() => {
        setRunning(false);
        setHistory([]);
        setCpu(createInitialState8085(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-499), cloneState8085(prev)]);
            return step8085(prev);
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
        setCpu(createInitialState8085(assembled));
        showToast('8085 CPU & Memory reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialState8085(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    // Run loop
    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast('CPU Halted (HLT).');
            return;
        }
        const intervalMs = Math.max(10, Math.round(1000 / speedHz));
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-499), cloneState8085(prev)]);
                return step8085(prev);
            });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, showToast]);

    // Keyboard shortcuts (F10 Step, Ctrl+S Save, Ctrl+O Open)
    const handleSave = useCallback(() => {
        const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedPreset || 'program'}_8085.asm`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Saved 8085 assembly file.');
    }, [code, selectedPreset, showToast]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'F10') {
                e.preventDefault();
                handleStep();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                handleSave();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
                e.preventDefault();
                fileInputRef.current?.click();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [handleStep, handleSave]);

    function handleSelectPreset(key: string) {
        const preset = PRESETS_8085[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded preset: ${preset.label}`);
    }

    function handleOpenFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setCode(reader.result);
                showToast(`Opened ${file.name}`);
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    }

    function toggleFlag(flag: keyof Flags8085) {
        setCpu(prev => {
            const next = cloneState8085(prev);
            next.flags[flag] = !next.flags[flag];
            return next;
        });
    }

    function togglePortBit(port: number, bit: number) {
        setCpu(prev => {
            const next = cloneState8085(prev);
            next.ports[port] ^= 1 << bit;
            next.lastChangedPorts = [port];
            return next;
        });
    }

    function jumpMemory(addr: number) {
        const aligned = addr & 0xfff0;
        setMemBase(aligned);
        setMemBaseInput(hex4(aligned));
    }

    function commitMemoryEdit(addr: number) {
        const parsed = parseInt(editingVal.trim(), 16);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0xff) {
            setCpu(prev => {
                const next = cloneState8085(prev);
                next.memory[addr & 0xffff] = parsed;
                next.lastChangedMem = [addr & 0xffff];
                return next;
            });
        }
        setEditingAddr(null);
    }

    const activeLine = assembled.addrToLine[cpu.PC] ?? null;
    const hlAddr = ((cpu.H << 8) | cpu.L) & 0xffff;
    const bcVal = ((cpu.B << 8) | cpu.C) & 0xffff;
    const deVal = ((cpu.D << 8) | cpu.E) & 0xffff;
    const pswByte = packFlags8085(cpu.flags);

    const regCardCls = (name: string) =>
        `bg-slate-950/90 border rounded-lg p-2 transition-colors ${
            cpu.lastChangedRegs.includes(name)
                ? 'border-sky-400/90 bg-sky-500/15'
                : 'border-slate-800'
        }`;

    return (
        <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-slate-950 text-slate-200 font-sans select-none">
            {/* Top Toolbar */}
            <header className="shrink-0 bg-slate-900/95 border-b border-slate-800 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 z-30">
                <div className="flex items-center gap-3 flex-wrap">
                    <Link
                        href="/"
                        className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium transition"
                        title="Back to SiliconBench Portal"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Portal</span>
                    </Link>

                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-md shadow-amber-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">8085 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
                                    Intel 8085
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                        HALTED
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">8-Bit Microprocessor Simulator &amp; Assembler</p>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-slate-800 hidden md:block" />

                    {/* Execution Controls */}
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={handleStepBack}
                            disabled={history.length === 0}
                            className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Step Backward"
                            aria-label="Step Backward"
                        >
                            <StepBack className="w-3.5 h-3.5" />
                        </button>

                        <button
                            type="button"
                            onClick={handleStep}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm shadow-sky-500/25 transition active:scale-95"
                            title="Step One Instruction (F10)"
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
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-rose-950/70 hover:text-rose-300 hover:border-rose-700/70 text-slate-300 border border-slate-700 transition active:scale-95"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Reset</span>
                        </button>

                        <div className="hidden xl:flex items-center gap-2 bg-slate-800/80 border border-slate-700/80 rounded-lg px-2.5 py-1">
                            <Gauge className="w-3.5 h-3.5 text-sky-400" />
                            <input
                                type="range"
                                min={1}
                                max={100}
                                value={speedHz}
                                onChange={e => setSpeedHz(Number(e.target.value))}
                                className="w-20 accent-sky-500 cursor-pointer"
                                aria-label="Execution speed in Hz"
                            />
                            <span className="text-[11px] font-mono text-sky-400 w-11 text-right">{speedHz} Hz</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap ml-auto">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".asm,.s,.txt"
                        onChange={handleOpenFile}
                        className="hidden"
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition"
                    >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Open</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition"
                    >
                        <Save className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Save</span>
                    </button>
                    <div className="h-6 w-px bg-slate-800" />
                    <button
                        type="button"
                        onClick={() => setIsaOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 border border-indigo-500/40 transition"
                    >
                        <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                        <span>ISA Guide</span>
                    </button>
                </div>
            </header>

            {/* Main Split Workspace */}
            <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                <CodeEditor
                    code={code}
                    onChange={setCode}
                    activeLine={activeLine}
                    diagnostics={assembled.diagnostics}
                    langLabel="8085 ASM"
                    cycles={cpu.cycles}
                    totalBytes={assembled.totalBytes}
                    instCount={cpu.instructions}
                    pcLabel="PC"
                    pcValue={`${hex4(cpu.PC)}H`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_8085}
                    opcodePattern={OP_RE_8085}
                    directivePattern={DIR_RE_8085}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 flex flex-col min-h-0 overflow-y-auto p-3 gap-3 bg-slate-950/95">
                    {/* Row 1: Registers & Flags */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* Core & Register Pairs */}
                        <div className="xl:col-span-7 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">CPU Registers</h2>
                                <span className="text-[10px] font-mono text-slate-500">8-BIT &amp; 16-BIT PAIRS</span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                                {/* Accumulator A */}
                                <div className={regCardCls('A')}>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-sky-400">A (ACC)</span>
                                        <span className="text-[10px] text-slate-400">{cpu.A}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline justify-between">
                                        <span className="text-base font-bold text-slate-100">{hex2(cpu.A)}H</span>
                                        <span className="text-[10px] text-slate-400">{bin8(cpu.A)}b</span>
                                    </div>
                                </div>

                                {/* BC Pair */}
                                <div className={regCardCls('B') + (cpu.lastChangedRegs.includes('C') ? ' border-sky-400/90 bg-sky-500/15' : '')}>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-indigo-400">BC</span>
                                        <span className="text-[10px] text-slate-400">{bcVal}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline justify-between">
                                        <span className="text-base font-bold text-slate-100">{hex4(bcVal)}H</span>
                                        <span className="text-[10px] text-slate-400">B:{hex2(cpu.B)} C:{hex2(cpu.C)}</span>
                                    </div>
                                </div>

                                {/* DE Pair */}
                                <div className={regCardCls('D') + (cpu.lastChangedRegs.includes('E') ? ' border-sky-400/90 bg-sky-500/15' : '')}>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-cyan-400">DE</span>
                                        <span className="text-[10px] text-slate-400">{deVal}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline justify-between">
                                        <span className="text-base font-bold text-slate-100">{hex4(deVal)}H</span>
                                        <span className="text-[10px] text-slate-400">D:{hex2(cpu.D)} E:{hex2(cpu.E)}</span>
                                    </div>
                                </div>

                                {/* HL Pair */}
                                <div className={regCardCls('H') + (cpu.lastChangedRegs.includes('L') ? ' border-sky-400/90 bg-sky-500/15' : '')}>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-purple-400">HL (M Ptr)</span>
                                        <span className="text-[10px] text-slate-400">M={hex2(cpu.memory[hlAddr])}H</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline justify-between">
                                        <span className="text-base font-bold text-slate-100">{hex4(hlAddr)}H</span>
                                        <span className="text-[10px] text-slate-400">H:{hex2(cpu.H)} L:{hex2(cpu.L)}</span>
                                    </div>
                                </div>

                                {/* PC */}
                                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-2">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-emerald-400">PC</span>
                                        <span className="text-[10px] text-slate-400">{cpu.PC}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline justify-between">
                                        <span className="text-base font-bold text-emerald-300">{hex4(cpu.PC)}H</span>
                                        <span className="text-[10px] text-slate-500">16-bit</span>
                                    </div>
                                </div>

                                {/* SP */}
                                <div className={regCardCls('SP')}>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-amber-400">SP</span>
                                        <span className="text-[10px] text-slate-400">{cpu.SP}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline justify-between">
                                        <span className="text-base font-bold text-slate-100">{hex4(cpu.SP)}H</span>
                                        <span className="text-[10px] text-slate-500">Stack</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Flags (PSW) */}
                        <div className="xl:col-span-5 bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Flag Register (F)</h2>
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-slate-400">Click to toggle</span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-xs font-bold text-sky-400">
                                        {hex2(pswByte)}H
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-5 gap-1.5 font-mono text-center my-auto">
                                {(
                                    [
                                        { key: 'S', bit: 'b7', name: 'Sign' },
                                        { key: 'Z', bit: 'b6', name: 'Zero' },
                                        { key: 'AC', bit: 'b4', name: 'Aux' },
                                        { key: 'P', bit: 'b2', name: 'Parity' },
                                        { key: 'CY', bit: 'b0', name: 'Carry' }
                                    ] as const
                                ).map(f => {
                                    const active = cpu.flags[f.key];
                                    return (
                                        <button
                                            key={f.key}
                                            type="button"
                                            onClick={() => toggleFlag(f.key)}
                                            className={`rounded-lg p-2 border transition cursor-pointer ${
                                                active
                                                    ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm shadow-sky-500/20'
                                                    : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:border-slate-600'
                                            }`}
                                            title={`Toggle ${f.name} Flag`}
                                        >
                                            <div className="text-[10px] text-slate-500">{f.bit}</div>
                                            <div className="text-xs font-bold">{f.key}</div>
                                            <div className={`text-sm font-extrabold mt-0.5 ${active ? 'text-sky-300' : 'text-slate-600'}`}>
                                                {active ? '1' : '0'}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                                <span>INTE: <strong className={cpu.inte ? 'text-emerald-400' : 'text-slate-500'}>{cpu.inte ? 'ENABLED' : 'DISABLED'}</strong></span>
                                <span>PSW: <strong className="text-slate-200">{hex2(cpu.A)}{hex2(pswByte)}H</strong></span>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Interactive I/O Ports (00H - 03H) */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">I/O Ports &amp; LEDs (IN / OUT 00H–03H)</h2>
                            <span className="text-[10px] text-slate-400">Click LED pin to toggle input bit</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono">
                            {[0, 1, 2, 3].map(port => {
                                const val = cpu.ports[port];
                                const changed = cpu.lastChangedPorts.includes(port);
                                return (
                                    <div
                                        key={port}
                                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-950/90 border ${
                                            changed ? 'border-emerald-400/80' : 'border-slate-800'
                                        }`}
                                    >
                                        <span className="text-xs font-bold text-amber-300 w-16">PORT {hex2(port)}H</span>
                                        <div className="flex items-center gap-1.5">
                                            {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                                const on = ((val >> bit) & 1) === 1;
                                                return (
                                                    <button
                                                        key={bit}
                                                        type="button"
                                                        onClick={() => togglePortBit(port, bit)}
                                                        title={`Port ${hex2(port)}H bit ${bit}`}
                                                        className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center border transition ${
                                                            on
                                                                ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                                                                : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-slate-500'
                                                        }`}
                                                    >
                                                        {bit}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <span className="text-xs font-bold text-slate-200 w-10 text-right">{hex2(val)}H</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Row 3: Memory / Machine Code / Stack */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                                {(['ram', 'rom', 'stack'] as const).map(tab => (
                                    <button
                                        key={tab}
                                        type="button"
                                        onClick={() => setMemTab(tab)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                                            memTab === tab
                                                ? 'bg-sky-600 text-white'
                                                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        {tab === 'ram' ? 'Memory (64KB)' : tab === 'rom' ? 'Machine Code' : 'Stack (SP)'}
                                    </button>
                                ))}
                            </div>

                            {memTab === 'ram' && (
                                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                    <button type="button" onClick={() => jumpMemory(0x0000)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">0000H</button>
                                    <button type="button" onClick={() => jumpMemory(0x2000)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">2000H</button>
                                    <button type="button" onClick={() => jumpMemory(hlAddr)} className="px-2 py-0.5 rounded bg-purple-950/70 hover:bg-purple-900/70 text-purple-300 border border-purple-700/50">HL</button>
                                    <button type="button" onClick={() => jumpMemory(cpu.SP)} className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/70 text-amber-300 border border-amber-700/50">SP</button>
                                    <form
                                        onSubmit={e => {
                                            e.preventDefault();
                                            const v = parseInt(memBaseInput, 16);
                                            if (!Number.isNaN(v)) jumpMemory(v);
                                        }}
                                        className="flex items-center gap-1"
                                    >
                                        <input
                                            type="text"
                                            value={memBaseInput}
                                            onChange={e => setMemBaseInput(e.target.value.toUpperCase())}
                                            maxLength={4}
                                            aria-label="Memory base hex address"
                                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-center text-sky-300 outline-none focus:border-sky-500"
                                        />
                                        <button type="submit" className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/50 text-sky-300 border border-sky-500/40">Go</button>
                                    </form>
                                </div>
                            )}
                        </div>

                        {memTab === 'ram' && (
                            <div className="overflow-x-auto">
                                <div className="min-w-[520px] font-mono text-[11px] space-y-1">
                                    <div className="grid grid-cols-[56px_repeat(16,minmax(0,1fr))] gap-1 text-center text-[10px] text-slate-500 pb-0.5">
                                        <span className="text-left">ADDR</span>
                                        {Array.from({ length: 16 }, (_, c) => (
                                            <span key={c}>+{c.toString(16).toUpperCase()}</span>
                                        ))}
                                    </div>
                                    {Array.from({ length: 8 }, (_, row) => {
                                        const rowAddr = (memBase + row * 16) & 0xffff;
                                        return (
                                            <div key={row} className="grid grid-cols-[56px_repeat(16,minmax(0,1fr))] gap-1 items-center">
                                                <span className="text-slate-400 font-semibold">{hex4(rowAddr)}H</span>
                                                {Array.from({ length: 16 }, (_, col) => {
                                                    const addr = (rowAddr + col) & 0xffff;
                                                    const val = cpu.memory[addr];
                                                    const isPC = addr === cpu.PC;
                                                    const isHL = addr === hlAddr;
                                                    const isSP = addr === cpu.SP;
                                                    const isChanged = cpu.lastChangedMem.includes(addr);
                                                    const isEditing = editingAddr === addr;

                                                    if (isEditing) {
                                                        return (
                                                            <input
                                                                key={col}
                                                                autoFocus
                                                                maxLength={2}
                                                                value={editingVal}
                                                                onChange={e => setEditingVal(e.target.value.toUpperCase())}
                                                                onBlur={() => commitMemoryEdit(addr)}
                                                                onKeyDown={e => {
                                                                    if (e.key === 'Enter') commitMemoryEdit(addr);
                                                                    else if (e.key === 'Escape') setEditingAddr(null);
                                                                }}
                                                                className="w-full text-center py-0.5 rounded bg-slate-950 border border-sky-400 text-emerald-300 outline-none"
                                                            />
                                                        );
                                                    }

                                                    return (
                                                        <button
                                                            key={col}
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingAddr(addr);
                                                                setEditingVal(hex2(val));
                                                            }}
                                                            title={`[${hex4(addr)}H] = ${hex2(val)}H (${val}) — click to edit`}
                                                            className={`text-center py-0.5 rounded border transition cursor-pointer ${
                                                                isChanged
                                                                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-bold'
                                                                    : isPC
                                                                        ? 'bg-sky-500/25 border-sky-400 text-sky-200 font-bold'
                                                                        : isHL
                                                                            ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                                                                            : isSP
                                                                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                                                                : val !== 0
                                                                                    ? 'bg-slate-950 border-slate-700/80 text-slate-200 hover:border-sky-500'
                                                                                    : 'bg-slate-950/60 border-slate-800/70 text-slate-600 hover:border-sky-500'
                                                            }`}
                                                        >
                                                            {hex2(val)}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {memTab === 'rom' && (
                            <div className="max-h-60 overflow-y-auto font-mono text-xs select-text">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                                            <th className="py-1 px-2">Addr</th>
                                            <th className="py-1 px-2">Bytes</th>
                                            <th className="py-1 px-2">Line</th>
                                            <th className="py-1 px-2">Source</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60">
                                        {assembled.listing.map((row, i) => (
                                            <tr key={i} className={row.address === cpu.PC ? 'bg-emerald-500/15 text-emerald-200' : 'text-slate-300'}>
                                                <td className="py-1 px-2 text-sky-400">{hex4(row.address)}H</td>
                                                <td className="py-1 px-2 text-amber-300">{row.bytes.map(hex2).join(' ')}</td>
                                                <td className="py-1 px-2 text-slate-500">{row.line}</td>
                                                <td className="py-1 px-2">{row.source}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {memTab === 'stack' && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                                {Array.from({ length: 8 }, (_, idx) => {
                                    const addr = (cpu.SP + idx * 2) & 0xffff;
                                    const lo = cpu.memory[addr];
                                    const hi = cpu.memory[(addr + 1) & 0xffff];
                                    const word = (hi << 8) | lo;
                                    return (
                                        <div key={idx} className={`p-2 rounded-lg border ${idx === 0 ? 'bg-amber-500/15 border-amber-500/50' : 'bg-slate-950/90 border-slate-800'}`}>
                                            <div className="text-[10px] text-slate-400 flex justify-between">
                                                <span>{hex4(addr)}H</span>
                                                {idx === 0 && <span className="text-amber-300 font-bold">← SP</span>}
                                            </div>
                                            <div className="text-sm font-bold text-slate-100 mt-0.5">{hex4(word)}H</div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="8085 ISA Reference"
                subtitle="Intel 8085 Instructions, Flags & T-States"
                items={ISA_8085}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
