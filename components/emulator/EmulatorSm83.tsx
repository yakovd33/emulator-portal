'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, BookOpen, Cpu, FastForward, Gamepad2, Gauge, Pause, Play,
    RotateCcw, StepBack, StepForward
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import IsaDrawer, { type IsaGuideItem } from './IsaDrawer';
import {
    assembleSm83,
    cloneSm83State,
    createInitialSm83State,
    ISA_SM83,
    packFlags,
    PRESETS_SM83,
    SM83_IO,
    stepSm83,
    type Sm83Flags,
    type Sm83Joypad,
    type Sm83State
} from '../../lib/emulators/sm83';

const OP_RE_SM83 = /^(?:LD|LDI|LDD|LDH|ADD|ADC|SUB|SBC|AND|OR|XOR|CP|INC|DEC|DAA|CPL|CCF|SCF|RLCA|RRCA|RLA|RRA|RLC|RRC|RL|RR|SLA|SRA|SRL|SWAP|BIT|SET|RES|JP|JR|CALL|RET|RETI|RST|PUSH|POP|DI|EI|NOP|HALT|STOP)$/i;
const REG_RE_SM83 = /^(?:AF|BC|DE|HL|SP|PC|A|B|C|D|E|H|L|NZ|NC)$/i;
const DIR_RE_SM83 = /^(?:\.?ORG|\.?DB|\.?DW|DEFB|DEFW|\.?EQU)$/i;

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

const PRESET_LIST = Object.entries(PRESETS_SM83).map(([key, p]) => ({ key, label: p.label }));
const KEY_BUTTONS: Record<string, keyof Sm83Joypad> = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    KeyZ: 'a', KeyX: 'b', Enter: 'start', ShiftLeft: 'select', ShiftRight: 'select'
};
const SNAKE_DIRECTIONS = { right: 0, down: 1, left: 2, up: 3 } as const;
const SNAKE_OPPOSITE = [2, 3, 0, 1];

const SM83_ISA_GUIDE: IsaGuideItem[] = ISA_SM83.map(item => ({
    mnemonic: item.mnemonic.split(' ')[0],
    syntax: item.mnemonic,
    category: item.category,
    flags: item.flags,
    cycles: item.category === 'Branch' ? '8–24' : item.category === 'Load' ? '4–16' : '4–8',
    summary: item.desc,
    example: item.mnemonic
}));

// Classic Game Boy DMG 4-shade green palette
const DMG_PALETTE: [number, number, number][] = [
    [224, 248, 208], // Shade 0 (Lightest)
    [136, 192, 112], // Shade 1
    [52, 104, 86],   // Shade 2
    [8, 24, 32]      // Shade 3 (Darkest)
];

function GameBoyScreen({ memory, result, paused }: { memory: Uint8Array; result: 'win' | 'hit' | 'gameover' | null; paused: boolean }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const img = ctx.createImageData(160, 144);
        const lcdc = memory[SM83_IO.LCDC];
        const bgp = memory[SM83_IO.BGP];
        const obp0 = memory[SM83_IO.OBP0];
        const scx = memory[SM83_IO.SCX];
        const scy = memory[SM83_IO.SCY];
        const lcdOn = (lcdc & 0x80) !== 0;
        const bgOn = (lcdc & 0x01) !== 0;
        const objOn = (lcdc & 0x02) !== 0;

        // Fill background
        for (let y = 0; y < 144; y++) {
            for (let x = 0; x < 160; x++) {
                let shadeIdx = 0;
                if (lcdOn && bgOn) {
                    const mx = (x + scx) & 0xff;
                    const my = (y + scy) & 0xff;
                    const tileCol = mx >> 3;
                    const tileRow = my >> 3;
                    const tileNum = memory[0x9800 + tileRow * 32 + tileCol];
                    const rowInTile = my & 7;
                    const bit = 7 - (mx & 7);
                    const tileAddr = 0x8000 + tileNum * 16 + rowInTile * 2;
                    const lo = (memory[tileAddr] >> bit) & 1;
                    const hi = (memory[tileAddr + 1] >> bit) & 1;
                    const colorId = (hi << 1) | lo;
                    shadeIdx = (bgp >> (colorId * 2)) & 3;
                }
                const [r, g, b] = DMG_PALETTE[shadeIdx];
                const idx = (y * 160 + x) * 4;
                img.data[idx] = r;
                img.data[idx + 1] = g;
                img.data[idx + 2] = b;
                img.data[idx + 3] = 255;
            }
        }

        // Overlay OAM sprites ($FE00..$FE9F)
        if (lcdOn && objOn) {
            for (let i = 0; i < 40; i++) {
                const base = 0xfe00 + i * 4;
                const sy = memory[base] - 16;
                const sx = memory[base + 1] - 8;
                const tileNum = memory[base + 2];
                if (memory[base] === 0 && memory[base + 1] === 0) continue;
                for (let row = 0; row < 8; row++) {
                    const py = sy + row;
                    if (py < 0 || py >= 144) continue;
                    const tileAddr = 0x8000 + tileNum * 16 + row * 2;
                    const b0 = memory[tileAddr];
                    const b1 = memory[tileAddr + 1];
                    for (let col = 0; col < 8; col++) {
                        const px = sx + col;
                        if (px < 0 || px >= 160) continue;
                        const bit = 7 - col;
                        const colorId = (((b1 >> bit) & 1) << 1) | ((b0 >> bit) & 1);
                        if (colorId === 0) continue; // Transparent for sprites
                        const shadeIdx = (obp0 >> (colorId * 2)) & 3;
                        const [r, g, b] = DMG_PALETTE[shadeIdx];
                        const idx = (py * 160 + px) * 4;
                        img.data[idx] = r;
                        img.data[idx + 1] = g;
                        img.data[idx + 2] = b;
                        img.data[idx + 3] = 255;
                    }
                }
            }
        }

        ctx.putImageData(img, 0, 0);
    }, [memory]);

    return (
        <div className="relative rounded-xl bg-[#1a2218] border-2 border-[#364430] p-2.5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between text-[10px] font-mono text-emerald-300/70 mb-1.5 px-1">
                <span>DOT MATRIX 160×144</span>
                <span>DMG-01 PPU</span>
            </div>
            <canvas
                ref={canvasRef}
                width={160}
                height={144}
                className="w-full max-w-[320px] aspect-[160/144] rounded-md border border-slate-800"
                style={{ imageRendering: 'pixelated' }}
            />
            {result && (
                <div role="status" className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="rounded-lg border-2 border-[#364430] bg-[#e0f8d0] px-5 py-3 text-center font-mono text-[#081820] shadow-lg">
                        <div className="text-lg font-bold">{result === 'win' ? 'YOU WIN!' : result === 'gameover' ? 'GAME OVER' : 'HIT!'}</div>
                        <div className="text-xs">Press Reset to play again</div>
                    </div>
                </div>
            )}
            {paused && !result && (
                <div role="status" className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="rounded-lg border-2 border-[#364430] bg-[#e0f8d0] px-5 py-3 text-center font-mono text-[#081820] shadow-lg">
                        <div className="text-lg font-bold">PAUSED</div>
                        <div className="text-xs">Press Start to resume</div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function EmulatorSm83() {
    const [selectedPreset, setSelectedPreset] = useState('snake');
    const [code, setCode] = useState(PRESETS_SM83.snake.code);
    const assembled = useMemo(() => assembleSm83(code), [code]);

    const [cpu, setCpu] = useState<Sm83State>(() => createInitialSm83State(assembleSm83(PRESETS_SM83.snake.code)));
    const [history, setHistory] = useState<Sm83State[]>([]);
    const [running, setRunning] = useState(false);
    const [speedHz, setSpeedHz] = useState(3000);
    const [rightTab, setRightTab] = useState<'ppu' | 'mem'>('ppu');
    const [memBase, setMemBase] = useState(0x8000);
    const [isaOpen, setIsaOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const heldKeys = useRef(new Set<string>());
    const toggledButtons = useRef(new Set<keyof Sm83Joypad>());
    const bufferedSnakeDirection = useRef<number | null>(null);
    const currentSnakeDirection = useRef(0);

    const applyJoypad = useCallback((state: Sm83State) => {
        const joypad = { ...state.joypad };
        const bufferedButton = selectedPreset === 'snake'
            ? Object.entries(SNAKE_DIRECTIONS).find(([, direction]) => direction === bufferedSnakeDirection.current)?.[0] as keyof Sm83Joypad | undefined
            : undefined;
        for (const button of Object.keys(joypad) as (keyof Sm83Joypad)[]) {
            joypad[button] = toggledButtons.current.has(button) ||
                button === bufferedButton ||
                Array.from(heldKeys.current).some(code => KEY_BUTTONS[code] === button);
        }
        return { ...state, joypad };
    }, [selectedPreset]);

    useEffect(() => {
        const keyDown = (event: KeyboardEvent) => {
            const target = event.target;
            if (!KEY_BUTTONS[event.code] || event.ctrlKey || event.metaKey || event.altKey ||
                (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]')))) return;
            event.preventDefault();
            if (heldKeys.current.has(event.code)) return;
            heldKeys.current.add(event.code);
            const button = KEY_BUTTONS[event.code];
            const direction = SNAKE_DIRECTIONS[button as keyof typeof SNAKE_DIRECTIONS];
            if (selectedPreset === 'snake' && direction !== undefined && SNAKE_OPPOSITE[currentSnakeDirection.current] !== direction) {
                bufferedSnakeDirection.current = direction;
            }
            setCpu(applyJoypad);
        };
        const keyUp = (event: KeyboardEvent) => {
            if (!heldKeys.current.delete(event.code)) return;
            event.preventDefault();
            setCpu(applyJoypad);
        };
        const releaseKeys = () => {
            heldKeys.current.clear();
            setCpu(applyJoypad);
        };
        window.addEventListener('keydown', keyDown);
        window.addEventListener('keyup', keyUp);
        window.addEventListener('blur', releaseKeys);
        return () => {
            window.removeEventListener('keydown', keyDown);
            window.removeEventListener('keyup', keyUp);
            window.removeEventListener('blur', releaseKeys);
        };
    }, [applyJoypad, selectedPreset]);

    const showToast = useCallback((msg: string) => setToast(msg), []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    useEffect(() => {
        setRunning(false);
        setHistory([]);
        bufferedSnakeDirection.current = null;
        currentSnakeDirection.current = 0;
        setCpu(applyJoypad(createInitialSm83State(assembled)));
    }, [assembled, applyJoypad]);

    const handleStep = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before stepping.');
            return;
        }
        setCpu(prev => {
            if (prev.halted) return prev;
            setHistory(h => [...h.slice(-199), cloneSm83State(prev)]);
            return stepSm83(prev);
        });
    }, [assembled.ok, showToast]);

    const handleStepBack = useCallback(() => {
        setRunning(false);
        setHistory(h => {
            if (h.length === 0) return h;
            const last = h[h.length - 1];
            setCpu(applyJoypad(last));
            return h.slice(0, -1);
        });
    }, [applyJoypad]);

    const handleReset = useCallback(() => {
        setRunning(false);
        setHistory([]);
        bufferedSnakeDirection.current = null;
        currentSnakeDirection.current = 0;
        setCpu(applyJoypad(createInitialSm83State(assembled)));
        showToast('Game Boy SM83 reset.');
    }, [assembled, applyJoypad, showToast]);

    const handleToggleRun = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        if (cpu.halted) {
            bufferedSnakeDirection.current = null;
            currentSnakeDirection.current = 0;
            setHistory([]);
            setCpu(applyJoypad(createInitialSm83State(assembled)));
            setRunning(true);
            return;
        }
        setRunning(r => !r);
    }, [assembled, applyJoypad, cpu.halted, showToast]);

    const handleRunInstant = useCallback(() => {
        if (!assembled.ok) {
            showToast('Fix assembly errors before running.');
            return;
        }
        setRunning(false);
        setCpu(prev => {
            let cur = prev.halted ? applyJoypad(createInitialSm83State(assembled)) : prev;
            for (let i = 0; i < 10000 && !cur.halted; i++) {
                cur = stepSm83(cur);
            }
            return cur;
        });
    }, [assembled, applyJoypad, showToast]);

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
                    cur = stepSm83(cur);
                }
                currentSnakeDirection.current = cur.memory[0xc001];
                if (bufferedSnakeDirection.current === currentSnakeDirection.current) {
                    bufferedSnakeDirection.current = null;
                    cur = applyJoypad(cur);
                }
                if (cur.halted) setRunning(false);
                return cur;
            });
        }, intervalMs);
        return () => clearInterval(id);
    }, [applyJoypad, running, speedHz]);

    const handleSelectPreset = (key: string) => {
        const preset = PRESETS_SM83[key];
        if (!preset) return;
        bufferedSnakeDirection.current = null;
        currentSnakeDirection.current = 0;
        setSelectedPreset(key);
        setCode(preset.code);
        if (key === 'gem_hunt' || key === 'meteor_dodge' || key === 'snake') setSpeedHz(3000);
        showToast(`Loaded "${preset.label}"`);
    };

    const toggleFlag = (key: keyof Sm83Flags) => {
        setCpu(prev => {
            const next = cloneSm83State(prev);
            next.flags[key] = !next.flags[key];
            return next;
        });
    };

    const toggleButton = (key: keyof Sm83Joypad) => {
        if (selectedPreset === 'snake' && key in SNAKE_DIRECTIONS) {
            const direction = SNAKE_DIRECTIONS[key as keyof typeof SNAKE_DIRECTIONS];
            if (SNAKE_OPPOSITE[currentSnakeDirection.current] !== direction) {
                bufferedSnakeDirection.current = direction;
                setCpu(applyJoypad);
            }
            return;
        }
        if (toggledButtons.current.has(key)) toggledButtons.current.delete(key);
        else toggledButtons.current.add(key);
        setCpu(applyJoypad);
    };

    const currentInst = assembled.addrToInst[cpu.PC] ?? null;
    const activeLine = currentInst ? currentInst.line : null;

    const afVal = (cpu.A << 8) | packFlags(cpu.flags);
    const bcVal = (cpu.B << 8) | cpu.C;
    const deVal = (cpu.D << 8) | cpu.E;
    const hlVal = (cpu.H << 8) | cpu.L;

    // Active OAM entries (non-zero Y or X)
    const oamSprites = [];
    for (let i = 0; i < 40; i++) {
        const base = 0xfe00 + i * 4;
        const y = cpu.memory[base];
        const x = cpu.memory[base + 1];
        const tile = cpu.memory[base + 2];
        const attr = cpu.memory[base + 3];
        if (y !== 0 || x !== 0 || tile !== 0) {
            oamSprites.push({ index: i, y, x, tile, attr });
        }
    }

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
                        <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
                            <Gamepad2 className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">Game Boy / Sharp SM83 Studio</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                    8-Bit DMG
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                AF/BC/DE/HL pairs · 160×144 2bpp PPU · OAM Sprites · Joypad &amp; HRAM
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
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                    >
                        {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{running ? 'Pause' : 'Run'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStep}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                        title="Step one instruction"
                    >
                        <StepForward className="w-3.5 h-3.5 text-sky-400" />
                        <span>Step</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleStepBack}
                        disabled={history.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium transition"
                        title="Step backward"
                    >
                        <StepBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={handleRunInstant}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                        title="Run to HALT"
                    >
                        <FastForward className="w-3.5 h-3.5 text-indigo-400" />
                        <span className="hidden md:inline">Instant</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                        aria-label="Reset CPU and restart the game"
                        title="Reset CPU and restart game"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                    </button>

                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        <Gauge className="w-3.5 h-3.5 text-slate-500" />
                        <input
                            type="range"
                            min={1}
                            max={4000}
                            value={speedHz}
                            onChange={e => setSpeedHz(Number(e.target.value))}
                            className="w-16 accent-emerald-500"
                            aria-label="Execution speed"
                        />
                        <span className="w-16 text-right">{speedHz} inst/s</span>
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
                        langLabel="SM83 ASM"
                        cycles={cpu.cycles}
                        totalBytes={assembled.totalBytes}
                        instCount={assembled.instructions.length}
                        pcLabel="PC"
                        pcValue={`$${hex4(cpu.PC)}`}
                        presets={PRESET_LIST}
                        selectedPreset={selectedPreset}
                        onSelectPreset={handleSelectPreset}
                        regPattern={REG_RE_SM83}
                        opcodePattern={OP_RE_SM83}
                        directivePattern={DIR_RE_SM83}
                        className="w-full flex-1 flex flex-col min-h-0 bg-[#0b1120]"
                    />
                </section>

                {/* Middle: Registers, Flags & I/O */}
                <section className="lg:col-span-3 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto pr-0.5">
                    {/* Register Pairs */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                                SM83 Registers
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${cpu.halted ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                {cpu.halted ? 'HALTED' : 'READY'}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                            {[
                                { pair: 'AF', hi: 'A', lo: 'F', hv: cpu.A, lv: packFlags(cpu.flags), full: afVal },
                                { pair: 'BC', hi: 'B', lo: 'C', hv: cpu.B, lv: cpu.C, full: bcVal },
                                { pair: 'DE', hi: 'D', lo: 'E', hv: cpu.D, lv: cpu.E, full: deVal },
                                { pair: 'HL', hi: 'H', lo: 'L', hv: cpu.H, lv: cpu.L, full: hlVal }
                            ].map(r => (
                                <div
                                    key={r.pair}
                                    className={`rounded-lg p-2 border transition ${
                                        cpu.lastChangedReg === r.pair
                                            ? 'bg-emerald-500/15 border-emerald-500/50'
                                            : 'bg-slate-950/90 border-slate-800'
                                    }`}
                                >
                                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                                        <span className="font-bold text-slate-300">{r.pair}</span>
                                        <span>${hex4(r.full)}</span>
                                    </div>
                                    <div className="mt-1 flex items-center justify-between text-[11px]">
                                        <span className="text-sky-300">{r.hi}:${hex2(r.hv)}</span>
                                        <span className="text-indigo-300">{r.lo}:${hex2(r.lv)}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                            <div className={`rounded-lg p-2 border ${cpu.lastChangedReg === 'SP' ? 'bg-emerald-500/15 border-emerald-500/50' : 'bg-slate-950/90 border-slate-800'}`}>
                                <div className="text-[10px] text-slate-400">SP (Stack)</div>
                                <div className="text-amber-300 font-bold">${hex4(cpu.SP)}</div>
                            </div>
                            <div className="rounded-lg p-2 border bg-slate-950/90 border-slate-800">
                                <div className="text-[10px] text-slate-400">PC (Program)</div>
                                <div className="text-sky-300 font-bold">${hex4(cpu.PC)}</div>
                            </div>
                        </div>
                    </div>

                    {/* Clickable Flags */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Flags Register (F)</span>
                            <span className="text-slate-500">IME: {cpu.ime ? 'ON' : 'OFF'}</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                            {(['Z', 'N', 'H', 'C'] as const).map(f => (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => toggleFlag(f)}
                                    className={`py-2 rounded-lg font-mono text-xs font-bold border transition ${
                                        cpu.flags[f]
                                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                            : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                                    }`}
                                >
                                    <div>{f}</div>
                                    <div className="text-[10px] opacity-80">{cpu.flags[f] ? '1' : '0'}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Hardware I/O Registers */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Hardware I/O ($FF00–$FF47)</div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {[
                                ['LCDC $FF40', cpu.memory[SM83_IO.LCDC]],
                                ['BGP  $FF47', cpu.memory[SM83_IO.BGP]],
                                ['LY   $FF44', cpu.memory[SM83_IO.LY]],
                                ['DIV  $FF04', cpu.memory[SM83_IO.DIV]],
                                ['TIMA $FF05', cpu.memory[SM83_IO.TIMA]],
                                ['TAC  $FF07', cpu.memory[SM83_IO.TAC]]
                            ].map(([label, val]) => (
                                <div key={label as string} className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-500">{label}</span>
                                    <span className="text-sky-300 font-semibold">${hex2(val as number)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Right: PPU Screen / Joypad / OAM OR 64KB Memory */}
                <section className="lg:col-span-4 flex flex-col gap-3 lg:min-h-0 lg:h-full overflow-y-auto">
                    <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 p-1 rounded-xl shrink-0">
                        <button
                            type="button"
                            onClick={() => setRightTab('ppu')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'ppu' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            LCD, Joypad &amp; OAM
                        </button>
                        <button
                            type="button"
                            onClick={() => setRightTab('mem')}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                                rightTab === 'mem' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            64KB Memory Map
                        </button>
                    </div>

                    {rightTab === 'ppu' ? (
                        <div className="space-y-3">
                            <GameBoyScreen
                                memory={cpu.memory}
                                result={cpu.halted && ['gem_hunt', 'meteor_dodge', 'snake'].includes(selectedPreset) && code === PRESETS_SM83[selectedPreset].code
                                    ? cpu.memory[0xc001] === 0x57 ? 'win' : cpu.memory[0xc001] === 0x58 ? selectedPreset === 'snake' ? 'gameover' : 'hit' : null
                                    : null}
                                paused={selectedPreset === 'snake' && code === PRESETS_SM83.snake.code && cpu.memory[0xc006] === 1 && !cpu.halted}
                            />

                            {/* Interactive Joypad */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>Joypad Input ($FF00)</span>
                                    <span className="text-slate-500">Click a direction to queue a turn</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                                    {(
                                        [
                                            ['up', '↑ UP'], ['down', '↓ DN'], ['left', '← LT'], ['right', '→ RT'],
                                            ['a', 'A'], ['b', 'B'], ['select', 'SEL'], ['start', 'STRT']
                                        ] as [keyof Sm83Joypad, string][]
                                    ).map(([key, label]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => toggleButton(key)}
                                            aria-pressed={cpu.joypad[key]}
                                            className={`py-1.5 rounded-lg font-bold border transition ${
                                                cpu.joypad[key]
                                                    ? 'bg-rose-500/25 border-rose-500/60 text-rose-200'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <p className="text-xs text-slate-400">Arrows / WASD: D-pad · Z: A · X: B · Enter: Start · Shift: Select. Direction taps are buffered until the next move; keyboard controls are disabled while editing.</p>
                                <p className="text-xs text-slate-400">
                                    {selectedPreset === 'snake'
                                        ? 'Snake: steer with the D-pad (turns are buffered; reversing is blocked), eat food to grow and score, avoid walls and your tail, and press Start to pause. Get 10 food to win; Reset to restart.'
                                        : 'Choose a Play preset and press Run. Collect or dodge five to win; Reset to play again.'}
                                </p>
                            </div>

                            {/* OAM Sprite Inspector */}
                            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                                    <span>OAM Sprite Table ($FE00)</span>
                                    <span className="text-emerald-400">{oamSprites.length} active</span>
                                </div>
                                {oamSprites.length === 0 ? (
                                    <p className="text-xs text-slate-500 italic">No active sprites in OAM. Try the OAM Sprite Table preset.</p>
                                ) : (
                                    <div className="space-y-1 font-mono text-[11px] max-h-36 overflow-y-auto">
                                        {oamSprites.slice(0, 12).map(sp => (
                                            <div key={sp.index} className="px-2 py-1 rounded bg-slate-950 border border-slate-800 flex items-center justify-between">
                                                <span className="text-slate-400">OBJ#{sp.index}</span>
                                                <span className="text-sky-300">X:{sp.x} Y:{sp.y}</span>
                                                <span className="text-emerald-300">Tile:${hex2(sp.tile)}</span>
                                                <span className="text-slate-500">Attr:${hex2(sp.attr)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
                            <div className="flex flex-wrap gap-1">
                                {[
                                    ['ROM $0100', 0x0100],
                                    ['VRAM $8000', 0x8000],
                                    ['BG $9800', 0x9800],
                                    ['WRAM $C000', 0xc000],
                                    ['OAM $FE00', 0xfe00],
                                    ['HRAM $FF80', 0xff80]
                                ].map(([lbl, addr]) => (
                                    <button
                                        key={lbl as string}
                                        type="button"
                                        onClick={() => setMemBase(addr as number)}
                                        className={`px-2 py-1 rounded-md text-[10px] font-mono border transition ${
                                            memBase === addr
                                                ? 'bg-emerald-600 text-white border-emerald-500'
                                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                                        }`}
                                    >
                                        {lbl}
                                    </button>
                                ))}
                            </div>
                            <div className="font-mono text-[11px] space-y-1 overflow-x-auto">
                                {Array.from({ length: 16 }, (_, row) => {
                                    const rowAddr = (memBase + row * 8) & 0xffff;
                                    return (
                                        <div key={row} className="flex items-center gap-1.5">
                                            <span className="text-slate-500 w-11 shrink-0">${hex4(rowAddr)}</span>
                                            <div className="grid grid-cols-8 gap-1 flex-1">
                                                {Array.from({ length: 8 }, (_, col) => {
                                                    const a = (rowAddr + col) & 0xffff;
                                                    const val = cpu.memory[a];
                                                    const changed = cpu.lastChangedMem === a;
                                                    return (
                                                        <span
                                                            key={col}
                                                            className={`px-1 py-0.5 rounded text-center ${
                                                                changed
                                                                    ? 'bg-emerald-500/30 text-emerald-200 font-bold'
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
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <span>Serial debug output ($FF01/$FF02)</span>
                            <button type="button" className="text-emerald-400 hover:text-emerald-300" onClick={() => setCpu(prev => ({ ...prev, serialOutput: '' }))}>Clear</button>
                        </div>
                        <pre aria-label="Serial debug output" className="min-h-12 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-950 p-2 text-xs text-emerald-300">{cpu.serialOutput || 'No serial output yet.'}</pre>
                        <p className="text-xs text-slate-500">Write a byte to SB ($FF01), then $81 to SC ($FF02). Internal-clock transfers complete immediately; no link cable is emulated. Last 4096 characters retained. Demo result: W = win, X = collision.</p>
                    </div>
                </section>
            </main>

            <IsaDrawer
                open={isaOpen}
                onClose={() => setIsaOpen(false)}
                title="Sharp SM83 ISA Reference"
                subtitle="Game Boy DMG 8-bit instruction set"
                items={SM83_ISA_GUIDE}
            />

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-emerald-500/40 text-xs font-medium text-emerald-200 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
