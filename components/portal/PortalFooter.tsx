import { Cpu } from 'lucide-react';
import { ToastButton } from './PortalState';

export default function PortalFooter() {
    return (
        <>
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-8">
                <div className="flex flex-col items-center">
                    <div className="ad-slot w-full max-w-[970px] min-h-[72px] sm:h-[90px] rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col sm:flex-row items-center justify-between px-5 py-3 gap-3 overflow-hidden">
                        <div className="ad-spec-overlay absolute inset-0 bg-amber-950/85 backdrop-blur-[2px] z-10 items-center justify-between px-5 font-mono text-xs text-amber-200">
                            <span className="font-bold">AD SLOT #5 — BOTTOM SUPER LEADERBOARD</span>
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">970×90 / 728×90 Banner</span>
                        </div>
                        <div className="flex items-center gap-3 text-center sm:text-left">
                            <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase rounded bg-slate-800 text-slate-400 border border-slate-700 shrink-0">Sponsor</span>
                            <div>
                                <p className="text-xs sm:text-sm font-bold text-slate-100">Reach 120,000+ Electrical Engineering Students &amp; Firmware Developers</p>
                                <p className="text-[11px] text-slate-400">Reserve direct sponsorships on SiliconBench for dev boards, EDA tools, and semiconductor kits.</p>
                            </div>
                        </div>
                        <ToastButton message="Media Kit & Ad Slot inquiry modal placeholder." className="shrink-0 px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-xs font-semibold transition">
                            Sponsor SiliconBench
                        </ToastButton>
                    </div>
                    <span className="mt-1 text-[10px] font-mono text-slate-600">Advertisement · 970×90 / 728×90 Bottom Banner</span>
                </div>
            </div>
            <footer id="sponsor-footer" className="border-t border-slate-800/90 bg-[#080d1a] scroll-mt-16">
                <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-10">
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-8 pb-8 border-b border-slate-800/80">
                        <div className="col-span-2 space-y-3">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center">
                                    <Cpu className="w-4 h-4 text-white" />
                                </div>
                                <span className="text-base font-extrabold text-slate-100">SiliconBench</span>
                            </div>
                            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                                An open browser-based hardware simulation portal for learning assembly, computer architecture, microcontrollers, and digital logic without toolchain friction.
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">© 2026 SiliconBench Portal. Built for engineers &amp; educators.</p>
                        </div>
                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">Simulators</h4>
                            <ul className="space-y-2 text-xs text-slate-400">
                                <li><a href="#catalog" className="hover:text-sky-400 transition">8-Bit Microcontrollers</a></li>
                                <li><a href="#catalog" className="hover:text-sky-400 transition">RISC-V &amp; ARM CPUs</a></li>
                                <li><a href="#catalog" className="hover:text-sky-400 transition">Digital Logic &amp; FPGA</a></li>
                                <li><a href="#catalog" className="hover:text-sky-400 transition">Retro 8/16-Bit Systems</a></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">Resources</h4>
                            <ul className="space-y-2 text-xs text-slate-400">
                                <li><a href="#isa-widget" className="hover:text-sky-400 transition">ISA Documentation</a></li>
                                <li><a href="/blog" className="hover:text-sky-400 transition">Engineering Blog</a></li>
                                <li><ToastButton message="Embeddable iframe API docs coming soon." className="hover:text-sky-400 transition">API &amp; Classroom Embed · Coming Soon</ToastButton></li>
                                <li><ToastButton message="Submit a new chip architecture via GitHub PR." className="hover:text-sky-400 transition">Submit a Chip</ToastButton></li>
                                <li><a href="#tracks" className="hover:text-sky-400 transition">Engineering Tracks</a></li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">Portal &amp; Legal</h4>
                            <ul className="space-y-2 text-xs text-slate-400">
                                <li><ToastButton message="Open Explore in the top bar and enable Ad Specs to inspect all IAB ad slots." className="hover:text-amber-300 transition">Sponsor / Advertise</ToastButton></li>
                                <li><ToastButton message="Simulation runs locally in your browser. Vercel Web Analytics collects page-view data." className="hover:text-sky-400 transition">Privacy Policy</ToastButton></li>
                                <li><ToastButton message="Terms of Service — MIT / Educational Portal License." className="hover:text-sky-400 transition">Terms of Service</ToastButton></li>
                            </ul>
                        </div>
                    </div>
                    <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                        <span>Simulations run client-side · Vercel Web Analytics enabled</span>
                        <span>IAB Standard Ad Slots Ready: 728×90 · 300×250 · 300×600 · Native · 970×90</span>
                    </div>
                </div>
            </footer>
        </>
    );
}
