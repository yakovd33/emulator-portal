import { Activity, Layers, Microchip, Play, Zap } from 'lucide-react';

export default function Hero() {
    return (
        <section id="top" className="relative border-b border-slate-800/80 bg-grid-pattern overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-sky-500/5 via-transparent to-[#0b1120] pointer-events-none"></div>
            <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 py-8 lg:py-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className="lg:col-span-7 space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs font-mono">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                            <span>Zero-Install WebAssembly &amp; JS Silicon Lab</span>
                        </div>
                        <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-slate-100 leading-[1.12]">
                            Explore Chip Architectures <br className="hidden sm:inline" />
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400">in Your Browser</span>
                        </h1>
                        <p className="text-sm sm:text-base text-slate-400 max-w-2xl leading-relaxed">
                            Write assembly, step clock-by-clock, inspect live registers, flags, stacks, RAM matrices, and I/O port LEDs across classic microcontrollers, modern RISC CPUs, and digital logic circuits.
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs">
                                <Layers className="w-4 h-4 text-sky-400" />
                                <span className="font-mono font-bold text-slate-100">16+</span>
                                <span className="text-slate-400">Architectures</span>
                            </div>
                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs">
                                <Zap className="w-4 h-4 text-emerald-400" />
                                <span className="font-mono font-bold text-slate-100">Zero</span>
                                <span className="text-slate-400">Install</span>
                            </div>
                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs">
                                <Activity className="w-4 h-4 text-indigo-400" />
                                <span className="font-mono font-bold text-slate-100">Real-Time</span>
                                <span className="text-slate-400">Registers &amp; Memory</span>
                            </div>
                        </div>
                    </div>
                    <div className="lg:col-span-5">
                        <div className="relative rounded-2xl bg-gradient-to-b from-slate-900 to-[#0f172a] border border-sky-500/40 p-5 shadow-2xl shadow-sky-950/50">
                            <div className="flex items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                                        LIVE FLAGSHIP
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-400">Intel MCS-51</span>
                                </div>
                                <span className="text-[11px] font-mono text-sky-400">v2.4 IDE</span>
                            </div>
                            <div className="flex items-start gap-3 mb-3">
                                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center shrink-0">
                                    <Microchip className="w-6 h-6 text-sky-400" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-slate-100">8051 Studio (MCS-51)</h2>
                                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                                        Full-featured 8051 assembly IDE with real-time syntax/semantic linting, line-by-line stepping, clickable PSW flags, and visual byte-level RAM editing.
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 mb-4 font-mono text-[11px]">
                                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-500">Core</span>
                                    <span className="text-sky-300 font-semibold">8-Bit CISC</span>
                                </div>
                                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-500">Memory</span>
                                    <span className="text-emerald-300 font-semibold">128B RAM + SFR</span>
                                </div>
                                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-500">Editor</span>
                                    <span className="text-indigo-300 font-semibold">Live Linter</span>
                                </div>
                                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-500">Hardware</span>
                                    <span className="text-amber-300 font-semibold">P0–P3 LEDs</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2.5">
                                <a href="8051_studio_mcs_51_assembly_simulator.html" id="btn-launch-flagship" className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-lg shadow-sky-500/25 transition active:scale-[0.99]">
                                    <Play className="w-4 h-4" />
                                    <span>Launch 8051 Studio</span>
                                </a>
                                <a href="#catalog" className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition">
                                    Browse All
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
