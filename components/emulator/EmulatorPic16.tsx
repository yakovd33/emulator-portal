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
    assemblePic16,
    clonePic16State,
    createInitialPic16State,
    ISA_PIC16,
    PRESETS_PIC16,
    readPicFile,
    stepPic16,
    unpackPic16Status,
    type Pic16State
} from '../../lib/emulators/pic16';

const OP_RE_PIC = /^(?:MOVLW|MOVWF|MOVF|CLRF|CLRW|ADDLW|ADDWF|SUBLW|SUBWF|ANDLW|ANDWF|IORLW|IORWF|XORLW|XORWF|COMF|DECF|DECFSZ|INCF|INCFSZ|RLF|RRF|SWAPF|BCF|BSF|BTFSC|BTFSS|CALL|RETURN|RETLW|RETFIE|GOTO|NOP|SLEEP|CLRWDT)$/i;
const REG_RE_PIC = /^(?:INDF|TMR0|OPTION_REG|PCL|STATUS|FSR|PORTA|TRISA|PORTB|TRISB|EEDATA|EECON1|EEADR|EECON2|PCLATH|INTCON|W|F|RP0|RP1|IRP|Z|DC|C|TO|PD|RD|WR|WREN)$/i;
const DIR_RE_PIC = /^(?:ORG|EQU|END|LIST|PROCESSOR)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex3 = (n: number) => (n & 0x3ff).toString(16).toUpperCase().padStart(3, '0');
const bin8 = (n: number) => (n & 0xff).toString(2).padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_PIC16).map(([key, p]) => ({ key, label: p.label }));

const PIC_ISA_GUIDE: IsaGuideItem[] = ISA_PIC16.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.mnemonic.includes('LW') ? 'Literal' : item.mnemonic.startsWith('B') ? 'Bit Ops' : 'File / Control',
    flags: item.flags,
    cycles: '1–2',
    summary: item.desc,
    example: item.mnemonic
}));

const BANK0_SFRS = [
    { addr: 0x00, name: 'INDF' },
    { addr: 0x01, name: 'TMR0' },
    { addr: 0x02, name: 'PCL' },
    { addr: 0x03, name: 'STATUS' },
    { addr: 0x04, name: 'FSR' },
    { addr: 0x05, name: 'PORTA' },
    { addr: 0x06, name: 'PORTB' },
    { addr: 0x08, name: 'EEDATA' },
    { addr: 0x09, name: 'EEADR' },
    { addr: 0x0a, name: 'PCLATH' },
    { addr: 0x0b, name: 'INTCON' }
];

const BANK1_SFRS = [
    { addr: 0x80, name: 'INDF' },
    { addr: 0x81, name: 'OPTION_REG' },
    { addr: 0x82, name: 'PCL' },
    { addr: 0x83, name: 'STATUS' },
    { addr: 0x84, name: 'FSR' },
    { addr: 0x85, name: 'TRISA' },
    { addr: 0x86, name: 'TRISB' },
    { addr: 0x88, name: 'EECON1' },
    { addr: 0x89, name: 'EECON2' },
    { addr: 0x8a, name: 'PCLATH' },
    { addr: 0x8b, name: 'INTCON' }
];

export default function EmulatorPic16() {
    const [selectedPreset, setSelectedPreset] = useState('portb_counter');
    const [code, setCode] = useState(PRESETS_PIC16.portb_counter.code);
    const assembled = useMemo(() => assemblePic16(code), [code]);

    const [cpu, setCpu] = useState<Pic16State>(() => createInitialPic16State(assemblePic16(PRESETS_PIC16.portb_counter.code)));
    const [history, setHistory] = useState<Pic16State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(12);
    const [memTab, setMemTab] = useState<'bank0' | 'bank1' | 'eeprom'>('bank0');
    const [editingEeAddr, setEditingEeAddr] = useState<number | null>(null);
    const [editingEeVal, setEditingEeVal] = useState('');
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
        setCpu(createInitialPic16State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-299), clonePic16State(prev)]);
            return stepPic16(prev);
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
        setCpu(createInitialPic16State(assembled));
        showToast('PIC16F84A reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialPic16State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast(cpu.sleepMode ? 'MCU entered SLEEP.' : 'Program halted.');
            return;
        }
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                setHistory(h => [...h.slice(-299), clonePic16State(prev)]);
                return stepPic16(prev);
            });
        }, Math.max(12, Math.round(1000 / speedHz)));
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, cpu.sleepMode, showToast]);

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
        const preset = PRESETS_PIC16[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded: ${preset.label}`);
    };

    const toggleStatusBit = (bit: number) => {
        setCpu(prev => {
            const next = clonePic16State(prev);
            const v = next.ram[0x03] ^ (1 << bit);
            next.ram[0x03] = v;
            next.ram[0x83] = v;
            return next;
        });
    };

    const togglePortIn = (port: 'A' | 'B', bit: number) => {
        setCpu(prev => {
            const next = clonePic16State(prev);
            if (port === 'A') next.portAIn ^= (1 << bit);
            else next.portBIn ^= (1 << bit);
            return next;
        });
    };

    const commitEepromEdit = (addr: number) => {
        const parsed = parseInt(editingEeVal.trim(), 16);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0xff) {
            setCpu(prev => {
                const next = clonePic16State(prev);
                next.eeprom[addr & 0x3f] = parsed;
                return next;
            });
        }
        setEditingEeAddr(null);
    };

    const statusFlags = unpackPic16Status(cpu.ram[0x03]);
    const activeBank = statusFlags.RP0 ? 1 : 0;
    const trisa = cpu.ram[0x85] & 0x1f;
    const trisb = cpu.ram[0x86] & 0xff;
    const portaVal = readPicFile(cpu, 0x05);
    const portbVal = readPicFile(cpu, 0x06);
    const activeLine = assembled.addrToLine[cpu.PC] ?? null;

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
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shadow-md shadow-rose-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">PIC16F84A Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                    Microchip
                                </span>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 rounded">
                                    BANK {activeBank}
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
                                        {cpu.sleepMode ? 'SLEEP' : 'HALTED'}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">35-Instruction RISC MCU • Banked SFRs • 8-Level Stack • 64B EEPROM</p>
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
                    <BookOpen className="w-3.5 h-3.5 text-rose-400" />
                    <span className="hidden sm:inline">PIC16 ISA</span>
                </button>
            </header>

            <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                <CodeEditor
                    code={code}
                    onChange={setCode}
                    activeLine={activeLine}
                    diagnostics={assembled.diagnostics}
                    langLabel="PIC16 ASM"
                    cycles={cpu.cycles}
                    totalBytes={assembled.instructions.length * 2}
                    instCount={assembled.instructions.length}
                    pcLabel="PC"
                    pcValue={`0x${hex3(cpu.PC)}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_PIC}
                    opcodePattern={OP_RE_PIC}
                    directivePattern={DIR_RE_PIC}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 bg-slate-950/95">
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* Core Registers, STATUS, Ports, 8-Level Hardware Stack */}
                        <div className="xl:col-span-7 flex flex-col gap-3">
                    {/* WREG + Core Registers */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                            Core Registers
                        </div>
                        <div className="grid grid-cols-2 gap-2 font-mono">
                            <div className={`p-2 rounded-lg border ${cpu.lastChangedRegs.includes('W') ? 'bg-sky-500/15 border-sky-400' : 'bg-slate-950 border-slate-800'}`}>
                                <div className="text-[10px] text-slate-400">WREG (Working)</div>
                                <div className="text-lg font-bold text-emerald-300">0x{hex2(cpu.W)}</div>
                                <div className="text-[10px] text-slate-500">{bin8(cpu.W)} • {cpu.W}</div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                                <div className="text-[10px] text-slate-400">PC / PCLATH</div>
                                <div className="text-lg font-bold text-sky-300">0x{hex3(cpu.PC)}</div>
                                <div className="text-[10px] text-slate-500">PCLATH: 0x{hex2(cpu.ram[0x0a])}</div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                                <div className="text-[10px] text-slate-400">FSR (Indirect Ptr)</div>
                                <div className="text-sm font-bold text-amber-300">0x{hex2(cpu.ram[0x04])}</div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                                <div className="text-[10px] text-slate-400">TMR0 / Cycles</div>
                                <div className="text-sm font-bold text-purple-300">0x{hex2(cpu.ram[0x01])} • {cpu.cycles}</div>
                            </div>
                        </div>
                    </div>

                    {/* Clickable STATUS Register */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                STATUS Register (0x03)
                            </span>
                            <span className="text-[11px] font-mono text-sky-300">0x{hex2(cpu.ram[0x03])}</span>
                        </div>
                        <div className="grid grid-cols-8 gap-1 font-mono">
                            {[
                                { bit: 7, name: 'IRP', on: statusFlags.IRP },
                                { bit: 6, name: 'RP1', on: statusFlags.RP1 },
                                { bit: 5, name: 'RP0', on: statusFlags.RP0 },
                                { bit: 4, name: 'TO', on: statusFlags.TO },
                                { bit: 3, name: 'PD', on: statusFlags.PD },
                                { bit: 2, name: 'Z', on: statusFlags.Z },
                                { bit: 1, name: 'DC', on: statusFlags.DC },
                                { bit: 0, name: 'C', on: statusFlags.C }
                            ].map(f => (
                                <button
                                    key={f.name}
                                    type="button"
                                    onClick={() => toggleStatusBit(f.bit)}
                                    className={`flex flex-col items-center py-1.5 rounded-lg border transition ${
                                        f.on
                                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                                            : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-700'
                                    }`}
                                >
                                    <span className="text-[9px]">{f.name}</span>
                                    <span className="text-xs font-bold">{f.on ? '1' : '0'}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Interactive PORTA & PORTB LEDs */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                PORTB LEDs (TRISB=0x{hex2(trisb)})
                            </span>
                            <span className="text-[11px] font-mono text-emerald-300">0x{hex2(portbVal)}</span>
                        </div>
                        <div className="grid grid-cols-8 gap-1 font-mono">
                            {[7, 6, 5, 4, 3, 2, 1, 0].map(bit => {
                                const isInput = Boolean((trisb >> bit) & 1);
                                const high = Boolean((portbVal >> bit) & 1);
                                return (
                                    <button
                                        key={bit}
                                        type="button"
                                        onClick={() => isInput && togglePortIn('B', bit)}
                                        className={`flex flex-col items-center py-1.5 rounded-lg border transition ${
                                            high
                                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                                : 'bg-slate-950 border-slate-800 text-slate-500'
                                        }`}
                                        title={`RB${bit} (${isInput ? 'INPUT — click to toggle' : 'OUTPUT'})`}
                                    >
                                        <span className="text-[9px]">RB{bit}</span>
                                        <span className={`w-2.5 h-2.5 rounded-full my-0.5 ${high ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]' : 'bg-slate-800'}`} />
                                        <span className="text-[8px] text-slate-500">{isInput ? 'IN' : 'OUT'}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                PORTA (RA4..RA0, TRISA=0x{hex2(trisa)})
                            </span>
                            <span className="text-[11px] font-mono text-amber-300">0x{hex2(portaVal)}</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5 font-mono">
                            {[4, 3, 2, 1, 0].map(bit => {
                                const isInput = Boolean((trisa >> bit) & 1);
                                const high = Boolean((portaVal >> bit) & 1);
                                return (
                                    <button
                                        key={bit}
                                        type="button"
                                        onClick={() => isInput && togglePortIn('A', bit)}
                                        className={`flex flex-col items-center py-1 rounded-lg border transition ${
                                            high ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-950 border-slate-800 text-slate-500'
                                        }`}
                                    >
                                        <span className="text-[9px]">RA{bit}</span>
                                        <span className="text-[10px] font-bold">{high ? '1' : '0'}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* 8-Level Hardware Stack */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                8-Level Hardware Stack
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">{cpu.stack.length} / 8</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                            {Array.from({ length: 8 }).map((_, idx) => {
                                const val = cpu.stack[idx];
                                return (
                                    <div
                                        key={idx}
                                        className={`px-2 py-1 rounded border text-center ${
                                            val !== undefined
                                                ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
                                                : 'bg-slate-950 border-slate-800 text-slate-600'
                                        }`}
                                    >
                                        L{idx}: {val !== undefined ? `0x${hex3(val)}` : '---'}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                        </div>

                        {/* Bank 0 / Bank 1 Map & 64B EEPROM Editor */}
                        <div className="xl:col-span-5 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col min-h-[360px] xl:max-h-[calc(100dvh-90px)] overflow-hidden">
                    <div className="shrink-0 flex items-center border-b border-slate-800 px-2 pt-2 gap-1">
                        {([
                            { id: 'bank0', label: 'Bank 0' },
                            { id: 'bank1', label: 'Bank 1' },
                            { id: 'eeprom', label: 'EEPROM 64B' }
                        ] as const).map(t => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setMemTab(t.id)}
                                className={`px-2.5 py-1.5 rounded-t-lg text-xs font-semibold border-b-2 transition ${
                                    memTab === t.id
                                        ? 'border-rose-400 text-rose-300 bg-slate-950/70'
                                        : 'border-transparent text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px]">
                        {(memTab === 'bank0' || memTab === 'bank1') && (
                            <div className="space-y-3">
                                <div>
                                    <div className="text-[10px] font-sans uppercase tracking-wider text-slate-400 mb-1.5">
                                        {memTab === 'bank0' ? 'Bank 0 SFRs (0x00–0x0B)' : 'Bank 1 SFRs (0x80–0x8B)'}
                                    </div>
                                    <div className="space-y-1">
                                        {(memTab === 'bank0' ? BANK0_SFRS : BANK1_SFRS).map(sfr => (
                                            <div
                                                key={sfr.addr}
                                                className={`flex items-center justify-between px-2 py-1 rounded border ${
                                                    cpu.lastChangedMem.includes(sfr.addr)
                                                        ? 'bg-sky-500/15 border-sky-400/60 text-sky-200'
                                                        : 'bg-slate-950 border-slate-800 text-slate-300'
                                                }`}
                                            >
                                                <span>
                                                    <span className="text-slate-500 mr-1.5">{hex2(sfr.addr)}</span>
                                                    {sfr.name}
                                                </span>
                                                <span className="font-bold">0x{hex2(cpu.ram[sfr.addr])}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <div className="text-[10px] font-sans uppercase tracking-wider text-slate-400 mb-1.5">
                                        General Purpose RAM (0x0C–0x4F)
                                    </div>
                                    <div className="grid grid-cols-4 gap-1">
                                        {Array.from({ length: 68 }).map((_, i) => {
                                            const addr = 0x0c + i;
                                            const val = cpu.ram[addr];
                                            return (
                                                <div
                                                    key={addr}
                                                    className={`px-1.5 py-1 rounded border text-center ${
                                                        cpu.lastChangedMem.includes(addr)
                                                            ? 'bg-sky-500/20 border-sky-400 text-white'
                                                            : val !== 0
                                                            ? 'bg-slate-950 border-emerald-500/35 text-emerald-300'
                                                            : 'bg-slate-950/60 border-slate-800/80 text-slate-500'
                                                    }`}
                                                >
                                                    <div className="text-[9px] text-slate-500">{hex2(addr)}</div>
                                                    <div>{hex2(val)}</div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}

                        {memTab === 'eeprom' && (
                            <div className="space-y-2">
                                <div className="text-[11px] font-sans text-slate-400">
                                    64-Byte Non-Volatile Data EEPROM (click any cell to edit hex):
                                </div>
                                <div className="grid grid-cols-4 gap-1">
                                    {Array.from({ length: 64 }).map((_, addr) => (
                                        <div
                                            key={addr}
                                            onClick={() => {
                                                setEditingEeAddr(addr);
                                                setEditingEeVal(hex2(cpu.eeprom[addr]));
                                            }}
                                            className={`px-1.5 py-1 rounded border text-center cursor-pointer ${
                                                cpu.eeprom[addr] !== 0xff
                                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                                            }`}
                                        >
                                            <div className="text-[9px] text-slate-500">{hex2(addr)}</div>
                                            {editingEeAddr === addr ? (
                                                <input
                                                    autoFocus
                                                    value={editingEeVal}
                                                    onChange={e => setEditingEeVal(e.target.value)}
                                                    onBlur={() => commitEepromEdit(addr)}
                                                    onKeyDown={e => e.key === 'Enter' && commitEepromEdit(addr)}
                                                    className="w-full bg-slate-900 text-center text-white outline-none"
                                                />
                                            ) : (
                                                <div className="font-bold">{hex2(cpu.eeprom[addr])}</div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                        </div>
                    </div>
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="Microchip PIC16F84A ISA"
                subtitle="Classic 14-bit core 35-instruction RISC reference"
                items={PIC_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-slate-900 border border-rose-500/40 text-xs text-rose-200 shadow-lg">
                    {toast}
                </div>
            )}
        </div>
    );
}
