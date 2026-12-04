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
    assembleAVR,
    cloneStateAVR,
    createInitialStateAVR,
    ISA_AVR,
    packSregAVR,
    PRESETS_AVR,
    stepAVR,
    type CpuStateAVR,
    type SregAVR
} from '../../lib/emulators/avr';

const REG_RE_AVR = /^(?:R(?:[0-9]|[12][0-9]|3[01])|X|Y|Z|XL|XH|YL|YH|ZL|ZH|PORTB|PORTC|PORTD|DDRB|DDRC|DDRD|PINB|PINC|PIND|TCCR0A|TCCR0B|TCNT0|OCR0A|OCR0B|TIFR0|SPL|SPH|SREG)$/i;
const DIR_RE_AVR = /^(?:\.ORG|ORG|\.EQU|EQU|\.DEF|\.DB|DB|\.DW|DW|\.CSEG|\.DSEG|LOW|HIGH)$/i;
const OP_RE_AVR = /^(?:LDI|MOV|MOVW|LD|LDD|ST|STD|LDS|STS|LPM|IN|OUT|PUSH|POP|SWAP|ADD|ADC|ADIW|SUB|SUBI|SBC|SBCI|SBIW|INC|DEC|NEG|MUL|MULS|CP|CPC|CPI|TST|CLR|SER|AND|ANDI|OR|ORI|EOR|COM|LSL|LSR|ROL|ROR|ASR|SBI|CBI|SBR|CBR|BST|BLD|SEC|CLC|SEN|CLN|SEZ|CLZ|SEI|CLI|SES|CLS|SEV|CLV|SET|CLT|SEH|CLH|RJMP|JMP|IJMP|RCALL|CALL|RET|RETI|BREQ|BRNE|BRCS|BRLO|BRCC|BRSH|BRMI|BRPL|BRGE|BRLT|BRVS|BRVC|BRHS|BRHC|BRTS|BRTC|BRIE|BRID|CPSE|SBRC|SBRS|SBIC|SBIS|NOP|BREAK|SLEEP|WDR)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_AVR).map(([key, p]) => ({ key, label: p.label }));

export default function EmulatorAVR() {
    const [selectedPreset, setSelectedPreset] = useState('arduino_blink');
    const [code, setCode] = useState(PRESETS_AVR.arduino_blink.code);
    const assembled = useMemo(() => assembleAVR(code), [code]);

    const [cpu, setCpu] = useState<CpuStateAVR>(() => createInitialStateAVR(assembleAVR(PRESETS_AVR.arduino_blink.code)));
    const [history, setHistory] = useState<CpuStateAVR[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [isaOpen, setIsaOpen] = useState(false);
    const [memTab, setMemTab] = useState<'sram' | 'list'>('sram');
    const [sramBase, setSramBase] = useState(0x0100);
    const [editingAddr, setEditingAddr] = useState<number | null>(null);
    const [editingVal, setEditingVal] = useState('');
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
        setCpu(createInitialStateAVR(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-499), cloneStateAVR(prev)]);
            return stepAVR(prev, assembled);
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
        setCpu(createInitialStateAVR(assembled));
        showToast('ATmega328P CPU, GPIO & SRAM reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialStateAVR(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast('AVR CPU Halted (BREAK).');
            return;
        }
        const intervalMs = Math.max(10, Math.round(1000 / speedHz));
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-499), cloneStateAVR(prev)]);
                return stepAVR(prev, assembled);
            });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, assembled, showToast]);

    const handleSave = useCallback(() => {
        const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedPreset || 'sketch'}_avr.asm`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Saved AVR assembly file.');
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
        const preset = PRESETS_AVR[key];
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

    function toggleSreg(flag: keyof SregAVR) {
        setCpu(prev => {
            const next = cloneStateAVR(prev);
            next.sreg[flag] = !next.sreg[flag];
            return next;
        });
    }

    function togglePin(portIo: number, pinIo: number, bit: number) {
        setCpu(prev => {
            const next = cloneStateAVR(prev);
            next.io[portIo] ^= 1 << bit;
            next.io[pinIo] ^= 1 << bit;
            next.lastChangedIo = [portIo];
            return next;
        });
    }

    function commitSramEdit(addr: number) {
        const parsed = parseInt(editingVal.trim(), 16);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0xff && addr >= 0x0100 && addr < 0x0900) {
            setCpu(prev => {
                const next = cloneStateAVR(prev);
                next.sram[addr - 0x0100] = parsed;
                next.lastChangedSram = [addr - 0x0100];
                return next;
            });
        }
        setEditingAddr(null);
    }

    const activeLine = assembled.addrToLine[cpu.PC] ?? null;
    const xPtr = (cpu.regs[27] << 8) | cpu.regs[26];
    const yPtr = (cpu.regs[29] << 8) | cpu.regs[28];
    const zPtr = (cpu.regs[31] << 8) | cpu.regs[30];
    const sregByte = packSregAVR(cpu.sreg);

    const ddrB = cpu.io[0x04]; const portB = cpu.io[0x05];
    const ddrC = cpu.io[0x07]; const portC = cpu.io[0x08];
    const ddrD = cpu.io[0x0a]; const portD = cpu.io[0x0b];
    const tcnt0 = cpu.io[0x26];
    const tccr0b = cpu.io[0x25];

    const jumpSram = (addr: number) => {
        const clamped = Math.max(0x0100, Math.min(0x0880, addr & 0xfff0));
        setSramBase(clamped);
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
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-md shadow-teal-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">AVR Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30 rounded">
                                    ATmega328P · Uno
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                        HALTED
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">Arduino Uno 8-Bit RISC Simulator &amp; GPIO Lab</p>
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
                    <input ref={fileInputRef} type="file" accept=".asm,.s,.txt" onChange={handleOpenFile} className="hidden" />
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
                    langLabel="AVR ASM"
                    cycles={cpu.cycles}
                    totalBytes={assembled.totalWords * 2}
                    instCount={cpu.instructionsExecuted}
                    pcLabel="PC"
                    pcValue={`0x${hex4(cpu.PC)}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_AVR}
                    opcodePattern={OP_RE_AVR}
                    directivePattern={DIR_RE_AVR}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 flex flex-col min-h-0 overflow-y-auto p-3 gap-3 bg-slate-950/95">
                    {/* Row 1: Pointers/Core & SREG */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        <div className="xl:col-span-6 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Pointers, SP &amp; Timer0</h2>
                                <span className="text-[10px] font-mono text-slate-500">16-BIT / PERIPHERAL</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 font-mono">
                                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-2">
                                    <div className="text-[10px] text-sky-400 font-semibold">X (R27:R26)</div>
                                    <div className="text-sm font-bold text-slate-100 mt-0.5">0x{hex4(xPtr)}</div>
                                </div>
                                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-2">
                                    <div className="text-[10px] text-indigo-400 font-semibold">Y (R29:R28)</div>
                                    <div className="text-sm font-bold text-slate-100 mt-0.5">0x{hex4(yPtr)}</div>
                                </div>
                                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-2">
                                    <div className="text-[10px] text-purple-400 font-semibold">Z (R31:R30)</div>
                                    <div className="text-sm font-bold text-slate-100 mt-0.5">0x{hex4(zPtr)}</div>
                                </div>
                                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-2">
                                    <div className="text-[10px] text-emerald-400 font-semibold">PC (Word)</div>
                                    <div className="text-sm font-bold text-emerald-300 mt-0.5">0x{hex4(cpu.PC)}</div>
                                </div>
                                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-2">
                                    <div className="text-[10px] text-amber-400 font-semibold">SP (RAMEND)</div>
                                    <div className="text-sm font-bold text-slate-100 mt-0.5">0x{hex4(cpu.SP)}</div>
                                </div>
                                <div className={`bg-slate-950/90 border rounded-lg p-2 ${cpu.lastChangedIo.includes(0x26) ? 'border-teal-400 bg-teal-500/15' : 'border-slate-800'}`}>
                                    <div className="flex justify-between text-[10px]">
                                        <span className="text-teal-400 font-semibold">TCNT0</span>
                                        <span className="text-slate-500">{(tccr0b & 7) ? 'ON' : 'OFF'}</span>
                                    </div>
                                    <div className="text-sm font-bold text-slate-100 mt-0.5">0x{hex2(tcnt0)}</div>
                                </div>
                            </div>
                        </div>

                        {/* SREG Flags */}
                        <div className="xl:col-span-6 bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">SREG Status Register</h2>
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-slate-400">Click bit to toggle</span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-xs font-bold text-teal-400">
                                        0x{hex2(sregByte)}
                                    </span>
                                </div>
                            </div>
                            <div className="grid grid-cols-8 gap-1 font-mono text-center my-auto">
                                {(['I', 'T', 'H', 'S', 'V', 'N', 'Z', 'C'] as const).map(flag => {
                                    const on = cpu.sreg[flag];
                                    return (
                                        <button
                                            key={flag}
                                            type="button"
                                            onClick={() => toggleSreg(flag)}
                                            className={`rounded-lg py-2 px-1 border transition cursor-pointer ${
                                                on
                                                    ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                                                    : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:border-slate-600'
                                            }`}
                                        >
                                            <div className="text-[11px] font-bold">{flag}</div>
                                            <div className={`text-sm font-extrabold mt-0.5 ${on ? 'text-teal-300' : 'text-slate-600'}`}>
                                                {on ? '1' : '0'}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex justify-between text-[10px] font-mono text-slate-400">
                                <span>Built-in D13 LED (PB5): <strong className={(portB & 0x20) ? 'text-amber-300' : 'text-slate-500'}>{(portB & 0x20) ? 'HIGH ●' : 'LOW ○'}</strong></span>
                                <span>TOV0: <strong className={(cpu.io[0x15] & 1) ? 'text-teal-300' : 'text-slate-500'}>{(cpu.io[0x15] & 1) ? '1' : '0'}</strong></span>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Arduino Uno Pinout LEDs (PORTB, PORTD, PORTC) */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Arduino Uno GPIO Pinout LEDs</h2>
                            <span className="text-[10px] text-slate-400">Click any pin to toggle state</span>
                        </div>
                        <div className="space-y-2 font-mono">
                            {[
                                { name: 'PORTB', portIo: 0x05, pinIo: 0x03, val: portB, ddr: ddrB, labels: ['D8', 'D9', 'D10', 'D11', 'D12', 'D13★', 'PB6', 'PB7'] },
                                { name: 'PORTD', portIo: 0x0b, pinIo: 0x09, val: portD, ddr: ddrD, labels: ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'] },
                                { name: 'PORTC', portIo: 0x08, pinIo: 0x06, val: portC, ddr: ddrC, labels: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'PC6', 'PC7'] }
                            ].map(p => (
                                <div key={p.name} className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-950/90 border border-slate-800">
                                    <div className="w-24">
                                        <div className="text-xs font-bold text-teal-300">{p.name}</div>
                                        <div className="text-[10px] text-slate-500">DDR:{hex2(p.ddr)}</div>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                            const high = ((p.val >> bit) & 1) === 1;
                                            const isOut = ((p.ddr >> bit) & 1) === 1;
                                            const isD13 = p.name === 'PORTB' && bit === 5;
                                            return (
                                                <button
                                                    key={bit}
                                                    type="button"
                                                    onClick={() => togglePin(p.portIo, p.pinIo, bit)}
                                                    title={`${p.name}.${bit} (${p.labels[bit]}) · ${isOut ? 'OUTPUT' : 'INPUT'}`}
                                                    className={`px-1.5 py-1 rounded-lg border text-[10px] font-bold flex flex-col items-center min-w-[36px] transition ${
                                                        high
                                                            ? isD13
                                                                ? 'bg-amber-400/25 border-amber-400 text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                                                                : 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                                                            : 'bg-slate-900 border-slate-700/80 text-slate-500 hover:border-slate-500'
                                                    }`}
                                                >
                                                    <span>{p.labels[bit]}</span>
                                                    <span className="text-[8px] opacity-75">{isOut ? 'OUT' : 'IN'}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <span className="text-xs font-bold text-slate-200 w-10 text-right">0x{hex2(p.val)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Row 3: 32 Working Registers (R0-R31) */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Working Registers (R0–R31)</h2>
                            <span className="text-[10px] font-mono text-slate-500">R16–R31 support LDI/CPI/SUBI</span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 font-mono text-[11px]">
                            {Array.from({ length: 32 }, (_, idx) => {
                                const val = cpu.regs[idx];
                                const changed = cpu.lastChangedRegs.includes(idx);
                                return (
                                    <div
                                        key={idx}
                                        className={`px-2 py-1 rounded-lg border flex items-center justify-between ${
                                            changed
                                                ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                                                : val !== 0
                                                    ? 'bg-slate-950 border-slate-700 text-slate-200'
                                                    : 'bg-slate-950/60 border-slate-800/80 text-slate-500'
                                        }`}
                                    >
                                        <span className="text-[10px] text-slate-400">R{idx}</span>
                                        <span className="font-bold">{hex2(val)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Row 4: 2KB SRAM Inspector & Listing */}
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setMemTab('sram')}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${memTab === 'sram' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}
                                >
                                    2KB SRAM (0x0100–0x08FF)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMemTab('list')}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${memTab === 'list' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}
                                >
                                    Flash Listing
                                </button>
                            </div>
                            {memTab === 'sram' && (
                                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                    <button type="button" onClick={() => jumpSram(0x0100)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300">0x0100</button>
                                    <button type="button" onClick={() => jumpSram(xPtr)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300">X</button>
                                    <button type="button" onClick={() => jumpSram(zPtr)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-purple-300">Z</button>
                                    <button type="button" onClick={() => jumpSram(cpu.SP)} className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/70 text-amber-300 border border-amber-700/50">SP</button>
                                </div>
                            )}
                        </div>

                        {memTab === 'sram' && (
                            <div className="overflow-x-auto">
                                <div className="min-w-[520px] font-mono text-[11px] space-y-1">
                                    <div className="grid grid-cols-[60px_repeat(16,minmax(0,1fr))] gap-1 text-center text-[10px] text-slate-500">
                                        <span className="text-left">ADDR</span>
                                        {Array.from({ length: 16 }, (_, c) => <span key={c}>+{c.toString(16).toUpperCase()}</span>)}
                                    </div>
                                    {Array.from({ length: 6 }, (_, row) => {
                                        const rowAddr = sramBase + row * 16;
                                        return (
                                            <div key={row} className="grid grid-cols-[60px_repeat(16,minmax(0,1fr))] gap-1 items-center">
                                                <span className="text-slate-400 font-semibold">0x{hex4(rowAddr)}</span>
                                                {Array.from({ length: 16 }, (_, col) => {
                                                    const addr = rowAddr + col;
                                                    const idx = addr - 0x0100;
                                                    const val = idx >= 0 && idx < 2048 ? cpu.sram[idx] : 0;
                                                    const changed = cpu.lastChangedSram.includes(idx);
                                                    const isSP = addr === cpu.SP;
                                                    if (editingAddr === addr) {
                                                        return (
                                                            <input
                                                                key={col}
                                                                autoFocus
                                                                maxLength={2}
                                                                value={editingVal}
                                                                onChange={e => setEditingVal(e.target.value.toUpperCase())}
                                                                onBlur={() => commitSramEdit(addr)}
                                                                onKeyDown={e => {
                                                                    if (e.key === 'Enter') commitSramEdit(addr);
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
                                                            onClick={() => { setEditingAddr(addr); setEditingVal(hex2(val)); }}
                                                            title={`SRAM[0x${hex4(addr)}] = 0x${hex2(val)} (${val})`}
                                                            className={`text-center py-0.5 rounded border transition cursor-pointer ${
                                                                changed
                                                                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-bold'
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

                        {memTab === 'list' && (
                            <div className="max-h-56 overflow-y-auto font-mono text-xs select-text">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                                            <th className="py-1 px-2">Word Addr</th>
                                            <th className="py-1 px-2">Line</th>
                                            <th className="py-1 px-2">Source</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60">
                                        {assembled.listing.map((row, i) => (
                                            <tr key={i} className={row.kind === 'code' && row.address === cpu.PC ? 'bg-emerald-500/15 text-emerald-200' : 'text-slate-300'}>
                                                <td className="py-1 px-2 text-sky-400">0x{hex4(row.address)}</td>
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
                title="AVR ATmega328P ISA Reference"
                subtitle="Arduino Uno 8-Bit RISC Instructions & SREG Flags"
                items={ISA_AVR}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
