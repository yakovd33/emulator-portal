'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FolderOpen, Gauge, GitBranch, Pause, Play,
    RotateCcw, Save, StepBack, StepForward, Terminal
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer from './IsaDrawer';
import {
    ABI_NAMES_RV32,
    assembleRV32,
    cloneStateRV32,
    createInitialStateRV32,
    ISA_RV32,
    PRESETS_RV32,
    stepRV32,
    type CpuStateRV32
} from '../../lib/emulators/riscv';

const REG_RE_RV32 = /^(?:x(?:[0-9]|[12][0-9]|3[01])|zero|ra|sp|gp|tp|fp|t[0-6]|s(?:[0-9]|1[01])|a[0-7])$/i;
const DIR_RE_RV32 = /^(?:\.text|\.data|\.word|\.half|\.byte|\.asciz|\.string|\.ascii|\.space|\.zero|\.equ|\.globl|\.global|\.align)$/i;
const OP_RE_RV32 = /^(?:add|sub|sll|slt|sltu|xor|srl|sra|or|and|addi|slti|sltiu|xori|ori|andi|slli|srli|srai|mul|div|divu|rem|remu|lui|auipc|lb|lh|lw|lbu|lhu|sb|sh|sw|beq|bne|blt|bge|bltu|bgeu|jal|jalr|ecall|ebreak|nop|li|la|mv|not|neg|seqz|snez|sltz|sgtz|beqz|bnez|blez|bgez|bltz|bgtz|bgt|ble|bgtu|bleu|j|jr|ret|call)$/i;

const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_RV32).map(([key, p]) => ({ key, label: p.label }));

export default function EmulatorRiscV() {
    const [selectedPreset, setSelectedPreset] = useState('hello_ecall');
    const [code, setCode] = useState(PRESETS_RV32.hello_ecall.code);
    const assembled = useMemo(() => assembleRV32(code), [code]);

    const [cpu, setCpu] = useState<CpuStateRV32>(() => createInitialStateRV32(assembleRV32(PRESETS_RV32.hello_ecall.code)));
    const [history, setHistory] = useState<CpuStateRV32[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [isaOpen, setIsaOpen] = useState(false);
    const [regFormat, setRegFormat] = useState<'hex' | 'dec'>('dec');
    const [memTab, setMemTab] = useState<'ram' | 'list'>('ram');
    const [ramBase, setRamBase] = useState(0x1000);
    const [ramBaseInput, setRamBaseInput] = useState('1000');
    const [toast, setToast] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const showToast = useCallback((msg: string) => setToast(msg), []);
    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    useEffect(() => {
        setRunning(false);
        setHistory([]);
        setCpu(createInitialStateRV32(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-499), cloneStateRV32(prev)]);
            return stepRV32(prev, assembled);
        });
    }, [assembled, showToast]);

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
        setCpu(createInitialStateRV32(assembled));
        showToast('RISC-V CPU, Pipeline & RAM reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialStateRV32(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast('Program exited (ECALL).');
            return;
        }
        const intervalMs = Math.max(10, Math.round(1000 / speedHz));
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-499), cloneStateRV32(prev)]);
                return stepRV32(prev, assembled);
            });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, assembled, showToast]);

    const handleSave = useCallback(() => {
        const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedPreset || 'program'}_rv32i.s`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Saved RISC-V assembly file.');
    }, [code, selectedPreset, showToast]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'F10') { e.preventDefault(); handleStep(); }
            else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); handleSave(); }
            else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); fileInputRef.current?.click(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [handleStep, handleSave]);

    function handleSelectPreset(key: string) {
        const preset = PRESETS_RV32[key];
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

    function jumpRam(addr: number) {
        const aligned = addr & 0xfffc;
        setRamBase(aligned);
        setRamBaseInput(hex4(aligned));
    }

    const activeLine = assembled.addrToLine[cpu.PC] ?? null;

    const readWord = (addr: number) => {
        const a = addr & 0xffff;
        return (
            cpu.memory[a] |
            (cpu.memory[(a + 1) & 0xffff] << 8) |
            (cpu.memory[(a + 2) & 0xffff] << 16) |
            (cpu.memory[(a + 3) & 0xffff] << 24)
        ) | 0;
    };

    return (
        <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-slate-950 text-slate-200 font-sans select-none">
            {/* Top Toolbar */}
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
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-md shadow-violet-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">RISC-V Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30 rounded">
                                    RV32I · 5-Stage
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                        {cpu.exitCode !== null ? `EXIT ${cpu.exitCode}` : 'HALTED'}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">32-Bit Open RISC Simulator, Pipeline &amp; ECALL Lab</p>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-slate-800 hidden md:block" />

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
                    <input ref={fileInputRef} type="file" accept=".s,.asm,.txt" onChange={handleOpenFile} className="hidden" />
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition">
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Open</span>
                    </button>
                    <button type="button" onClick={handleSave} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition">
                        <Save className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Save</span>
                    </button>
                    <div className="h-6 w-px bg-slate-800" />
                    <button type="button" onClick={() => setIsaOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 border border-indigo-500/40 transition">
                        <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                        <span>ISA Guide</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                <CodeEditor
                    code={code}
                    onChange={setCode}
                    activeLine={activeLine}
                    diagnostics={assembled.diagnostics}
                    langLabel="RISC-V RV32I"
                    cycles={cpu.cycles}
                    totalBytes={assembled.totalCodeBytes + assembled.totalDataBytes}
                    instCount={cpu.instructionsExecuted}
                    pcLabel="PC"
                    pcValue={`0x${hex4(cpu.PC)}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_RV32}
                    opcodePattern={OP_RE_RV32}
                    directivePattern={DIR_RE_RV32}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 flex flex-col min-h-0 overflow-y-auto p-3 gap-3 bg-slate-950/95">
                    {/* Row 1: 5-Stage Pipeline & Hazard Forwarding Visualizer */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-1.5">
                                <GitBranch className="w-3.5 h-3.5 text-violet-400" />
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">5-Stage Pipeline &amp; Hazard Forwarding</h2>
                            </div>
                            <div className="flex items-center gap-2 font-mono text-[10px]">
                                <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                    Forwards: <strong>{cpu.forwards}</strong>
                                </span>
                                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    Stalls: <strong>{cpu.stalls}</strong>
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5 font-mono">
                            {cpu.pipeline.map((slot, idx) => {
                                const stageColors = [
                                    'text-sky-400 border-sky-500/40',
                                    'text-indigo-400 border-indigo-500/40',
                                    'text-violet-400 border-violet-500/40',
                                    'text-amber-400 border-amber-500/40',
                                    'text-emerald-400 border-emerald-500/40'
                                ];
                                return (
                                    <div
                                        key={slot.stage}
                                        className={`rounded-lg p-2 bg-slate-950/90 border ${slot.source ? stageColors[idx] : 'border-slate-800'}`}
                                    >
                                        <div className="flex items-center justify-between text-[10px] font-bold">
                                            <span className={slot.source ? stageColors[idx].split(' ')[0] : 'text-slate-500'}>{slot.stage}</span>
                                            {slot.pc !== null && <span className="text-slate-500">0x{hex4(slot.pc)}</span>}
                                        </div>
                                        <div className="text-[11px] text-slate-200 truncate mt-1" title={slot.source ?? 'bubble'}>
                                            {slot.source ? slot.source.replace(/#.*$/, '').trim() : '—'}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {cpu.activeHazards.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                                {cpu.activeHazards.map((h, i) => (
                                    <span
                                        key={i}
                                        className={`px-2 py-0.5 rounded-lg border ${
                                            h.type === 'Load-Use Stall'
                                                ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                                : 'bg-sky-500/15 border-sky-500/40 text-sky-200'
                                        }`}
                                    >
                                        <strong>{h.type}:</strong> {h.detail}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Row 2: ECALL Console */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-1.5">
                                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">ECALL Console Output</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCpu(prev => ({ ...cloneStateRV32(prev), consoleOutput: '' }))}
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                            >
                                Clear
                            </button>
                        </div>
                        <pre className="min-h-[52px] max-h-24 overflow-auto rounded-lg bg-[#060a14] border border-slate-800 p-2 font-mono text-xs text-emerald-300 whitespace-pre-wrap select-text">
                            {cpu.consoleOutput || 'Run program to view ECALL console output (a7=1 int, 4 str, 11 char, 34 hex)...'}
                        </pre>
                    </div>

                    {/* Row 3: x0-x31 ABI Register File */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Registers (x0–x31 / ABI Aliases)</h2>
                            <div className="flex items-center gap-1 font-mono text-[10px]">
                                <button
                                    type="button"
                                    onClick={() => setRegFormat('dec')}
                                    className={`px-2 py-0.5 rounded ${regFormat === 'dec' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'}`}
                                >
                                    Signed Dec
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRegFormat('hex')}
                                    className={`px-2 py-0.5 rounded ${regFormat === 'hex' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'}`}
                                >
                                    32-Bit Hex
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[11px]">
                            {ABI_NAMES_RV32.map((abi, idx) => {
                                const val = cpu.regs[idx];
                                const changed = cpu.lastChangedRegs.includes(idx);
                                return (
                                    <div
                                        key={abi}
                                        className={`px-2 py-1 rounded-lg border flex items-center justify-between gap-1 ${
                                            changed
                                                ? 'bg-violet-500/20 border-violet-400 text-violet-100'
                                                : val !== 0
                                                    ? 'bg-slate-950 border-slate-700 text-slate-200'
                                                    : 'bg-slate-950/60 border-slate-800/80 text-slate-500'
                                        }`}
                                    >
                                        <span className="truncate">
                                            <strong className="text-sky-400">{abi}</strong>
                                            <span className="text-[9px] text-slate-500 ml-1">x{idx}</span>
                                        </span>
                                        <span className="font-bold shrink-0">
                                            {regFormat === 'hex' ? `0x${hex8(val)}` : val}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Row 4: 32-Bit Hex / Signed RAM & Listing */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setMemTab('ram')}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${memTab === 'ram' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}
                                >
                                    32-Bit RAM Words
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMemTab('list')}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${memTab === 'list' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}
                                >
                                    Assembled Listing
                                </button>
                            </div>

                            {memTab === 'ram' && (
                                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                    <button type="button" onClick={() => jumpRam(0x1000)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300">.data (0x1000)</button>
                                    <button type="button" onClick={() => jumpRam(cpu.regs[2])} className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/70 text-amber-300 border border-amber-700/50">sp</button>
                                    <form
                                        onSubmit={e => {
                                            e.preventDefault();
                                            const v = parseInt(ramBaseInput, 16);
                                            if (!Number.isNaN(v)) jumpRam(v);
                                        }}
                                        className="flex items-center gap-1"
                                    >
                                        <input
                                            type="text"
                                            value={ramBaseInput}
                                            onChange={e => setRamBaseInput(e.target.value.toUpperCase())}
                                            maxLength={4}
                                            aria-label="RAM hex base"
                                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-center text-sky-300 outline-none focus:border-sky-500"
                                        />
                                        <button type="submit" className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/50 text-sky-300 border border-sky-500/40">Go</button>
                                    </form>
                                </div>
                            )}
                        </div>

                        {memTab === 'ram' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 font-mono text-xs">
                                {Array.from({ length: 16 }, (_, idx) => {
                                    const addr = (ramBase + idx * 4) & 0xffff;
                                    const word = readWord(addr);
                                    const changed = cpu.lastChangedMem.some(m => m >= addr && m < addr + 4);
                                    const isSP = addr === (cpu.regs[2] & 0xffff);
                                    return (
                                        <div
                                            key={idx}
                                            className={`p-2 rounded-lg border ${
                                                changed
                                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                                                    : isSP
                                                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                                                        : 'bg-slate-950/90 border-slate-800 text-slate-200'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                                                <span>0x{hex4(addr)}</span>
                                                <span className="text-slate-500">{isSP ? '← sp' : `${word}`}</span>
                                            </div>
                                            <div className="text-xs font-bold mt-0.5">0x{hex8(word)}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {memTab === 'list' && (
                            <div className="max-h-56 overflow-y-auto font-mono text-xs select-text">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                                            <th className="py-1 px-2">Addr</th>
                                            <th className="py-1 px-2">Kind</th>
                                            <th className="py-1 px-2">Line</th>
                                            <th className="py-1 px-2">Source</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60">
                                        {assembled.listing.map((row, i) => (
                                            <tr key={i} className={row.kind === 'code' && row.address === cpu.PC ? 'bg-emerald-500/15 text-emerald-200' : 'text-slate-300'}>
                                                <td className="py-1 px-2 text-sky-400">0x{hex4(row.address)}</td>
                                                <td className="py-1 px-2 text-slate-400 uppercase text-[10px]">{row.kind}</td>
                                                <td className="py-1 px-2 text-slate-500">{row.line}</td>
                                                <td className="py-1 px-2">{row.source}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="RISC-V RV32I Reference"
                subtitle="32-Bit RISC Instructions, Pseudo-Ops & ECALLs"
                items={ISA_RV32}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
