'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle, ArrowLeft, BookOpen, FastForward, Gauge, Layers, Pause, Play,
    RotateCcw, StepBack, StepForward, Terminal
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleWasm,
    cloneWasmState,
    createInitialWasmState,
    ISA_WASM,
    PRESETS_WASM,
    stepWasm,
    wasmFloatToBits,
    type WasmState
} from '../../lib/emulators/wasm';

const OP_RE_WASM = /^(?:(?:i32|f32)\.(?:const|add|sub|mul|div_s|div_u|div|rem_s|rem_u|and|or|xor|shl|shr_s|shr_u|rotl|rotr|clz|ctz|popcnt|eqz|eq|ne|lt_s|lt_u|lt|gt_s|gt_u|gt|le_s|le_u|le|ge_s|ge_u|ge|sqrt|abs|neg|min|max|convert_i32_s|trunc_f32_s|load8_u|load8_s|load|store8|store)|(?:local|global)\.(?:get|set|tee)|memory\.size|block|loop|if|else|end|br_if|br|call|return|drop|select|nop|unreachable)$/i;
const REG_RE_WASM = /^(?:\$[A-Za-z0-9_]+|i32|f32)$/i;
const DIR_RE_WASM = /^(?:module|func|param|local|global|data)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_WASM).map(([key, p]) => ({ key, label: p.label }));

const WASM_ISA_GUIDE: IsaGuideItem[] = ISA_WASM.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: '1',
    summary: item.desc,
    example: item.mnemonic
}));

export default function EmulatorWasm() {
    const [selectedPreset, setSelectedPreset] = useState('stack_fib');
    const [code, setCode] = useState(PRESETS_WASM.stack_fib.code);
    const assembled = useMemo(() => assembleWasm(code), [code]);

    const [vm, setVm] = useState<WasmState>(() => createInitialWasmState(assembleWasm(PRESETS_WASM.stack_fib.code)));
    const [history, setHistory] = useState<WasmState[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(14);
    const [rightTab, setRightTab] = useState<'console' | 'memory'>('console');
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
        setVm(createInitialWasmState(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix WAT errors before stepping.');
            return;
        }
        setVm(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneWasmState(prev)]);
            return stepWasm(prev);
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
        setVm(createInitialWasmState(assembled));
        showToast('WebAssembly VM reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix WAT errors before running.');
            return;
        }
        if (vm.halted) {
            setHistory([]);
            setVm(createInitialWasmState(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, vm.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix WAT errors before running.');
            return;
        }
        setRunning(false);
        setVm(prev => {
            let cur = prev.halted ? createInitialWasmState(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepWasm(cur);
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
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) {
                    cur = stepWasm(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_WASM[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const currentInst = assembled.instructions[vm.pc] ?? null;
    const activeLine = currentInst && !vm.halted ? currentInst.line : null;
    const activeFrame = vm.callStack[vm.callStack.length - 1] ?? null;
    const globalEntries = Object.entries(vm.globals);

    return (
        <div className="min-h-[100dvh] lg:h-[100dvh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-slate-950 text-slate-100">
            {/* Header */}
            <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Portal</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-violet-500/15 border border-violet-500/35 flex items-center justify-center">
                            <Layers className="w-4 h-4 text-violet-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">WebAssembly (WAT / Wasm) Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">
                                    Stack VM · Online
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                Operand Value Stack · Locals &amp; Globals · Structured Control Flow · Linear Memory
                            </p>
                        </div>
                    </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={handleToggleRun}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            running
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                                : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                    >
                        {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{running ? 'Pause' : 'Run'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStep}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <StepForward className="w-3.5 h-3.5 text-sky-400" />
                        <span>Step</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStepBack}
                        disabled={history.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium transition"
                    >
                        <StepBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={handleRunInstant}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <FastForward className="w-3.5 h-3.5 text-violet-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input
                            type="range"
                            min={1}
                            max={120}
                            value={speedHz}
                            onChange={e => setSpeedHz(Number(e.target.value))}
                            className="w-16 accent-violet-500"
                            aria-label="Execution speed"
                        />
                        <span className="w-10 text-right">{speedHz}Hz</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsaOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-medium transition"
                    >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>WAT Guide</span>
                    </button>
                </div>
            </header>

            {/* Main 3-Column Grid */}
            <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
                {/* Left: WAT Editor */}
                <section className="lg:col-span-5 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full rounded-xl overflow-hidden border border-slate-800">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="WebAssembly (WAT)"
                        cycles={vm.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="IP"
                        pcValue={`#${vm.pc}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_WASM}
                        opcodePattern={OP_RE_WASM}
                        directivePattern={DIR_RE_WASM}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Middle: Operand Value Stack + Locals & Globals */}
                <section className="lg:col-span-3 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto pr-0.5">
                    {/* Operand Stack */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                Operand Stack ({vm.stack.length})
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                vm.trapMessage
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : vm.halted
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : 'bg-emerald-500/15 text-emerald-300'
                            }`}>
                                {vm.trapMessage ? 'TRAPPED' : vm.halted ? 'DONE' : 'LIVE'}
                            </span>
                        </div>

                        {vm.stack.length === 0 ? (
                            <div className="py-6 text-center text-xs font-mono text-slate-500 bg-slate-950/70 rounded-lg border border-dashed border-slate-800">
                                Stack is empty
                            </div>
                        ) : (
                            <div className="space-y-1 font-mono text-xs max-h-56 overflow-y-auto">
                                {[...vm.stack].reverse().map((item, revIdx) => {
                                    const isTop = revIdx === 0;
                                    const hexStr = item.type === 'f32' ? hex8(wasmFloatToBits(item.value)) : hex8(item.value);
                                    return (
                                        <div
                                            key={revIdx}
                                            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between ${
                                                isTop
                                                    ? 'bg-violet-500/20 border-violet-500/55 text-violet-100'
                                                    : 'bg-slate-950/90 border-slate-800 text-slate-300'
                                            }`}
                                        >
                                            <div className="flex items-center gap-1.5">
                                                <span className={`px-1 py-0.5 rounded text-[9px] font-bold ${
                                                    item.type === 'f32'
                                                        ? 'bg-amber-500/20 text-amber-300'
                                                        : 'bg-sky-500/20 text-sky-300'
                                                }`}>
                                                    {item.type}
                                                </span>
                                                <span className="font-bold">
                                                    {item.type === 'f32' ? Number(item.value.toFixed(4)) : item.value}
                                                </span>
                                            </div>
                                            <span className="text-[10px] text-slate-500">0x{hexStr}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Locals */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Locals {activeFrame ? `(${activeFrame.funcName})` : ''}</span>
                            <span className="text-slate-500">{activeFrame?.localOrder.length ?? 0}</span>
                        </div>
                        {!activeFrame || activeFrame.localOrder.length === 0 ? (
                            <p className="text-xs text-slate-500 italic">No locals in active frame.</p>
                        ) : (
                            <div className="space-y-1 font-mono text-[11px]">
                                {activeFrame.localOrder.map(name => {
                                    const v = activeFrame.locals[name];
                                    const changed = vm.lastChangedLocal === name;
                                    return (
                                        <div
                                            key={name}
                                            className={`px-2 py-1.5 rounded-lg border flex items-center justify-between ${
                                                changed
                                                    ? 'bg-violet-500/20 border-violet-500/50 text-violet-200'
                                                    : 'bg-slate-950/90 border-slate-800 text-slate-300'
                                            }`}
                                        >
                                            <span className="text-emerald-300">{name} <span className="text-[9px] text-slate-500">{v.type}</span></span>
                                            <span className="font-bold text-sky-300">
                                                {v.type === 'f32' ? Number(v.value.toFixed(4)) : v.value}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Globals */}
                    {globalEntries.length > 0 && (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Module Globals</div>
                            <div className="space-y-1 font-mono text-[11px]">
                                {globalEntries.map(([name, v]) => (
                                    <div key={name} className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                                        <span className="text-amber-300">{name}</span>
                                        <span className="text-sky-300 font-bold">
                                            {v.type === 'f32' ? Number(v.value.toFixed(4)) : `0x${hex8(v.value)} (${v.value})`}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* Right: Console & Call Frames OR Linear Memory */}
                <section className="lg:col-span-4 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button
                            type="button"
                            onClick={() => setRightTab('console')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'console' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Host Console &amp; Frames
                        </button>
                        <button
                            type="button"
                            onClick={() => setRightTab('memory')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'memory' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Linear Memory (1KB)
                        </button>
                    </div>

                    {vm.trapMessage && (
                        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-3 flex items-center gap-2 text-xs text-rose-200 font-mono">
                            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                            <span>{vm.trapMessage}</span>
                        </div>
                    )}

                    {rightTab === 'console' ? (
                        <div className="space-y-3">
                            {/* Host Console */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span className="flex items-center gap-1.5">
                                        <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                        Host Import Console
                                    </span>
                                    <span className="text-slate-500">$print_i32 / f32 / char</span>
                                </div>
                                <pre className="min-h-[100px] max-h-48 overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-emerald-300 whitespace-pre-wrap">
                                    {vm.consoleOutput || 'Waiting for host print calls...'}
                                </pre>
                            </div>

                            {/* Call Frame Stack */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>Call &amp; Control Stack</span>
                                    <span className="text-violet-300">{vm.callStack.length} call frame{vm.callStack.length === 1 ? '' : 's'}</span>
                                </div>
                                <div className="space-y-1.5 font-mono text-[11px]">
                                    {[...vm.callStack].reverse().map((f, idx) => (
                                        <div key={idx} className="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <span className="text-violet-300 font-bold">{f.funcName}</span>
                                                <span className="text-slate-500">
                                                    {f.returnPc < 0 ? 'entry' : `ret → #${f.returnPc}`}
                                                </span>
                                            </div>
                                            {f.blocks.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-0.5">
                                                    {f.blocks.map((b, bi) => (
                                                        <span key={bi} className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-sky-300">
                                                            {b.kind}{b.label ? ` ${b.label}` : ''}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                <span>Linear Memory (0x0000 – 0x007F)</span>
                                <span className="text-slate-500">Little-Endian</span>
                            </div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const base = row * 8;
                                    const ascii = Array.from({ length: 8 }, (_, col) => {
                                        const ch = vm.memory[base + col];
                                        return ch >= 32 && ch <= 126 ? String.fromCharCode(ch) : '.';
                                    }).join('');
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-11 shrink-0">{hex4(base)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const addr = base + col;
                                                    const val = vm.memory[addr];
                                                    const changed = vm.lastChangedMem === addr;
                                                    return (
                                                        <span
                                                            key={col}
                                                            className={`px-1 py-0.5 rounded text-center ${
                                                                changed
                                                                    ? 'bg-violet-500/35 text-violet-100 font-bold'
                                                                    : val !== 0
                                                                        ? 'bg-slate-800/80 text-sky-300'
                                                                        : 'bg-slate-950 text-slate-600'
                                                            }`}
                                                        >
                                                            {hex2(val)}
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                            <span className="text-emerald-400/80 w-16 text-right shrink-0">{ascii}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="WebAssembly (WAT) Reference"
                subtitle="Stack-machine instructions, linear memory, and host imports"
                items={WASM_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-violet-500/40 text-xs font-medium text-violet-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
