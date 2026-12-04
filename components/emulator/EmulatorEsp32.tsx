'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward, Terminal, Wifi
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleEsp32,
    cloneEsp32State,
    createInitialEsp32State,
    ESP32_DRAM_BASE,
    getLogicalReg,
    ISA_ESP32,
    PRESETS_ESP32,
    stepEsp32,
    type Esp32State
} from '../../lib/emulators/esp32';

const OP_RE_ESP32 = /^(?:MOVI|MOV|ADD|ADDI|ADDX2|ADDX4|ADDX8|SUB|SUBX2|SUBX4|MULL|NEG|ABS|MIN|MAX|AND|OR|XOR|SLLI|SRLI|SRAI|SSL|SSR|SLL|SRL|SRA|EXTUI|L32I|L16UI|L8UI|S32I|S16I|S8I|J|JX|BEQ|BNE|BLT|BGE|BLTU|BGEU|BEQZ|BNEZ|BLTZ|BGEZ|BEQI|BNEI|BBSI|BBCI|LOOP|LOOPNEZ|CALL0|CALL4|CALL8|ENTRY|RET|RETW|RSR|WSR|NOP|WAITI|BREAK)$/i;
const REG_RE_ESP32 = /^(?:A(?:1[0-5]|[0-9])|SP|SAR|LCOUNT|CCOUNT|WINDOWBASE)$/i;
const DIR_RE_ESP32 = /^(?:\.TEXT|\.GLOBAL|\.ALIGN|\.LITERAL)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex8 = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

const PRESET_LIST = Object.entries(PRESETS_ESP32).map(([key, p]) => ({ key, label: p.label }));

const ESP32_ISA_GUIDE: IsaGuideItem[] = ISA_ESP32.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: item.category === 'Zero-Overhead Loop' ? '0 (loop)' : '1',
    summary: item.desc,
    example: item.mnemonic
}));

const ABI_HINTS = [
    'ret', 'sp', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7',
    't8', 't9', 't10', 't11', 't12', 't13', 't14', 't15'
];

export default function EmulatorEsp32() {
    const [selectedPreset, setSelectedPreset] = useState('gpio_pwm_blink');
    const [code, setCode] = useState(PRESETS_ESP32.gpio_pwm_blink.code);
    const assembled = useMemo(() => assembleEsp32(code), [code]);

    const [cpu, setCpu] = useState<Esp32State>(() => createInitialEsp32State(assembleEsp32(PRESETS_ESP32.gpio_pwm_blink.code)));
    const [history, setHistory] = useState<Esp32State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(14);
    const [rightTab, setRightTab] = useState<'periph' | 'dram'>('periph');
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
        setCpu(createInitialEsp32State(assembled));
    }, [assembled]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneEsp32State(prev)]);
            return stepEsp32(prev);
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
        setCpu(createInitialEsp32State(assembled));
        showToast('ESP32 / Xtensa LX6 reset.');
    }, [assembled, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            setHistory([]);
            setCpu(createInitialEsp32State(assembled));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? createInitialEsp32State(assembled) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepEsp32(cur);
            }
            return cur;
        });
    }, [assembled, showToast]);

    useEffect(() => {
        if (!running) return;
        const intervalMs = Math.max(16, Math.round(1000 / speedHz));
        const stepsPerTick = speedHz > 60 ? Math.ceil(speedHz / 60) : 1;
        const id = setInterval(() => {
            setCpu(prev => {
                if (prev.halted) {
                    setRunning(false);
                    return prev;
                }
                let cur = prev;
                for (let i = 0; i < stepsPerTick && !cur.halted; i++) {
                    cur = stepEsp32(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_ESP32[key];
        if (!preset) return;
        setSelectedPreset(key);
        setCode(preset.code);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleGpioIn = (bit: number) => {
        setCpu(prev => {
            const next = cloneEsp32State(prev);
            next.gpioIn ^= (1 << bit);
            return next;
        });
    };

    const currentInst = assembled.addrToInst[cpu.pc] ?? null;
    const activeLine = currentInst ? currentInst.line : null;
    const pwmPct = Math.round((cpu.ledcDuty / 255) * 100);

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
                        <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center">
                            <Wifi className="w-4 h-4 text-cyan-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">ESP32 / Xtensa LX6 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                    32-Bit Windowed RISC
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                Windowed A0–A15 · Zero-Overhead LOOP · GPIO Matrix · LEDC PWM &amp; UART0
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
                                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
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
                        <FastForward className="w-3.5 h-3.5 text-indigo-400" />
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
                            className="w-16 accent-cyan-500"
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
                        <span>ISA Guide</span>
                    </button>
                </div>
            </header>

            {/* Main 3-Column Grid */}
            <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
                {/* Left: Code Editor */}
                <section className="lg:col-span-5 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full rounded-xl overflow-hidden border border-slate-800">
                    <CodeEditor
                        code={code}
                        onChange={setCode}
                        activeLine={activeLine}
                        diagnostics={assembled.diagnostics}
                        langLabel="Xtensa ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`0x${hex8(cpu.pc)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_ESP32}
                        opcodePattern={OP_RE_ESP32}
                        directivePattern={DIR_RE_ESP32}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Middle: Windowed Registers & Special Registers */}
                <section className="lg:col-span-3 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto pr-0.5">
                    {/* Windowed A0-A15 */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                                Windowed A0–A15
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                WB={cpu.windowBase}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {Array.from({ length: 16 }, (_, i) => {
                                const val = getLogicalReg(cpu, i);
                                const changed = cpu.lastChangedReg === i;
                                return (
                                    <div
                                        key={i}
                                        className={`px-2 py-1 rounded-lg border flex items-center justify-between transition ${
                                            changed
                                                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                                : 'bg-slate-950/90 border-slate-800 text-slate-300'
                                        }`}
                                    >
                                        <span className="text-slate-500">
                                            a{i}
                                            <span className="text-[9px] text-slate-600 ml-0.5">
                                                {i < 2 ? `/${ABI_HINTS[i]}` : ''}
                                            </span>
                                        </span>
                                        <span className={val !== 0 ? 'text-sky-300 font-semibold' : 'text-slate-600'}>
                                            {hex8(val)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Special Registers */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Special Registers</span>
                            <span className={cpu.halted ? 'text-amber-300' : 'text-emerald-300'}>
                                {cpu.halted ? 'BREAK' : 'ACTIVE'}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {[
                                ['LCOUNT', String(cpu.lcount)],
                                ['SAR', String(cpu.sar)],
                                ['LBEG', `0x${hex8(cpu.lbeg)}`],
                                ['LEND', `0x${hex8(cpu.lend)}`],
                                ['CCOUNT', String(cpu.ccount)],
                                ['WINBASE', String(cpu.windowBase)]
                            ].map(([k, v]) => (
                                <div key={k} className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-500">{k}</span>
                                    <span className="text-cyan-300 font-semibold truncate ml-1">{v}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Right: Peripherals & DRAM */}
                <section className="lg:col-span-4 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button
                            type="button"
                            onClick={() => setRightTab('periph')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'periph' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            GPIO, PWM &amp; UART0
                        </button>
                        <button
                            type="button"
                            onClick={() => setRightTab('dram')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'dram' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            DRAM (0x3FFB0000)
                        </button>
                    </div>

                    {rightTab === 'periph' ? (
                        <div className="space-y-3">
                            {/* GPIO Output Matrix (16 LEDs) */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>GPIO_OUT (0x3FF44004)</span>
                                    <span className="text-cyan-300">0x{(cpu.gpioOut & 0xffff).toString(16).toUpperCase().padStart(4, '0')}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {Array.from({ length: 16 }, (_, bit) => {
                                        const on = ((cpu.gpioOut >>> bit) & 1) === 1;
                                        return (
                                            <div key={bit} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                                                <span className={`w-3 h-3 rounded-full transition ${on ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]' : 'bg-slate-800'}`} />
                                                <span className="text-[9px] font-mono text-slate-500">IO{bit}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* LEDC PWM Duty */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>LEDC PWM Duty (0x3FF59008)</span>
                                    <span className="text-amber-300">{cpu.ledcDuty} / 255 ({pwmPct}%)</span>
                                </div>
                                <div className="h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-cyan-500 to-amber-400 transition-all duration-150"
                                        style={{ width: `${pwmPct}%` }}
                                    />
                                </div>
                            </div>

                            {/* GPIO Input Switches */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>GPIO_IN Switches (0x3FF4403C)</span>
                                    <span className="text-slate-500">0x{hex2(cpu.gpioIn)}</span>
                                </div>
                                <div className="grid grid-cols-8 gap-1">
                                    {Array.from({ length: 8 }, (_, bit) => {
                                        const high = ((cpu.gpioIn >>> bit) & 1) === 1;
                                        return (
                                            <button
                                                key={bit}
                                                type="button"
                                                onClick={() => toggleGpioIn(bit)}
                                                className={`py-1.5 rounded-lg font-mono text-[10px] font-bold border transition ${
                                                    high
                                                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                                        : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                                                }`}
                                            >
                                                IN{bit}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* UART0 Serial Console */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span className="flex items-center gap-1.5">
                                        <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                                        UART0 Serial Monitor (0x3FF40000)
                                    </span>
                                    <span className="text-slate-500">115200 baud</span>
                                </div>
                                <pre className="min-h-[56px] max-h-28 overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-2.5 font-mono text-xs text-emerald-300 whitespace-pre-wrap">
                                    {cpu.uartOutput || 'Waiting for UART0_TX output...'}
                                </pre>
                            </div>

                            {/* Windowed Call Stack */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>Windowed Call Stack</span>
                                    <span className="text-cyan-400">{cpu.callStack.length} frame{cpu.callStack.length === 1 ? '' : 's'}</span>
                                </div>
                                {cpu.callStack.length === 0 ? (
                                    <p className="text-xs text-slate-500 italic">Top-level execution (WINDOWBASE = {cpu.windowBase})</p>
                                ) : (
                                    <div className="space-y-1 font-mono text-[11px]">
                                        {cpu.callStack.map((f, idx) => (
                                            <div key={idx} className="px-2 py-1 rounded bg-slate-950 border border-slate-800 flex items-center justify-between">
                                                <span className="text-cyan-300">{f.label}</span>
                                                <span className="text-slate-500">shift +{f.windowShift * 4} · from 0x{hex8(f.callerPc)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                DRAM Inspector (0x3FFB0000 – 0x3FFB007F)
                            </div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const off = row * 8;
                                    const addr = (ESP32_DRAM_BASE + off) >>> 0;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-20 shrink-0">0x{hex8(addr)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const byteOff = off + col;
                                                    const val = cpu.dram[byteOff];
                                                    const changed = cpu.lastChangedDram === byteOff;
                                                    return (
                                                        <span
                                                            key={col}
                                                            className={`px-1 py-0.5 rounded text-center ${
                                                                changed
                                                                    ? 'bg-cyan-500/30 text-cyan-200 font-bold'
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
                title="Xtensa LX6 ISA Reference"
                subtitle="ESP32 32-bit windowed RISC instruction set"
                items={ESP32_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-cyan-500/40 text-xs font-medium text-cyan-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
