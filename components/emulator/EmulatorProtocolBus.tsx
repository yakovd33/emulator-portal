'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, Radio } from 'lucide-react';
import {
    analyzeI2c,
    analyzeSpi,
    analyzeUart,
    type FrameAnnotation,
    type I2cConfig,
    type ProtocolType,
    type SpiConfig,
    type UartConfig,
    type UartParity
} from '../../lib/emulators/protocolBus';

function buildWavePath(samples: (0 | 1)[], stepPx: number, yHigh: number, yLow: number): string {
    if (samples.length === 0) return '';
    let d = `M 0 ${samples[0] === 1 ? yHigh : yLow}`;
    for (let i = 0; i < samples.length; i++) {
        const y = samples[i] === 1 ? yHigh : yLow;
        const x1 = i * stepPx;
        const x2 = (i + 1) * stepPx;
        if (i > 0 && samples[i] !== samples[i - 1]) {
            d += ` L ${x1} ${y}`;
        }
        d += ` L ${x2} ${y}`;
    }
    return d;
}

function annotationFill(kind: FrameAnnotation['kind']): string {
    switch (kind) {
        case 'ctrl': return 'rgba(245, 158, 11, 0.16)';
        case 'addr': return 'rgba(139, 92, 246, 0.22)';
        case 'data': return 'rgba(56, 189, 248, 0.16)';
        case 'ack': return 'rgba(16, 185, 129, 0.20)';
        case 'nack': return 'rgba(244, 63, 94, 0.25)';
        case 'parity': return 'rgba(232, 121, 249, 0.20)';
        default: return 'rgba(51, 65, 85, 0.25)';
    }
}

export default function EmulatorProtocolBus() {
    const [protocol, setProtocol] = useState<ProtocolType>('I2C');

    const [uartCfg, setUartCfg] = useState<UartConfig>({
        baudRate: 115200,
        dataBits: 8,
        parity: 'even',
        stopBits: 1,
        payloadHex: '48 69 21'
    });

    const [spiCfg, setSpiCfg] = useState<SpiConfig>({
        mode: 0,
        clockKHz: 1000,
        bitOrder: 'MSB',
        mosiHex: '9F 00 00',
        misoHex: 'FF EF 40'
    });

    const [i2cCfg, setI2cCfg] = useState<I2cConfig>({
        clockKHz: 400,
        address7: 0x3c,
        isRead: false,
        nackByteIndex: -1,
        dataHex: '00 AF'
    });

    const analysis = useMemo(() => {
        if (protocol === 'UART') return analyzeUart(uartCfg);
        if (protocol === 'SPI') return analyzeSpi(spiCfg);
        return analyzeI2c(i2cCfg);
    }, [protocol, uartCfg, spiCfg, i2cCfg]);

    const stepPx = 18;
    const svgWidth = Math.max(680, analysis.totalSamples * stepPx + 24);
    const channelHeight = 62;
    const headerHeight = 30;
    const svgHeight = headerHeight + analysis.channels.length * channelHeight + 12;

    const loadQuickPreset = (p: ProtocolType, name: string) => {
        setProtocol(p);
        if (p === 'I2C' && name === 'oled') {
            setI2cCfg({ clockKHz: 400, address7: 0x3c, isRead: false, nackByteIndex: -1, dataHex: '00 AF' });
        } else if (p === 'I2C' && name === 'nack') {
            setI2cCfg({ clockKHz: 100, address7: 0x68, isRead: true, nackByteIndex: 2, dataHex: '3B 72' });
        } else if (p === 'SPI' && name === 'flash') {
            setSpiCfg({ mode: 0, clockKHz: 1000, bitOrder: 'MSB', mosiHex: '9F 00 00', misoHex: 'FF EF 40' });
        } else if (p === 'SPI' && name === 'mode3') {
            setSpiCfg({ mode: 3, clockKHz: 500, bitOrder: 'MSB', mosiHex: 'A5 3C', misoHex: '01 80' });
        } else if (p === 'UART' && name === 'ascii') {
            setUartCfg({ baudRate: 115200, dataBits: 8, parity: 'none', stopBits: 1, payloadHex: '4F 4B 0A' });
        }
    };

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
                        <div className="w-7 h-7 rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/35 flex items-center justify-center">
                            <Radio className="w-4 h-4 text-fuchsia-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold tracking-tight text-slate-100">UART / SPI / I2C Protocol Analyzer</h1>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30">
                                    Serial Bus Lab
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">UART Framing &amp; Parity · SPI Mode 0–3 (CPOL/CPHA) · I2C START/ACK/STOP</p>
                        </div>
                    </div>
                </div>

                {/* Protocol Tabs */}
                <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                    {(['UART', 'SPI', 'I2C'] as const).map(p => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setProtocol(p)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold font-mono transition ${
                                protocol === p
                                    ? 'bg-sky-600 text-white shadow'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            {p}
                        </button>
                    ))}
                </div>
            </header>

            <main className="flex-1 p-4 space-y-4 max-w-7xl w-full mx-auto">
                {/* Configuration + Timing Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Protocol Controls */}
                    <section className="lg:col-span-8 rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                                {protocol} Frame Generator
                            </h2>
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                                <button type="button" onClick={() => loadQuickPreset('I2C', 'oled')} className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300">
                                    SSD1306 OLED (I2C)
                                </button>
                                <button type="button" onClick={() => loadQuickPreset('I2C', 'nack')} className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300">
                                    MPU-6050 Read+NACK
                                </button>
                                <button type="button" onClick={() => loadQuickPreset('SPI', 'flash')} className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300">
                                    SPI Flash JEDEC ID
                                </button>
                                <button type="button" onClick={() => loadQuickPreset('UART', 'ascii')} className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300">
                                    UART &quot;OK\n&quot; 8N1
                                </button>
                            </div>
                        </div>

                        {protocol === 'UART' && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                                <label className="space-y-1">
                                    <span className="text-slate-400">Baud Rate</span>
                                    <select
                                        value={uartCfg.baudRate}
                                        onChange={e => setUartCfg(c => ({ ...c, baudRate: Number(e.target.value) }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        {[9600, 19200, 57600, 115200, 921600].map(b => (
                                            <option key={b} value={b}>{b}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Data Bits</span>
                                    <select
                                        value={uartCfg.dataBits}
                                        onChange={e => setUartCfg(c => ({ ...c, dataBits: Number(e.target.value) as 7 | 8 }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value={8}>8 bits</option>
                                        <option value={7}>7 bits</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Parity</span>
                                    <select
                                        value={uartCfg.parity}
                                        onChange={e => setUartCfg(c => ({ ...c, parity: e.target.value as UartParity }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value="none">None (N)</option>
                                        <option value="even">Even (E)</option>
                                        <option value="odd">Odd (O)</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Stop Bits</span>
                                    <select
                                        value={uartCfg.stopBits}
                                        onChange={e => setUartCfg(c => ({ ...c, stopBits: Number(e.target.value) as 1 | 2 }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value={1}>1 stop</option>
                                        <option value={2}>2 stop</option>
                                    </select>
                                </label>
                                <label className="space-y-1 col-span-2 sm:col-span-1">
                                    <span className="text-slate-400">Hex Bytes</span>
                                    <input
                                        type="text"
                                        value={uartCfg.payloadHex}
                                        onChange={e => setUartCfg(c => ({ ...c, payloadHex: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    />
                                </label>
                            </div>
                        )}

                        {protocol === 'SPI' && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                                <label className="space-y-1">
                                    <span className="text-slate-400">SPI Mode</span>
                                    <select
                                        value={spiCfg.mode}
                                        onChange={e => setSpiCfg(c => ({ ...c, mode: Number(e.target.value) as 0 | 1 | 2 | 3 }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value={0}>Mode 0 (0,0)</option>
                                        <option value={1}>Mode 1 (0,1)</option>
                                        <option value={2}>Mode 2 (1,0)</option>
                                        <option value={3}>Mode 3 (1,1)</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Bit Order</span>
                                    <select
                                        value={spiCfg.bitOrder}
                                        onChange={e => setSpiCfg(c => ({ ...c, bitOrder: e.target.value as 'MSB' | 'LSB' }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value="MSB">MSB First</option>
                                        <option value="LSB">LSB First</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">SCLK (kHz)</span>
                                    <input
                                        type="number"
                                        min={10}
                                        max={50000}
                                        value={spiCfg.clockKHz}
                                        onChange={e => setSpiCfg(c => ({ ...c, clockKHz: Number(e.target.value) || 100 }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    />
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">MOSI Hex</span>
                                    <input
                                        type="text"
                                        value={spiCfg.mosiHex}
                                        onChange={e => setSpiCfg(c => ({ ...c, mosiHex: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    />
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">MISO Hex</span>
                                    <input
                                        type="text"
                                        value={spiCfg.misoHex}
                                        onChange={e => setSpiCfg(c => ({ ...c, misoHex: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    />
                                </label>
                            </div>
                        )}

                        {protocol === 'I2C' && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                                <label className="space-y-1">
                                    <span className="text-slate-400">7-Bit Addr (Hex)</span>
                                    <input
                                        type="text"
                                        value={`0x${i2cCfg.address7.toString(16).toUpperCase().padStart(2, '0')}`}
                                        onChange={e => {
                                            const v = parseInt(e.target.value.replace(/^0x/i, ''), 16);
                                            if (!Number.isNaN(v)) setI2cCfg(c => ({ ...c, address7: v & 0x7f }));
                                        }}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    />
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Direction</span>
                                    <select
                                        value={i2cCfg.isRead ? 'R' : 'W'}
                                        onChange={e => setI2cCfg(c => ({ ...c, isRead: e.target.value === 'R' }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value="W">Write (0)</option>
                                        <option value="R">Read (1)</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">SCL Speed</span>
                                    <select
                                        value={i2cCfg.clockKHz}
                                        onChange={e => setI2cCfg(c => ({ ...c, clockKHz: Number(e.target.value) }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value={100}>100 kHz (Std)</option>
                                        <option value={400}>400 kHz (Fast)</option>
                                        <option value={1000}>1 MHz (Fast+)</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Inject NACK</span>
                                    <select
                                        value={i2cCfg.nackByteIndex}
                                        onChange={e => setI2cCfg(c => ({ ...c, nackByteIndex: Number(e.target.value) }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    >
                                        <option value={-1}>All ACK</option>
                                        <option value={0}>Addr NACK</option>
                                        <option value={1}>Byte 1 NACK</option>
                                        <option value={2}>Byte 2 NACK</option>
                                    </select>
                                </label>
                                <label className="space-y-1">
                                    <span className="text-slate-400">Data Hex</span>
                                    <input
                                        type="text"
                                        value={i2cCfg.dataHex}
                                        onChange={e => setI2cCfg(c => ({ ...c, dataHex: e.target.value }))}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-200"
                                    />
                                </label>
                            </div>
                        )}
                    </section>

                    {/* Timing Readout */}
                    <section className="lg:col-span-4 rounded-xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5 text-sky-400" />
                                Bus Timing
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">{analysis.packets.length} frames</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                            <div className="rounded-lg bg-slate-950 border border-slate-800 p-2">
                                <div className="text-[10px] text-slate-500">Bit Period</div>
                                <div className="text-sky-300 font-bold">{analysis.bitPeriodUs.toFixed(2)} µs</div>
                            </div>
                            <div className="rounded-lg bg-slate-950 border border-slate-800 p-2">
                                <div className="text-[10px] text-slate-500">Total Frame</div>
                                <div className="text-emerald-300 font-bold">{analysis.totalDurationUs.toFixed(1)} µs</div>
                            </div>
                        </div>
                        <div className="mt-2.5 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono text-[11px] text-amber-300 truncate" title={analysis.frameSummary}>
                            {analysis.frameSummary}
                        </div>
                    </section>
                </div>

                {/* Logic Analyzer Waveform Canvas */}
                <section className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                            Multi-Channel Logic Analyzer Waveforms
                        </h2>
                        <span className="text-[10px] font-mono text-slate-500">
                            Scroll horizontally to inspect full packet timing
                        </span>
                    </div>
                    <div className="flex overflow-x-auto bg-slate-950">
                        {/* Fixed Channel Labels */}
                        <div className="shrink-0 w-24 border-r border-slate-800 bg-slate-900/60">
                            <div style={{ height: headerHeight }} className="border-b border-slate-800 flex items-center px-2.5 text-[10px] font-mono text-slate-500">
                                DECODE
                            </div>
                            {analysis.channels.map(ch => (
                                <div
                                    key={ch.name}
                                    style={{ height: channelHeight }}
                                    className="border-b border-slate-800/70 flex items-center px-2.5 font-mono text-xs font-bold"
                                >
                                    <span style={{ color: ch.color }}>{ch.name}</span>
                                </div>
                            ))}
                        </div>

                        {/* Scrollable SVG Timing Plot */}
                        <div className="flex-1 overflow-x-auto">
                            <svg width={svgWidth} height={svgHeight} className="block">
                                {/* Vertical grid lines */}
                                {Array.from({ length: Math.ceil(analysis.totalSamples / 2) }, (_, i) => (
                                    <line
                                        key={i}
                                        x1={i * stepPx * 2}
                                        y1={0}
                                        x2={i * stepPx * 2}
                                        y2={svgHeight}
                                        stroke="#1e293b"
                                        strokeWidth={1}
                                        strokeDasharray="2 3"
                                    />
                                ))}

                                {/* Protocol Annotations Band */}
                                {analysis.annotations.map((ann, idx) => {
                                    const x = ann.startSample * stepPx;
                                    const w = Math.max(12, (ann.endSample - ann.startSample) * stepPx);
                                    return (
                                        <g key={idx}>
                                            <rect
                                                x={x + 1}
                                                y={4}
                                                width={w - 2}
                                                height={headerHeight - 8}
                                                rx={4}
                                                fill={annotationFill(ann.kind)}
                                                stroke="#334155"
                                                strokeWidth={1}
                                            />
                                            <text
                                                x={x + w / 2}
                                                y={headerHeight / 2 + 3}
                                                textAnchor="middle"
                                                fill="#e2e8f0"
                                                fontSize={9}
                                                fontFamily="monospace"
                                                fontWeight="bold"
                                            >
                                                {ann.label}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* Signal Channels */}
                                {analysis.channels.map((ch, idx) => {
                                    const top = headerHeight + idx * channelHeight;
                                    const yHigh = top + 14;
                                    const yLow = top + channelHeight - 14;
                                    const path = buildWavePath(ch.samples, stepPx, yHigh, yLow);
                                    return (
                                        <g key={ch.name}>
                                            <line
                                                x1={0}
                                                y1={top + channelHeight}
                                                x2={svgWidth}
                                                y2={top + channelHeight}
                                                stroke="#1e293b"
                                                strokeWidth={1}
                                            />
                                            <path
                                                d={path}
                                                fill="none"
                                                stroke={ch.color}
                                                strokeWidth={2.2}
                                                strokeLinejoin="miter"
                                            />
                                        </g>
                                    );
                                })}
                            </svg>
                        </div>
                    </div>
                </section>

                {/* Decoded Packet Table */}
                <section className="rounded-xl bg-slate-900/80 border border-slate-800 p-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
                        Packet Hex Decoder
                    </h2>
                    <div className="overflow-x-auto rounded-lg border border-slate-800">
                        <table className="w-full text-left font-mono text-xs">
                            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                                <tr>
                                    <th className="py-2 px-3">#</th>
                                    <th className="py-2 px-3">Frame Type</th>
                                    <th className="py-2 px-3">Hex</th>
                                    <th className="py-2 px-3">Binary</th>
                                    <th className="py-2 px-3">ASCII</th>
                                    <th className="py-2 px-3">Details</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                                {analysis.packets.map(pkt => (
                                    <tr key={pkt.index} className="bg-slate-950/60 hover:bg-slate-900/80">
                                        <td className="py-1.5 px-3 text-slate-500">{pkt.index}</td>
                                        <td className="py-1.5 px-3 text-sky-300">{pkt.kind}</td>
                                        <td className="py-1.5 px-3 text-amber-300 font-bold">{pkt.hex}</td>
                                        <td className="py-1.5 px-3 text-slate-300">{pkt.binary}</td>
                                        <td className="py-1.5 px-3 text-emerald-300">{pkt.ascii}</td>
                                        <td className="py-1.5 px-3 text-slate-400">{pkt.note}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </main>
        </div>
    );
}
