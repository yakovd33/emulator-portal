'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Monitor, Pause, Play,
    RotateCcw, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleChip8,
    cloneChip8State,
    createInitialChip8State,
    ISA_CHIP8,
    PRESETS_CHIP8,
    stepChip8,
    type Chip8State
} from '../../lib/emulators/chip8';

const OP_RE_C8 = /^(?:CLS|RET|JP|CALL|SE|SNE|LD|ADD|OR|AND|XOR|SUB|SUBN|SHR|SHL|RND|DRW|SKP|SKNP|NOP|HALT)$/i;
const REG_RE_C8 = /^(?:V[0-9A-F]|I|DT|ST|F|B|K)$/i;
const DIR_RE_C8 = /^(?:\.?ORG|\.?DB|BYTE)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex3 = (n: number) => (n & 0xfff).toString(16).toUpperCase().padStart(3, '0');

const PRESET_LIST = Object.entries(PRESETS_CHIP8).map(([key, p]) => ({ key, label: p.label }));

const CHIP8_ISA_GUIDE: IsaGuideItem[] = ISA_CHIP8.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1',
    summary: item.desc,
    example: item.mnemonic
}));

const KEYPAD_LAYOUT = [
    0x1, 0x2, 0x3, 0xc,
    0x4, 0x5, 0x6, 0xd,
    0x7, 0x8, 0x9, 0xe,
    0xa, 0x0, 0xb, 0xf
];

function Chip8Display({ display }: { display: Uint8Array }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#071318';
        ctx.fillRect(0, 0, 64, 32);
        ctx.fillStyle = '#38f8c4';
        for (let y = 0; y < 32; y++) {
            for (let x = 0; x < 64; x++) {
                if (display[y * 64 + x]) {
                    ctx.fillRect(x, y, 1, 1);
                }
            }
        }
    }, [display]);

    return (
        <div className="rounded-xl bg-[#040c10] border-2 border-teal-500/35 p-2.5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between text-[10px] font-mono text-teal-300/70 mb-1.5 px-1">
                <span>64×32 XOR DISPLAY</span>
                <span>MONOCHROME CRT</span>
            </div>
            <canvas
                ref={canvasRef}
                width={64}
                height={32}
                className="w-full aspect-[2/1] rounded-md border border-slate-800"
                style={{ imageRendering: 'pixelated' }}
            />
        </div>
    );
}

export default function EmulatorChip8() {
    const [selectedPreset, setSelectedPreset] = useState('draw_invader');
    const [code, setCode] = useState(PRESETS_CHIP8.draw_invader.code);
    const assembled = useMemo(() => assembleChip8(code), [code]);

    const [vm, setVm] = useState<Chip8State>(() => createInitialChip8State(assembleChip8(PRESETS_CHIP8.draw_invader.code)));
    const [history, setHistory] = useState<Chip8State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(18);
    const [rightTab, setRightTab] = useState<'display' | 'mem'>('display');
    const [memBase, setMemBase] = useState(0x200);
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
        setVm(createInitialChip8State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before stepping.'); return; }
        setVm(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneChip8State(prev)]);
            return stepChip8(prev);
        });
    }, [assembled.ok, showToast]);

    const handleStepBack = useCallback(() => {
        setRunning(false);
        setHistory(h => {
            if (h.length === 0) return h;
            const last = h[h.length - 1];
            setVm(last);
            return h.slice(0, -1);
        });
    }, []);

    const handleReset = useCallback(() => {
        setRunning(false);
        setHistory([]);
        setVm(createInitialChip8State(assembled));
        showToast('CHIP-8 VM reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        if (vm.halted) {
            setHistory([]);
            setVm(createInitialChip8State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, vm.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) { showToast('Fix assembly errors before running.'); return; }
        setRunning(false);
        setVm(prev => {
            let cur = prev.halted ? createInitialChip8State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted && cur.waitingKeyReg === null; i++) {
                cur = stepChip8(cur);
            }
            return cur;
        });
    }, [assembled, showToast]);

    useEffect(() => {
        if (!running) return;
        const intervalMs = Math.max(16, Math.round(1000 / speedHz));
        const stepsPerTick = speedHz > 60 ? Math.ceil(speedHz / 60) : 1;
        const id = setInterval(() => {
            setVm(prev => {
                if (prev.halted) { setRunning(false); return prev; }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) cur = stepChip8(cur);
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_CHIP8[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleKey = (keyIdx: number) => {
        setVm(prev => {
            const next = cloneChip8State(prev);
            next.keypad[keyIdx] = next.keypad[keyIdx] ? 0 : 1;
            return next;
        });
    };

    const currentInst = assembled.addrToInst[vm.PC] ?? null;
    const activeLine = currentInst && !vm.halted ? currentInst.line : null;

    return (
        <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href="/" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-teal-500/15 border border-teal-500/35 flex items-center justify-center">
                            <Monitor className="w-4 h-4 text-teal-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">CHIP-8 / Super-CHIP Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-teal-500/15 text-teal-300 border border-teal-500/30">
                                    8-Bit Retro VM
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                V0–VF Registers · 64×32 XOR Sprite Display · Built-in Hex Font · 16-Key Keypad
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={handleToggleRun} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${running ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-teal-600 hover:bg-teal-500 text-white'}`}>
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
                        <FastForward className="w-3.5 h-3.5 text-teal-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button type="button" onClick={handleReset} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition">
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input type="range" min={1} max={120} value={speedHz} onChange={e => setSpeedHz(Number(e.target.value))} className="w-16 accent-teal-500" aria-label="Execution speed" />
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
                        langLabel="CHIP-8 ASM"
                        cycles={vm.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`$${hex3(vm.PC)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_C8}
                        opcodePattern={OP_RE_C8}
                        directivePattern={DIR_RE_C8}
                    />
                </section>

                <section className="lg:col-span-3 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto pr-0.5">
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-teal-400" />
                                Registers (V0–VF)
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${vm.halted ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                {vm.halted ? 'HALTED' : 'LIVE'}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {Array.from({ length: 16 }, (_, i) => {
                                const lbl = `V${i.toString(16).toUpperCase()}`;
                                const val = vm.V[i];
                                const changed = vm.lastChangedReg === i;
                                return (
                                    <div key={lbl} className={`px-2 py-1 rounded-lg border flex items-center justify-between ${changed ? 'bg-teal-500/20 border-teal-500/50 text-teal-100' : i === 15 ? 'bg-slate-950 border-amber-500/30 text-amber-200' : 'bg-slate-950/90 border-slate-800 text-slate-300'}`}>
                                        <span className={i === 15 ? 'text-amber-400 font-bold' : 'text-slate-500 font-semibold'}>{lbl}</span>
                                        <span className={val !== 0 ? 'text-teal-300 font-semibold' : 'text-slate-600'}>${hex2(val)} ({val})</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Pointers &amp; Timers</div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">I</span><span className="text-teal-300 font-bold">${hex3(vm.I)}</span></div>
                            <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">PC</span><span className="text-sky-300 font-bold">${hex3(vm.PC)}</span></div>
                            <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">DT</span><span className="text-amber-300">{vm.DT}</span></div>
                            <div className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex justify-between"><span className="text-slate-500">ST</span><span className="text-rose-300">{vm.ST}</span></div>
                        </div>
                    </div>
                </section>

                <section className="lg:col-span-4 flex flex-col gap-3 lg:h-[calc(100vh-84px)] overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button type="button" onClick={() => setRightTab('display')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'display' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            Display &amp; Keypad
                        </button>
                        <button type="button" onClick={() => setRightTab('mem')} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${rightTab === 'mem' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                            4KB Memory
                        </button>
                    </div>

                    {rightTab === 'display' ? (
                        <div className="space-y-3">
                            <Chip8Display display={vm.display} />

                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>16-Key Hex Keypad</span>
                                    <span className="text-slate-500">Click to hold/release</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5 font-mono text-xs">
                                    {KEYPAD_LAYOUT.map(k => {
                                        const pressed = vm.keypad[k] === 1;
                                        return (
                                            <button key={k} type="button" onClick={() => toggleKey(k)} className={`py-2 rounded-lg font-bold border transition ${pressed ? 'bg-teal-500/30 border-teal-400 text-teal-100' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'}`}>
                                                {k.toString(16).toUpperCase()}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
                            <div className="flex flex-wrap gap-1">
                                {[
                                    ['Font $050', 0x050],
                                    ['ROM $200', 0x200],
                                    ['Data $300', 0x300]
                                ].map(([lbl, addr]) => (
                                    <button key={lbl as string} type="button" onClick={() => setMemBase(addr as number)} className={`px-2 py-1 rounded-md text-[10px] font-mono border transition ${memBase === addr ? 'bg-teal-600 text-white border-teal-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'}`}>
                                        {lbl}
                                    </button>
                                ))}
                            </div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const base = (memBase + row * 8) & 0xfff;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-10 shrink-0">${hex3(base)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const a = (base + col) & 0xfff;
                                                    const val = vm.memory[a];
                                                    const changed = vm.lastChangedMem === a;
                                                    return (
                                                        <span key={col} className={`px-1 py-0.5 rounded text-center ${changed ? 'bg-teal-500/35 text-teal-100 font-bold' : val !== 0 ? 'bg-slate-800/80 text-teal-300' : 'bg-slate-950 text-slate-600'}`}>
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

            <IsaDrawer open={isaOpen} onClose={() => setIsaOpen(false)} title="CHIP-8 ISA Reference" subtitle="Classic interpreted virtual machine opcodes" items={CHIP8_ISA_GUIDE} />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-teal-500/40 text-xs font-medium text-teal-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
