'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assemble6502,
    clone6502State,
    createInitial6502State,
    ISA_6502,
    pack6502Flags,
    PALETTE_6502,
    PRESETS_6502,
    step6502,
    unpack6502Flags,
    type Flags6502,
    type M6502State
} from '../../lib/emulators/m6502';

const OP_RE_6502 = /^(?:LDA|LDX|LDY|STA|STX|STY|TAX|TAY|TXA|TYA|TSX|TXS|PHA|PHP|PLA|PLP|AND|EOR|ORA|BIT|ADC|SBC|CMP|CPX|CPY|INC|INX|INY|DEC|DEX|DEY|ASL|LSR|ROL|ROR|JMP|JSR|RTS|RTI|BCC|BCS|BEQ|BMI|BNE|BPL|BVC|BVS|CLC|CLD|CLI|CLV|SEC|SED|SEI|BRK|NOP)$/i;
const REG_RE_6502 = /^(?:A|X|Y|SP|PC)$/i;
const DIR_RE_6502 = /^(?:\.ORG|ORG|\.BYTE|DB|DCB|\.WORD|DW|EQU)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_6502).map(([key, p]) => ({ key, label: p.label }));

const M6502_ISA_GUIDE: IsaGuideItem[] = ISA_6502.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.mnemonic.startsWith('LD') || item.mnemonic.startsWith('ST') || item.mnemonic.startsWith('T') ? 'Load / Store' : item.mnemonic.startsWith('B') || item.mnemonic.startsWith('J') ? 'Branch / Jump' : 'ALU / Stack',
    flags: item.flags,
    cycles: '2–6',
    summary: item.desc,
    example: item.mnemonic
}));

export default function Emulator6502() {
    const [selectedPreset, setSelectedPreset] = useState('pixel_cross');
    const [code, setCode] = useState(PRESETS_6502.pixel_cross.code);
    const assembled = useMemo(() => assemble6502(code), [code]);

    const [cpu, setCpu] = useState<M6502State>(() => createInitial6502State(assemble6502(PRESETS_6502.pixel_cross.code)));
    const [history, setHistory] = useState<M6502State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(60);
    const [memTab, setMemTab] = useState<'zp' | 'stack'>('zp');
    const [isaOpen, setIsaOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const canvasRef = useRef<HTMLCanvasElement>(null);

    const showToast = useCallback((msg: string) => setToast(msg), []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    useEffect(() => {
        setRunning(false);
        setHistory([]);
        setCpu(createInitial6502State(assembled));
    }, [assembled]);

    // Render 32x32 framebuffer ($0200-$05FF) onto canvas
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const cell = 8; // 32 * 8 = 256px
        for (let y = 0; y < 32; y++) {
            for (let x = 0; x < 32; x++) {
                const colorIdx = cpu.memory[0x0200 + y * 32 + x] & 0x0f;
                ctx.fillStyle = PALETTE_6502[colorIdx];
                ctx.fillRect(x * cell, y * cell, cell, cell);
            }
        }
    }, [cpu]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), clone6502State(prev)]);
            return step6502(prev);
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
        setCpu(createInitial6502State(assembled));
        showToast('MOS 6502 & 32×32 screen reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitial6502State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunFast = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitial6502State(assembled) : prev;
            for (let i = 0; i < 15000 && !cur.halted; i++) {
                cur = step6502(cur);
            }
            return cur;
        });
    }, [assembled, showToast]);

    useEffect(() => {
        if (!running) return;
        if (cpu.halted) {
            setRunning(false);
            showToast('CPU Halted (BRK).');
            return;
        }
        // Batch steps smoothly at higher speeds so 32x32 graphics draw briskly
        const stepsPerTick = speedHz >= 100 ? 40 : speedHz >= 50 ? 12 : speedHz >= 25 ? 4 : 1;
        const intervalMs = Math.max(16, Math.round((1000 * stepsPerTick) / speedHz));
        const timer = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) {
                    cur = step6502(cur);
                }
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(timer);
    }, [running, speedHz, cpu.halted, showToast]);

    // F10 step + capture ASCII key into $FF when not editing textarea
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'F10') {
                e.preventDefault();
                handleStep();
                return;
            }
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag !== 'TEXTAREA' && tag !== 'INPUT' && e.key.length === 1) {
                setCpu(prev => ({ ...prev, lastKey: e.key.charCodeAt(0) & 0xff }));
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [handleStep]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_6502[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded: ${preset.label}`);
    };

    const toggleFlag = (key: keyof Flags6502) => {
        setCpu(prev => {
            const next = clone6502State(prev);
            const fl = unpack6502Flags(next.P);
            fl[key] = !fl[key];
            next.P = pack6502Flags(fl);
            return next;
        });
    };

    const flags = unpack6502Flags(cpu.P);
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
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-md shadow-cyan-500/20">
                            <Cpu className="w-4 h-4 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">MOS 6502 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 rounded">
                                    6502 / NES
                                </span>
                                {cpu.halted && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                        BRK / HALTED
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">Zero-Page Inspector • Page $01 Stack • 32×32 Memory-Mapped Screen</p>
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
                            onClick={handleRunFast}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600/25 hover:bg-cyan-600/40 text-cyan-200 border border-cyan-500/40 transition"
                            title="Instant Run to BRK (up to 15,000 steps)"
                        >
                            <FastForward className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Instant</span>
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
                            <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                            <input
                                type="range"
                                min={1}
                                max={200}
                                value={speedHz}
                                onChange={e => setSpeedHz(Number(e.target.value))}
                                className="w-20 accent-cyan-500 cursor-pointer"
                            />
                            <span className="text-[11px] font-mono text-cyan-400 w-12 text-right">{speedHz} Hz</span>
                        </div>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setIsaOpen(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition ml-auto"
                >
                    <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="hidden sm:inline">6502 ISA</span>
                </button>
            </header>

            <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                <CodeEditor
                    code={code}
                    onChange={setCode}
                    activeLine={activeLine}
                    diagnostics={assembled.diagnostics}
                    langLabel="6502 ASM"
                    cycles={cpu.cycles}
                    totalBytes={assembled.instructions.length * 2}
                    instCount={assembled.instructions.length}
                    pcLabel="PC"
                    pcValue={`$${hex4(cpu.PC)}`}
                    presets={PRESET_LIST}
                    selectedPreset={selectedPreset}
                    onSelectPreset={handleSelectPreset}
                    regPattern={REG_RE_6502}
                    opcodePattern={OP_RE_6502}
                    directivePattern={DIR_RE_6502}
                />

                {/* Right Hardware Inspector */}
                <section className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 bg-slate-950/95">
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                        {/* 32x32 Pixel Framebuffer + Registers + Flags */}
                        <div className="xl:col-span-6 flex flex-col gap-3">
                    {/* 32x32 Memory-Mapped Screen */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex flex-col items-center">
                        <div className="w-full flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-100">32×32 Pixel Framebuffer</span>
                            <span className="text-[10px] font-mono text-cyan-300">$0200–$05FF</span>
                        </div>
                        <div className="p-2 rounded-xl bg-black border-2 border-slate-800 shadow-inner">
                            <canvas
                                ref={canvasRef}
                                width={256}
                                height={256}
                                className="w-[224px] h-[224px] sm:w-[256px] sm:h-[256px] block"
                                style={{ imageRendering: 'pixelated' }}
                            />
                        </div>
                        {/* 16-color palette strip */}
                        <div className="w-full mt-2 grid grid-cols-16 gap-0.5" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
                            {PALETTE_6502.map((hex, i) => (
                                <div
                                    key={i}
                                    className="h-3 rounded-[2px] border border-slate-700/70"
                                    style={{ backgroundColor: hex }}
                                    title={`Color $${i.toString(16).toUpperCase()}`}
                                />
                            ))}
                        </div>
                        <div className="w-full mt-1.5 flex justify-between text-[10px] font-mono text-slate-500">
                            <span>$FE = PRNG</span>
                            <span>$FF = Key (${hex2(cpu.lastKey)})</span>
                        </div>
                    </div>

                    {/* Registers A, X, Y, SP, PC */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                            CPU Registers
                        </div>
                        <div className="grid grid-cols-5 gap-1.5 font-mono">
                            {[
                                { k: 'A', v: `$${hex2(cpu.A)}` },
                                { k: 'X', v: `$${hex2(cpu.X)}` },
                                { k: 'Y', v: `$${hex2(cpu.Y)}` },
                                { k: 'SP', v: `$${hex2(cpu.SP)}` },
                                { k: 'PC', v: `$${hex4(cpu.PC)}` }
                            ].map(r => (
                                <div
                                    key={r.k}
                                    className={`p-2 rounded-lg border text-center ${
                                        cpu.lastChangedRegs.includes(r.k)
                                            ? 'bg-cyan-500/20 border-cyan-400'
                                            : 'bg-slate-950 border-slate-800'
                                    }`}
                                >
                                    <div className="text-[10px] text-slate-400">{r.k}</div>
                                    <div className="text-xs font-bold text-emerald-300">{r.v}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Clickable NV-BDIZC Flags */}
                    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Processor Status (NV-BDIZC)
                            </span>
                            <span className="text-[11px] font-mono text-cyan-300">${hex2(cpu.P)}</span>
                        </div>
                        <div className="grid grid-cols-7 gap-1 font-mono">
                            {([
                                ['N', flags.N],
                                ['V', flags.V],
                                ['B', flags.B],
                                ['D', flags.D],
                                ['I', flags.I],
                                ['Z', flags.Z],
                                ['C', flags.C]
                            ] as [keyof Flags6502, boolean][]).map(([k, on]) => (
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
                                    <span className="text-[10px]">{k}</span>
                                    <span className="text-xs font-bold">{on ? '1' : '0'}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                        </div>

                        {/* Zero-Page ($00-$FF) & Page $01 Stack Trace */}
                        <div className="xl:col-span-6 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col min-h-[360px] xl:max-h-[calc(100dvh-90px)] overflow-hidden">
                    <div className="shrink-0 flex items-center border-b border-slate-800 px-2 pt-2 gap-1">
                        {([
                            { id: 'zp', label: 'Zero-Page ($00–$FF)' },
                            { id: 'stack', label: 'Page $01 Stack' }
                        ] as const).map(t => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setMemTab(t.id)}
                                className={`px-2.5 py-1.5 rounded-t-lg text-xs font-semibold border-b-2 transition ${
                                    memTab === t.id
                                        ? 'border-cyan-400 text-cyan-300 bg-slate-950/70'
                                        : 'border-transparent text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px]">
                        {memTab === 'zp' && (
                            <div className="space-y-1">
                                {Array.from({ length: 32 }).map((_, row) => {
                                    const base = row * 8;
                                    return (
                                        <div key={row} className="flex items-center gap-1">
                                            <span className="w-7 text-slate-500 shrink-0">${hex2(base)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }).map((__, col) => {
                                                    const addr = base + col;
                                                    const val = cpu.memory[addr];
                                                    const changed = cpu.lastChangedMem.includes(addr);
                                                    return (
                                                        <div
                                                            key={col}
                                                            className={`py-0.5 rounded border text-center ${
                                                                changed
                                                                    ? 'bg-cyan-500/30 border-cyan-400 text-white'
                                                                    : val !== 0
                                                                    ? 'bg-slate-950 border-emerald-500/35 text-emerald-300'
                                                                    : 'bg-slate-950/60 border-slate-800/70 text-slate-500'
                                                            }`}
                                                        >
                                                            {hex2(val)}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {memTab === 'stack' && (
                            <div className="space-y-1.5">
                                <div className="text-[11px] font-sans text-slate-400 mb-2">
                                    Stack Pointer: <strong className="font-mono text-cyan-300">$01{hex2(cpu.SP)}</strong> (grows downward from $01FF)
                                </div>
                                {Array.from({ length: 32 }).map((_, idx) => {
                                    const lo = 0xff - idx;
                                    const addr = 0x0100 | lo;
                                    const val = cpu.memory[addr];
                                    const isActive = lo > cpu.SP;
                                    const isTop = lo === cpu.SP;
                                    return (
                                        <div
                                            key={addr}
                                            className={`flex items-center justify-between px-2.5 py-1 rounded border ${
                                                isTop
                                                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                                    : isActive
                                                    ? 'bg-slate-950 border-emerald-500/40 text-emerald-300'
                                                    : 'bg-slate-950/50 border-slate-800 text-slate-500'
                                            }`}
                                        >
                                            <span>${hex4(addr)} {isTop ? '← SP (next push)' : isActive ? '(pushed)' : ''}</span>
                                            <span className="font-bold">${hex2(val)}</span>
                                        </div>
                                    );
                                })}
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
                title="MOS 6502 Instruction Set"
                subtitle="Classic 8-bit CPU powering the NES, Apple II, and Commodore 64"
                items={M6502_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-slate-900 border border-cyan-500/40 text-xs text-cyan-200 shadow-lg">
                    {toast}
                </div>
            )}
        </div>
    );
}
