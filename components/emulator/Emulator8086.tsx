'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FolderOpen, Gauge, Pause, Play,
    RotateCcw, Save, StepBack, StepForward, Terminal
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer from './IsaDrawer';
import {
    assemble8086,
    cloneState8086,
    createInitialState8086,
    ISA_8086,
    packFlags8086,
    physicalAddress8086,
    PRESETS_8086,
    step8086,
    type CpuState8086,
    type Flags8086
} from '../../lib/emulators/8086';

const REG_RE_8086 = /^(?:AX|BX|CX|DX|AH|AL|BH|BL|CH|CL|DH|DL|SP|BP|SI|DI|IP|CS|DS|ES|SS)$/i;
const DIR_RE_8086 = /^(?:ORG|DB|DW|EQU|END|OFFSET|BYTE|WORD|PTR|DUP|\.MODEL|\.DATA|\.CODE|\.STACK|PROC|ENDP)$/i;
const OP_RE_8086 = /^(?:MOV|XCHG|LEA|PUSH|POP|PUSHF|POPF|LAHF|SAHF|CBW|CWD|XLAT|ADD|ADC|SUB|SBB|INC|DEC|NEG|CMP|MUL|IMUL|DIV|IDIV|DAA|DAS|AAA|AAS|AND|OR|XOR|NOT|TEST|SHL|SAL|SHR|SAR|ROL|ROR|RCL|RCR|JMP|JE|JZ|JNE|JNZ|JC|JB|JNAE|JNC|JAE|JNB|JA|JNBE|JBE|JNA|JG|JNLE|JGE|JNL|JL|JNGE|JLE|JNG|JS|JNS|JO|JNO|JP|JPE|JNP|JPO|JCXZ|LOOP|LOOPE|LOOPZ|LOOPNE|LOOPNZ|CALL|RET|RETN|INT|IRET|REP|REPE|REPZ|REPNE|REPNZ|MOVSB|MOVSW|STOSB|STOSW|LODSB|LODSW|CMPSB|SCASB|CLC|STC|CMC|CLD|STD|CLI|STI|NOP|HLT)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const hex5 = (n: number) => (n & 0xfffff).toString(16).toUpperCase().padStart(5, '0');

const PRESET_LIST = Object.entries(PRESETS_8086).map(([key, p]) => ({ key, label: p.label }));

export default function Emulator8086() {
    const [selectedPreset, setSelectedPreset] = useState('hello_dos');
    const [code, setCode] = useState(PRESETS_8086.hello_dos.code);
    const assembled = useMemo(() => assemble8086(code), [code]);

    const [cpu, setCpu] = useState<CpuState8086>(() => createInitialState8086(assemble8086(PRESETS_8086.hello_dos.code)));
    const [history, setHistory] = useState<CpuState8086[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(15);
    const [isaOpen, setIsaOpen] = useState(false);
    const [memTab, setMemTab] = useState<'mem' | 'stack' | 'list'>('mem');
    const [viewSeg, setViewSeg] = useState(0x0700);
    const [viewOff, setViewOff] = useState(0x0100);
    const [segInput, setSegInput] = useState('0700');
    const [offInput, setOffInput] = useState('0100');
    const [editingPhys, setEditingPhys] = useState<number | null>(null);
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

    // Reset CPU when assembled code changes
    useEffect(() => {
        setRunning(false);
        setHistory([]);
        setCpu(createInitialState8086(assembled));
        setViewSeg(assembled.dataSeg);
        setViewOff(assembled.startIP & 0xfff0);
        setSegInput(hex4(assembled.dataSeg));
        setOffInput(hex4(assembled.startIP & 0xfff0));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-499), cloneState8086(prev)]);
            return step8086(prev, assembled);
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
        setCpu(createInitialState8086(assembled));
        showToast('8086 CPU, Segments & Console reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialState8086(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast(cpu.runtimeError ? cpu.runtimeError : 'Program terminated.');
            return;
        }
        const intervalMs = Math.max(10, Math.round(1000 / speedHz));
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-499), cloneState8086(prev)]);
                return step8086(prev, assembled);
            });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, cpu.runtimeError, assembled, showToast]);

    const handleSave = useCallback(() => {
        const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedPreset || 'program'}_8086.asm`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Saved 8086 assembly file.');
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
        const preset = PRESETS_8086[key];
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

    function toggleFlag(flag: keyof Flags8086) {
        setCpu(prev => {
            const next = cloneState8086(prev);
            next.flags[flag] = !next.flags[flag];
            return next;
        });
    }

    function jumpSegOff(seg: number, off: number) {
        const s = seg & 0xffff;
        const o = off & 0xfff0;
        setViewSeg(s);
        setViewOff(o);
        setSegInput(hex4(s));
        setOffInput(hex4(o));
    }

    function commitMemoryEdit(phys: number) {
        const parsed = parseInt(editingVal.trim(), 16);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0xff) {
            setCpu(prev => {
                const next = cloneState8086(prev);
                next.memory[phys & 0xfffff] = parsed;
                next.lastChangedMem = [phys & 0xfffff];
                return next;
            });
        }
        setEditingPhys(null);
    }

    const activeLine = assembled.addrToLine[cpu.IP] ?? null;
    const flagsWord = packFlags8086(cpu.flags);
    const physCSIP = physicalAddress8086(cpu.CS, cpu.IP);
    const physSSSP = physicalAddress8086(cpu.SS, cpu.SP);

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
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-sky-600 flex items-center justify-center shadow-md shadow-indigo-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">8086 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 rounded">
                                    x86-16
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                        {cpu.exitCode !== null ? `EXIT ${cpu.exitCode}` : 'HALTED'}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">16-Bit Segmented x86 Simulator &amp; DOS Console</p>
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
                    langLabel="x86-16 ASM"
                    cycles={cpu.cycles}
                    totalBytes={assembled.totalBytes}
                    instCount={cpu.instructionsExecuted}
                    pcLabel="CS:IP"
                    pcValue={`${hex4(cpu.CS)}:${hex4(cpu.IP)}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_8086}
                    opcodePattern={OP_RE_8086}
                    directivePattern={DIR_RE_8086}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 flex flex-col min-h-0 overflow-y-auto p-3 gap-3 bg-slate-950/95">
                    {/* Row 1: General Purpose Registers (Split H/L) & Segments/Pointers */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* AX / BX / CX / DX Split View */}
                        <div className="xl:col-span-6 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">General Purpose (H / L Split)</h2>
                                <span className="text-[10px] font-mono text-slate-500">16-BIT / 8-BIT</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 font-mono">
                                {(
                                    [
                                        { name: 'AX', hi: 'AH', lo: 'AL', val: cpu.AX, color: 'text-sky-400' },
                                        { name: 'BX', hi: 'BH', lo: 'BL', val: cpu.BX, color: 'text-indigo-400' },
                                        { name: 'CX', hi: 'CH', lo: 'CL', val: cpu.CX, color: 'text-cyan-400' },
                                        { name: 'DX', hi: 'DH', lo: 'DL', val: cpu.DX, color: 'text-purple-400' }
                                    ] as const
                                ).map(r => (
                                    <div key={r.name} className={regCardCls(r.name)}>
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className={`font-bold ${r.color}`}>{r.name}</span>
                                            <span className="text-[10px] text-slate-400">{r.val}</span>
                                        </div>
                                        <div className="text-base font-bold text-slate-100 mt-0.5">{hex4(r.val)}H</div>
                                        <div className="mt-1 pt-1 border-t border-slate-800/80 grid grid-cols-2 gap-1 text-[10px]">
                                            <span className="text-slate-400">{r.hi}: <strong className="text-slate-200">{hex2(r.val >> 8)}</strong></span>
                                            <span className="text-slate-400">{r.lo}: <strong className="text-slate-200">{hex2(r.val & 0xff)}</strong></span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Segments & Index / Pointer Registers */}
                        <div className="xl:col-span-6 bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Segments &amp; Pointers</h2>
                                <span className="text-[10px] font-mono text-emerald-400">
                                    Phys CS:IP = {hex5(physCSIP)}H
                                </span>
                            </div>

                            <div className="grid grid-cols-4 gap-1.5 font-mono mb-2">
                                {(
                                    [
                                        { name: 'CS', val: cpu.CS },
                                        { name: 'DS', val: cpu.DS },
                                        { name: 'ES', val: cpu.ES },
                                        { name: 'SS', val: cpu.SS }
                                    ] as const
                                ).map(seg => (
                                    <div key={seg.name} className={regCardCls(seg.name)}>
                                        <div className="text-[10px] text-amber-400 font-semibold">{seg.name}</div>
                                        <div className="text-xs font-bold text-slate-100 mt-0.5">{hex4(seg.val)}H</div>
                                    </div>
                                ))}
                            </div>

                            <div className="grid grid-cols-5 gap-1.5 font-mono">
                                {(
                                    [
                                        { name: 'IP', val: cpu.IP, color: 'text-emerald-400' },
                                        { name: 'SP', val: cpu.SP, color: 'text-amber-300' },
                                        { name: 'BP', val: cpu.BP, color: 'text-sky-300' },
                                        { name: 'SI', val: cpu.SI, color: 'text-indigo-300' },
                                        { name: 'DI', val: cpu.DI, color: 'text-purple-300' }
                                    ] as const
                                ).map(ptr => (
                                    <div key={ptr.name} className={regCardCls(ptr.name)}>
                                        <div className={`text-[10px] font-semibold ${ptr.color}`}>{ptr.name}</div>
                                        <div className="text-xs font-bold text-slate-100 mt-0.5">{hex4(ptr.val)}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Row 2: 16-Bit FLAGS & INT 21H Console */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* FLAGS */}
                        <div className="xl:col-span-7 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">FLAGS Register (16-Bit)</h2>
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-slate-400">Click to toggle</span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-xs font-bold text-sky-400">
                                        {hex4(flagsWord)}H
                                    </span>
                                </div>
                            </div>
                            <div className="grid grid-cols-9 gap-1 font-mono text-center">
                                {(
                                    [
                                        { key: 'OF', name: 'Overflow' },
                                        { key: 'DF', name: 'Direction' },
                                        { key: 'IF', name: 'Interrupt' },
                                        { key: 'TF', name: 'Trap' },
                                        { key: 'SF', name: 'Sign' },
                                        { key: 'ZF', name: 'Zero' },
                                        { key: 'AF', name: 'Aux Carry' },
                                        { key: 'PF', name: 'Parity' },
                                        { key: 'CF', name: 'Carry' }
                                    ] as const
                                ).map(f => {
                                    const active = cpu.flags[f.key];
                                    return (
                                        <button
                                            key={f.key}
                                            type="button"
                                            onClick={() => toggleFlag(f.key)}
                                            title={`Toggle ${f.name} Flag`}
                                            className={`rounded-lg py-1.5 px-1 border transition cursor-pointer ${
                                                active
                                                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                                    : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:border-slate-600'
                                            }`}
                                        >
                                            <div className="text-[10px] font-bold">{f.key}</div>
                                            <div className={`text-xs font-extrabold mt-0.5 ${active ? 'text-sky-300' : 'text-slate-600'}`}>
                                                {active ? '1' : '0'}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* INT 21H Console Output */}
                        <div className="xl:col-span-5 bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col">
                            <div className="flex items-center justify-between mb-1.5">
                                <div className="flex items-center gap-1.5">
                                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">INT 21H Console</h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setCpu(prev => ({ ...cloneState8086(prev), consoleOutput: '' }))}
                                    className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                                >
                                    Clear
                                </button>
                            </div>
                            <pre className="flex-1 min-h-[68px] max-h-28 overflow-auto rounded-lg bg-[#060a14] border border-slate-800 p-2 font-mono text-xs text-emerald-300 whitespace-pre-wrap select-text">
                                {cpu.runtimeError
                                    ? `RUNTIME ERROR: ${cpu.runtimeError}`
                                    : cpu.consoleOutput || 'Run program to view INT 21H / INT 10H output...'}
                            </pre>
                        </div>
                    </div>

                    {/* Row 3: 1MB Segmented Memory / Stack / Listing */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                                {(['mem', 'stack', 'list'] as const).map(tab => (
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
                                        {tab === 'mem' ? '1MB Memory Dump' : tab === 'stack' ? 'Stack Frames (SS:SP)' : 'Assembled Listing'}
                                    </button>
                                ))}
                            </div>

                            {memTab === 'mem' && (
                                <div className="flex items-center gap-1.5 flex-wrap font-mono text-[11px]">
                                    <button type="button" onClick={() => jumpSegOff(cpu.CS, cpu.IP)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300">CS:IP</button>
                                    <button type="button" onClick={() => jumpSegOff(cpu.DS, 0x0100)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300">DS:0100</button>
                                    <button type="button" onClick={() => jumpSegOff(cpu.SS, cpu.SP)} className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/70 text-amber-300 border border-amber-700/50">SS:SP</button>
                                    <form
                                        onSubmit={e => {
                                            e.preventDefault();
                                            const s = parseInt(segInput, 16);
                                            const o = parseInt(offInput, 16);
                                            if (!Number.isNaN(s) && !Number.isNaN(o)) jumpSegOff(s, o);
                                        }}
                                        className="flex items-center gap-1"
                                    >
                                        <input
                                            type="text"
                                            value={segInput}
                                            onChange={e => setSegInput(e.target.value.toUpperCase())}
                                            maxLength={4}
                                            aria-label="Segment hex"
                                            className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-center text-amber-300 outline-none focus:border-sky-500"
                                        />
                                        <span className="text-slate-500">:</span>
                                        <input
                                            type="text"
                                            value={offInput}
                                            onChange={e => setOffInput(e.target.value.toUpperCase())}
                                            maxLength={4}
                                            aria-label="Offset hex"
                                            className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-center text-sky-300 outline-none focus:border-sky-500"
                                        />
                                        <button type="submit" className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/50 text-sky-300 border border-sky-500/40">Go</button>
                                    </form>
                                </div>
                            )}
                        </div>

                        {memTab === 'mem' && (
                            <div className="overflow-x-auto">
                                <div className="min-w-[540px] font-mono text-[11px] space-y-1">
                                    <div className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1 text-center text-[10px] text-slate-500 pb-0.5">
                                        <span className="text-left">SEG:OFF</span>
                                        {Array.from({ length: 16 }, (_, c) => (
                                            <span key={c}>+{c.toString(16).toUpperCase()}</span>
                                        ))}
                                    </div>
                                    {Array.from({ length: 8 }, (_, row) => {
                                        const rowOff = (viewOff + row * 16) & 0xffff;
                                        return (
                                            <div key={row} className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1 items-center">
                                                <span className="text-slate-400 font-semibold">{hex4(viewSeg)}:{hex4(rowOff)}</span>
                                                {Array.from({ length: 16 }, (_, col) => {
                                                    const off = (rowOff + col) & 0xffff;
                                                    const phys = physicalAddress8086(viewSeg, off);
                                                    const val = cpu.memory[phys];
                                                    const isIP = phys === physCSIP;
                                                    const isSP = phys === physSSSP;
                                                    const isChanged = cpu.lastChangedMem.includes(phys);
                                                    const isEditing = editingPhys === phys;

                                                    if (isEditing) {
                                                        return (
                                                            <input
                                                                key={col}
                                                                autoFocus
                                                                maxLength={2}
                                                                value={editingVal}
                                                                onChange={e => setEditingVal(e.target.value.toUpperCase())}
                                                                onBlur={() => commitMemoryEdit(phys)}
                                                                onKeyDown={e => {
                                                                    if (e.key === 'Enter') commitMemoryEdit(phys);
                                                                    else if (e.key === 'Escape') setEditingPhys(null);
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
                                                                setEditingPhys(phys);
                                                                setEditingVal(hex2(val));
                                                            }}
                                                            title={`${hex4(viewSeg)}:${hex4(off)} (Phys ${hex5(phys)}H) = ${hex2(val)}H ('${val >= 32 && val <= 126 ? String.fromCharCode(val) : '.'}')`}
                                                            className={`text-center py-0.5 rounded border transition cursor-pointer ${
                                                                isChanged
                                                                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-bold'
                                                                    : isIP
                                                                        ? 'bg-sky-500/25 border-sky-400 text-sky-200 font-bold'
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

                        {memTab === 'stack' && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                                {Array.from({ length: 8 }, (_, idx) => {
                                    const off = (cpu.SP + idx * 2) & 0xffff;
                                    const lo = cpu.memory[physicalAddress8086(cpu.SS, off)];
                                    const hi = cpu.memory[physicalAddress8086(cpu.SS, (off + 1) & 0xffff)];
                                    const word = (hi << 8) | lo;
                                    const isBP = off === cpu.BP;
                                    return (
                                        <div
                                            key={idx}
                                            className={`p-2 rounded-lg border ${
                                                idx === 0
                                                    ? 'bg-amber-500/15 border-amber-500/50'
                                                    : isBP
                                                        ? 'bg-sky-500/15 border-sky-500/50'
                                                        : 'bg-slate-950/90 border-slate-800'
                                            }`}
                                        >
                                            <div className="text-[10px] text-slate-400 flex justify-between">
                                                <span>{hex4(cpu.SS)}:{hex4(off)}</span>
                                                <span>
                                                    {idx === 0 ? <strong className="text-amber-300">SP</strong> : null}
                                                    {isBP ? <strong className="text-sky-300 ml-1">BP</strong> : null}
                                                </span>
                                            </div>
                                            <div className="text-sm font-bold text-slate-100 mt-0.5">{hex4(word)}H</div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {memTab === 'list' && (
                            <div className="max-h-60 overflow-y-auto font-mono text-xs select-text">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                                            <th className="py-1 px-2">Seg:Off</th>
                                            <th className="py-1 px-2">Size</th>
                                            <th className="py-1 px-2">Kind</th>
                                            <th className="py-1 px-2">Line</th>
                                            <th className="py-1 px-2">Source</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60">
                                        {assembled.listing.map((row, i) => (
                                            <tr key={i} className={row.kind === 'code' && row.address === cpu.IP ? 'bg-emerald-500/15 text-emerald-200' : 'text-slate-300'}>
                                                <td className="py-1 px-2 text-sky-400">{hex4(cpu.CS)}:{hex4(row.address)}</td>
                                                <td className="py-1 px-2 text-amber-300">{row.size} B</td>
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
                title="8086 / x86-16 ISA Reference"
                subtitle="Intel 8086 Instructions, Flags & DOS Interrupts"
                items={ISA_8086}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
