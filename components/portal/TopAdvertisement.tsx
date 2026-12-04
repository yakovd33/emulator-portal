import { CircuitBoard } from 'lucide-react';
import { ToastButton } from './PortalState';

export default function TopAdvertisement() {
    return (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-5">
            <div className="flex flex-col items-center">
                <div className="ad-slot w-full max-w-[728px] min-h-[56px] sm:h-[90px] rounded-xl bg-slate-900/75 border border-slate-800/90 flex items-center justify-between px-4 sm:px-6 py-2.5 gap-4 overflow-hidden">
                    <div className="ad-spec-overlay absolute inset-0 bg-amber-950/85 backdrop-blur-[2px] z-10 items-center justify-between px-4 font-mono text-xs text-amber-200">
                        <span className="font-bold">AD SLOT #1 — TOP LEADERBOARD</span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">728×90 Desktop · 320×50 Mobile</span>
                    </div>
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                            <CircuitBoard className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider rounded bg-slate-800 text-slate-400 border border-slate-700">Sponsored</span>
                                <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">ProtoFab PCB — 4-Layer Prototypes in 48 Hours</span>
                            </div>
                            <p className="text-[11px] text-slate-400 truncate hidden sm:block">Free impedance control &amp; SMT assembly coupons for embedded engineers &amp; students.</p>
                        </div>
                    </div>
                    <ToastButton message="Sponsor slot (728×90 Leaderboard) — Replace with AdSense or direct sponsor tag." className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition">
                        Get Quote →
                    </ToastButton>
                </div>
                <span className="mt-1 text-[10px] font-mono text-slate-600">Advertisement · 728×90 Leaderboard Slot</span>
            </div>
        </div>
    );
}
