'use client';

import { BookOpen, Radio, Server } from 'lucide-react';
import { usePortal, ToastButton } from './PortalState';

export default function CatalogSidebar() {
    const { openPreview } = usePortal();

    return (
        <aside className="w-full lg:w-[316px] shrink-0 lg:sticky lg:top-20 space-y-5">
            <div className="flex flex-col items-center">
                <div className="ad-slot w-full max-w-[300px] h-[250px] rounded-2xl bg-gradient-to-br from-slate-900 via-[#0f172a] to-indigo-950/60 border border-slate-800 p-5 flex flex-col justify-between overflow-hidden">
                    <div className="ad-spec-overlay absolute inset-0 bg-amber-950/85 backdrop-blur-[2px] z-10 flex-col items-center justify-center p-4 text-center font-mono text-xs text-amber-200 gap-2">
                        <span className="font-bold">AD SLOT #2 — SIDEBAR MREC</span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">300×250 Medium Rectangle</span>
                        <span className="text-[10px] text-amber-200/80">High-viewability above-the-fold unit</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase rounded bg-slate-800 text-slate-400 border border-slate-700">Sponsored</span>
                        <Radio className="w-4 h-4 text-sky-400" />
                    </div>
                    <div>
                        <h3 className="text-base font-bold text-slate-100 leading-snug">USB-C 16-Channel Logic Analyzer</h3>
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">Decode SPI, I2C, UART &amp; CAN at 400 MS/s with open-source PulseView support.</p>
                    </div>
                    <ToastButton message="Sponsor slot (300×250 Medium Rectangle)" className="w-full py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/40 text-xs font-semibold transition">
                        Explore Hardware →
                    </ToastButton>
                </div>
                <span className="mt-1 text-[10px] font-mono text-slate-600">Advertisement · 300×250</span>
            </div>
            <div id="isa-widget" className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 scroll-mt-16">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-indigo-400" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Quick ISA Cheat Sheets</h3>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">PDF / Web</span>
                </div>
                <div className="space-y-1.5 text-xs">
                    <button type="button" data-cheat="8051" onClick={() => openPreview('8051')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">8051 (MCS-51) Opcodes</span>
                        <span className="font-mono text-[10px] text-slate-500">8-bit →</span>
                    </button>
                    <button type="button" data-cheat="8085" onClick={() => openPreview('8085')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">Intel 8085 Opcodes</span>
                        <span className="font-mono text-[10px] text-slate-500">8-bit →</span>
                    </button>
                    <button type="button" data-cheat="x86" onClick={() => openPreview('8086')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">Intel x86-16 (8086) Flags</span>
                        <span className="font-mono text-[10px] text-slate-500">16-bit →</span>
                    </button>
                    <button type="button" data-cheat="arm" onClick={() => openPreview('arm_m0')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">ARM Thumb-2 Reference</span>
                        <span className="font-mono text-[10px] text-slate-500">32-bit →</span>
                    </button>
                    <button type="button" data-cheat="riscv" onClick={() => openPreview('riscv')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">RISC-V RV32I Green Card</span>
                        <span className="font-mono text-[10px] text-slate-500">32-bit →</span>
                    </button>
                    <button type="button" data-cheat="avr" onClick={() => openPreview('avr')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">AVR ATmega328P / Arduino</span>
                        <span className="font-mono text-[10px] text-slate-500">8-bit →</span>
                    </button>
                    <button type="button" data-cheat="logic" onClick={() => openPreview('logic_gates')} className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group">
                        <span className="font-medium text-slate-200 group-hover:text-sky-300">Boolean &amp; Logic Gates</span>
                        <span className="font-mono text-[10px] text-slate-500">HDL →</span>
                    </button>
                </div>
            </div>
            <div className="hidden lg:flex flex-col items-center">
                <div className="ad-slot w-[300px] h-[600px] rounded-2xl bg-gradient-to-b from-slate-900 via-[#0f172a] to-sky-950/40 border border-slate-800 p-6 flex flex-col justify-between overflow-hidden">
                    <div className="ad-spec-overlay absolute inset-0 bg-amber-950/85 backdrop-blur-[2px] z-10 flex-col items-center justify-center p-5 text-center font-mono text-xs text-amber-200 gap-2">
                        <span className="font-bold">AD SLOT #4 — STICKY SKYSCRAPER</span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">300×600 Half-Page</span>
                        <span className="text-[10px] text-amber-200/80">Premium sticky desktop sidebar unit</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase rounded bg-slate-800 text-slate-400 border border-slate-700">Sponsored</span>
                        <span className="text-[10px] font-mono text-sky-400">CLOUD FPGA</span>
                    </div>
                    <div className="space-y-4 my-auto">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center">
                            <Server className="w-6 h-6 text-indigo-400" />
                        </div>
                        <h3 className="text-xl font-extrabold text-slate-100 leading-tight">Synthesize Verilog &amp; SystemVerilog in the Cloud</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                            Run Yosys, Verilator, and formal verification pipelines on 64-core cloud runners with instant VCD waveform streaming.
                        </p>
                        <ul className="space-y-2 text-xs text-slate-300 font-mono">
                            <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Free tier for students</li>
                            <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> GitHub Actions native</li>
                            <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span> Lattice &amp; Xilinx targets</li>
                        </ul>
                    </div>
                    <ToastButton message="Sponsor slot (300×600 Half-Page Skyscraper)" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-500/20 transition">
                        Start Free Cloud Lab
                    </ToastButton>
                </div>
                <span className="mt-1 text-[10px] font-mono text-slate-600">Advertisement · 300×600 Half-Page</span>
            </div>
        </aside>
    );
}
