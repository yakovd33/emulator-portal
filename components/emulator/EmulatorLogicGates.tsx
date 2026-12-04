'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, Clock, Cpu, Pause, Play, Plus, RotateCcw, Trash2, Zap
} from 'lucide-react';
import {
    evaluateCircuit,
    generateTruthTable,
    getPortLabels,
    PRESETS_LOGIC,
    pulseClock,
    type GateType,
    type LogicCircuit,
    type LogicNode
} from '../../lib/emulators/logicGates';

const NODE_W = 104;
const NODE_H = 56;

const PALETTE_GATES: Array<{ type: GateType; label: string; color: string }> = [
    { type: 'INPUT', label: 'INPUT', color: 'border-emerald-500/40 text-emerald-300' },
    { type: 'CLOCK', label: 'CLOCK', color: 'border-amber-500/40 text-amber-300' },
    { type: 'AND', label: 'AND', color: 'border-sky-500/40 text-sky-300' },
    { type: 'OR', label: 'OR', color: 'border-sky-500/40 text-sky-300' },
    { type: 'XOR', label: 'XOR', color: 'border-indigo-500/40 text-indigo-300' },
    { type: 'NAND', label: 'NAND', color: 'border-cyan-500/40 text-cyan-300' },
    { type: 'NOR', label: 'NOR', color: 'border-cyan-500/40 text-cyan-300' },
    { type: 'NOT', label: 'NOT', color: 'border-purple-500/40 text-purple-300' },
    { type: 'MUX', label: 'MUX 2:1', color: 'border-fuchsia-500/40 text-fuchsia-300' },
    { type: 'DFF', label: 'D-FF', color: 'border-amber-500/40 text-amber-300' },
    { type: 'OUTPUT', label: 'LED OUT', color: 'border-rose-500/40 text-rose-300' }
];

function getInputPinPos(node: LogicNode, port: number, totalPorts: number) {
    const spacing = NODE_H / (totalPorts + 1);
    return { x: node.x, y: node.y + spacing * (port + 1) };
}

function getOutputPinPos(node: LogicNode) {
    return { x: node.x + NODE_W, y: node.y + NODE_H / 2 };
}

export default function EmulatorLogicGates() {
    const [selectedPreset, setSelectedPreset] = useState('full_adder');
    const [circuit, setCircuit] = useState<LogicCircuit>(() => PRESETS_LOGIC.full_adder.circuit);
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
    const [wiringFrom, setWiringFrom] = useState<string | null>(null);
    const [autoClock, setAutoClock] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const svgRef = useRef<SVGSVGElement>(null);
    const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

    const showToast = useCallback((msg: string) => setToast(msg), []);

    useEffect(() => {
        if (!toast) return;
        const id = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(id);
    }, [toast]);

    useEffect(() => {
        if (!autoClock) return;
        const id = setInterval(() => {
            setCircuit(prev => pulseClock(prev));
        }, 800);
        return () => clearInterval(id);
    }, [autoClock]);

    const truthTable = useMemo(() => generateTruthTable(circuit), [circuit]);

    const currentInputVector = useMemo(() => {
        return circuit.nodes
            .filter(n => n.type === 'INPUT')
            .slice(0, 4)
            .map(n => n.value);
    }, [circuit.nodes]);

    const handleSelectPreset = (key: string) => {
        const p = PRESETS_LOGIC[key];
        if (!p) return;
        setAutoClock(false);
        setSelectedPreset(key);
        setCircuit(p.circuit);
        setSelectedNodeId(null);
        setWiringFrom(null);
        showToast(`Loaded "${p.label}"`);
    };

    const handleToggleInput = (id: string) => {
        setCircuit(prev =>
            evaluateCircuit({
                ...prev,
                nodes: prev.nodes.map(n => n.id === id ? { ...n, value: (n.value ^ 1) as 0 | 1 } : n)
            })
        );
    };

    const handleAddGate = (type: GateType) => {
        const id = `${type.toLowerCase()}_${Date.now().toString(36)}`;
        const count = circuit.nodes.filter(n => n.type === type).length + 1;
        const newNode: LogicNode = {
            id,
            type,
            label: `${type}${count}`,
            x: 120 + ((circuit.nodes.length * 37) % 440),
            y: 60 + ((circuit.nodes.length * 43) % 210),
            value: 0,
            ...(type === 'DFF' ? { q: 0 as const, prevClk: 0 as const } : {})
        };
        setCircuit(prev => evaluateCircuit({ ...prev, nodes: [...prev.nodes, newNode] }));
        setSelectedNodeId(id);
    };

    const handleDeleteSelected = () => {
        if (!selectedNodeId) return;
        setCircuit(prev =>
            evaluateCircuit({
                ...prev,
                nodes: prev.nodes.filter(n => n.id !== selectedNodeId),
                wires: prev.wires.filter(w => w.from !== selectedNodeId && w.to !== selectedNodeId)
            })
        );
        setSelectedNodeId(null);
        if (wiringFrom === selectedNodeId) setWiringFrom(null);
    };

    const handleConnectToPort = (toNodeId: string, toPort: number) => {
        if (!wiringFrom || wiringFrom === toNodeId) {
            setWiringFrom(null);
            return;
        }
        setCircuit(prev => {
            const filtered = prev.wires.filter(w => !(w.to === toNodeId && w.toPort === toPort));
            return evaluateCircuit({
                ...prev,
                wires: [...filtered, { id: `w_${Date.now().toString(36)}`, from: wiringFrom, to: toNodeId, toPort }]
            });
        });
        setWiringFrom(null);
    };

    const handlePointerDownNode = (e: React.PointerEvent, node: LogicNode) => {
        e.stopPropagation();
        setSelectedNodeId(node.id);
        const svg = svgRef.current;
        if (!svg) return;
        const rect = svg.getBoundingClientRect();
        const scaleX = 800 / rect.width;
        const scaleY = 360 / rect.height;
        dragRef.current = {
            id: node.id,
            offsetX: (e.clientX - rect.left) * scaleX - node.x,
            offsetY: (e.clientY - rect.top) * scaleY - node.y
        };
    };

    const handlePointerMoveSvg = (e: React.PointerEvent) => {
        if (!dragRef.current || !svgRef.current) return;
        const rect = svgRef.current.getBoundingClientRect();
        const scaleX = 800 / rect.width;
        const scaleY = 360 / rect.height;
        const nx = Math.max(10, Math.min(800 - NODE_W - 10, (e.clientX - rect.left) * scaleX - dragRef.current.offsetX));
        const ny = Math.max(10, Math.min(360 - NODE_H - 10, (e.clientY - rect.top) * scaleY - dragRef.current.offsetY));
        const dragId = dragRef.current.id;
        setCircuit(prev => ({
            ...prev,
            nodes: prev.nodes.map(n => n.id === dragId ? { ...n, x: Math.round(nx), y: Math.round(ny) } : n)
        }));
    };

    const handlePointerUpSvg = () => {
        dragRef.current = null;
    };

    const nodeMap = useMemo(() => {
        const m = new Map<string, LogicNode>();
        for (const n of circuit.nodes) m.set(n.id, n);
        return m;
    }, [circuit.nodes]);

    return (
        <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
            {/* Top Bar */}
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
                            <Cpu className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">Digital Logic Gate Sandbox</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                    Combinational &amp; Sequential
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">Drag Gates · Click Pins to Wire · Live Truth Table · Clock &amp; D-Flip-Flops</p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={selectedPreset}
                        onChange={e => handleSelectPreset(e.target.value)}
                        className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                        aria-label="Select preset logic circuit"
                    >
                        {Object.entries(PRESETS_LOGIC).map(([key, p]) => (
                            <option key={key} value={key}>{p.label}</option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => setCircuit(prev => pulseClock(prev))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold transition"
                    >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Pulse CLK ({circuit.clockCycles})</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setAutoClock(a => !a)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            autoClock
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                    >
                        {autoClock ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>Auto CLK</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => handleSelectPreset(selectedPreset)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                    </button>
                </div>
            </header>

            <main className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left/Main: Gate Palette + Interactive SVG Canvas */}
                <section className="lg:col-span-8 flex flex-col gap-3">
                    {/* Add Gate Palette */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">Add Gate:</span>
                            {PALETTE_GATES.map(g => (
                                <button
                                    key={g.type}
                                    type="button"
                                    onClick={() => handleAddGate(g.type)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border text-[11px] font-mono font-semibold transition ${g.color}`}
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>{g.label}</span>
                                </button>
                            ))}
                        </div>
                        {selectedNodeId && (
                            <button
                                type="button"
                                onClick={handleDeleteSelected}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold transition"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Selected</span>
                            </button>
                        )}
                    </div>

                    {/* Interactive Canvas */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden flex flex-col">
                        <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">
                                {wiringFrom
                                    ? 'Wiring mode: click a left-side input pin on another gate to connect (or click canvas to cancel).'
                                    : 'Drag gates to reposition · Click green INPUT switches to toggle 0/1 · Click right-side output dot to start a wire.'}
                            </span>
                            <span className="font-mono text-emerald-400 flex items-center gap-1">
                                <Zap className="w-3 h-3" />
                                {circuit.nodes.length} gates · {circuit.wires.length} wires
                            </span>
                        </div>
                        <div className="bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:18px_18px] bg-slate-950 p-2">
                            <svg
                                ref={svgRef}
                                viewBox="0 0 800 360"
                                className="w-full h-auto select-none touch-none"
                                onPointerMove={handlePointerMoveSvg}
                                onPointerUp={handlePointerUpSvg}
                                onClick={() => {
                                    setWiringFrom(null);
                                    setSelectedNodeId(null);
                                }}
                            >
                                {/* Wires */}
                                {circuit.wires.map(w => {
                                    const fromNode = nodeMap.get(w.from);
                                    const toNode = nodeMap.get(w.to);
                                    if (!fromNode || !toNode) return null;
                                    const p1 = getOutputPinPos(fromNode);
                                    const ports = getPortLabels(toNode.type);
                                    const p2 = getInputPinPos(toNode, w.toPort, Math.max(1, ports.length));
                                    const dx = Math.max(36, Math.abs(p2.x - p1.x) * 0.45);
                                    const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
                                    const high = fromNode.value === 1;
                                    return (
                                        <path
                                            key={w.id}
                                            d={d}
                                            fill="none"
                                            stroke={high ? '#34d399' : '#475569'}
                                            strokeWidth={high ? 3 : 2}
                                            strokeLinecap="round"
                                        />
                                    );
                                })}

                                {/* Nodes */}
                                {circuit.nodes.map(node => {
                                    const ports = getPortLabels(node.type);
                                    const isSelected = selectedNodeId === node.id;
                                    const high = node.value === 1;
                                    const isSource = node.type === 'INPUT' || node.type === 'CLOCK';
                                    const isOutput = node.type === 'OUTPUT';

                                    return (
                                        <g
                                            key={node.id}
                                            transform={`translate(${node.x}, ${node.y})`}
                                            onPointerDown={e => handlePointerDownNode(e, node)}
                                            className="cursor-grab active:cursor-grabbing"
                                        >
                                            <rect
                                                width={NODE_W}
                                                height={NODE_H}
                                                rx={10}
                                                fill={high && (isSource || isOutput) ? '#064e3b' : '#0f172a'}
                                                stroke={isSelected ? '#38bdf8' : high ? '#34d399' : '#334155'}
                                                strokeWidth={isSelected ? 2.5 : 1.5}
                                            />
                                            <text
                                                x={NODE_W / 2}
                                                y={22}
                                                textAnchor="middle"
                                                fill="#e2e8f0"
                                                fontSize={11}
                                                fontFamily="monospace"
                                                fontWeight="bold"
                                            >
                                                {node.type}
                                            </text>
                                            <text
                                                x={NODE_W / 2}
                                                y={40}
                                                textAnchor="middle"
                                                fill={high ? '#6ee7b7' : '#94a3b8'}
                                                fontSize={11}
                                                fontFamily="monospace"
                                            >
                                                {node.label} = {node.value}
                                            </text>

                                            {/* Toggle click overlay for INPUT */}
                                            {node.type === 'INPUT' && (
                                                <rect
                                                    x={8}
                                                    y={6}
                                                    width={NODE_W - 22}
                                                    height={NODE_H - 12}
                                                    rx={6}
                                                    fill="transparent"
                                                    className="cursor-pointer"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        handleToggleInput(node.id);
                                                    }}
                                                />
                                            )}

                                            {/* Input Pins */}
                                            {ports.map((portName, pIdx) => {
                                                const py = (NODE_H / (ports.length + 1)) * (pIdx + 1);
                                                return (
                                                    <g
                                                        key={pIdx}
                                                        onClick={e => {
                                                            e.stopPropagation();
                                                            handleConnectToPort(node.id, pIdx);
                                                        }}
                                                        className="cursor-pointer"
                                                    >
                                                        <circle
                                                            cx={0}
                                                            cy={py}
                                                            r={wiringFrom ? 6.5 : 5}
                                                            fill={wiringFrom ? '#38bdf8' : '#1e293b'}
                                                            stroke="#94a3b8"
                                                            strokeWidth={1.5}
                                                        />
                                                        <text x={8} y={py + 3} fill="#64748b" fontSize={8} fontFamily="monospace">
                                                            {portName}
                                                        </text>
                                                    </g>
                                                );
                                            })}

                                            {/* Output Pin */}
                                            {!isOutput && (
                                                <circle
                                                    cx={NODE_W}
                                                    cy={NODE_H / 2}
                                                    r={wiringFrom === node.id ? 7 : 5.5}
                                                    fill={high ? '#34d399' : '#334155'}
                                                    stroke={wiringFrom === node.id ? '#fbbf24' : '#e2e8f0'}
                                                    strokeWidth={1.5}
                                                    className="cursor-pointer"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        setWiringFrom(prev => prev === node.id ? null : node.id);
                                                    }}
                                                />
                                            )}
                                        </g>
                                    );
                                })}
                            </svg>
                        </div>
                    </div>
                </section>

                {/* Right: Live Truth Table & Quick Input Switches */}
                <section className="lg:col-span-4 space-y-4">
                    {/* Quick Input Switches */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
                            Interactive Switches &amp; Probes
                        </h2>
                        <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                                {circuit.nodes.filter(n => n.type === 'INPUT').map(inp => (
                                    <button
                                        key={inp.id}
                                        type="button"
                                        onClick={() => handleToggleInput(inp.id)}
                                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold border transition ${
                                            inp.value === 1
                                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                                        }`}
                                    >
                                        {inp.label}: {inp.value}
                                    </button>
                                ))}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                                {circuit.nodes.filter(n => n.type === 'OUTPUT').map(out => (
                                    <div
                                        key={out.id}
                                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold border flex items-center gap-2 ${
                                            out.value === 1
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                                : 'bg-slate-950 text-slate-500 border-slate-800'
                                        }`}
                                    >
                                        <span className={`w-2.5 h-2.5 rounded-full ${out.value === 1 ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-700'}`} />
                                        <span>{out.label} = {out.value}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Live Truth Table */}
                    <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                        <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                Live Truth Table
                            </h2>
                            <span className="text-[10px] font-mono text-slate-500">
                                {truthTable.inputLabels.length} in · {truthTable.outputLabels.length} out
                            </span>
                        </div>
                        {truthTable.inputLabels.length === 0 || truthTable.outputLabels.length === 0 ? (
                            <p className="text-xs text-slate-500 font-mono">
                                Add INPUT and OUTPUT nodes (or use Pulse CLK for sequential D-FF circuits) to view combinational truth table rows.
                            </p>
                        ) : (
                            <div className="overflow-x-auto rounded-lg border border-slate-800">
                                <table className="w-full text-center font-mono text-xs">
                                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                                        <tr>
                                            {truthTable.inputLabels.map((lbl, i) => (
                                                <th key={i} className="py-1.5 px-2 text-sky-300">{lbl}</th>
                                            ))}
                                            {truthTable.outputLabels.map((lbl, i) => (
                                                <th key={i} className="py-1.5 px-2 text-emerald-300 border-l border-slate-800">{lbl}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/70">
                                        {truthTable.rows.map((row, rIdx) => {
                                            const active = row.inputs.every((v, i) => v === currentInputVector[i]);
                                            return (
                                                <tr
                                                    key={rIdx}
                                                    className={active ? 'bg-emerald-500/15 text-emerald-200 font-bold' : 'bg-slate-950/60 text-slate-400'}
                                                >
                                                    {row.inputs.map((v, i) => (
                                                        <td key={i} className="py-1 px-2">{v}</td>
                                                    ))}
                                                    {row.outputs.map((v, i) => (
                                                        <td key={i} className={`py-1 px-2 border-l border-slate-800 ${v === 1 ? 'text-emerald-300' : ''}`}>
                                                            {v}
                                                        </td>
                                                    ))}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-100 shadow-xl">
                    {toast}
                </div>
            )}
        </div>
    );
}
