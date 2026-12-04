'use client';

import { ArrowUpRight } from 'lucide-react';
import { usePortal } from './PortalState';

export default function LearningPaths() {
    const { selectTrack } = usePortal();

    return (
        <section id="tracks" className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 border-t border-slate-800/80 scroll-mt-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
                <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-sky-400">Guided Curricula</span>
                    <h2 className="text-xl font-extrabold text-slate-100 mt-0.5">Curated Engineering Tracks</h2>
                </div>
                <p className="text-xs text-slate-400">Click any track to filter the simulator catalog along that learning path.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button type="button" data-track-id="embedded" onClick={() => selectTrack('embedded')} className="text-left group rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/50 p-5 transition flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">TRACK 01</span>
                            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition" />
                        </div>
                        <h3 className="text-base font-bold text-slate-100 group-hover:text-sky-300 transition">Embedded Systems 101</h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">Master bare-metal registers, interrupts, bit-addressable ports, and timers from 8-bit to 32-bit MCUs.</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center gap-1.5 font-mono text-[11px] text-sky-300">
                        <span>8051</span><span className="text-slate-600">→</span><span>AVR</span><span className="text-slate-600">→</span><span>ARM Cortex-M0+</span>
                    </div>
                </button>
                <button type="button" data-track-id="arch" onClick={() => selectTrack('arch')} className="text-left group rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 p-5 transition flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">TRACK 02</span>
                            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 transition" />
                        </div>
                        <h3 className="text-base font-bold text-slate-100 group-hover:text-indigo-300 transition">Computer Architecture</h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">Go from NAND gates and combinational datapaths to pipelined load-store RISC instruction sets.</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center gap-1.5 font-mono text-[11px] text-indigo-300">
                        <span>Logic Gates</span><span className="text-slate-600">→</span><span>LC-3</span><span className="text-slate-600">→</span><span>RISC-V</span>
                    </div>
                </button>
                <button type="button" data-track-id="retro" onClick={() => selectTrack('retro')} className="text-left group rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/50 p-5 transition flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">TRACK 03</span>
                            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition" />
                        </div>
                        <h3 className="text-base font-bold text-slate-100 group-hover:text-emerald-300 transition">Retro Computing Classics</h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">Explore the legendary CPUs that powered home computers, arcade cabinets, and 8/16-bit consoles.</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
                        <span>MOS 6502</span><span className="text-slate-600">→</span><span>Zilog Z80</span><span className="text-slate-600">→</span><span>Motorola 68000</span>
                    </div>
                </button>
            </div>
        </section>
    );
}
