import { ToastButton } from './PortalState';

export default function SponsoredCard() {
    return (
        <div className="ad-slot rounded-2xl bg-gradient-to-br from-slate-900 via-[#0f172a] to-amber-950/20 border border-amber-500/30 p-4 flex flex-col justify-between overflow-hidden">
            <div className="ad-spec-overlay absolute inset-0 bg-amber-950/90 backdrop-blur-[2px] z-10 flex-col items-center justify-center p-4 text-center font-mono text-xs text-amber-200 gap-1.5">
                <span className="font-bold">AD SLOT #3 — IN-FEED NATIVE</span>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">Fluid Card · Native Sponsored</span>
                <span className="text-[10px] text-amber-200/80">Blends naturally inside catalog grid</span>
            </div>
            <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">Sponsored</span>
                    <span className="text-[10px] font-mono text-slate-500">Dev Kits</span>
                </div>
                <h3 className="text-sm font-bold text-slate-100">RISC-V &amp; FPGA Starter Bundle</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">Go from browser simulation to real silicon. Includes USB-JTAG debugger, 16×2 LCD, breadboard, and 12 guided labs.</p>
                <div className="flex flex-wrap gap-1 mt-3 font-mono text-[10px]">
                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300">Hardware Kit</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400">Free Shipping</span>
                </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-[11px] font-mono text-slate-400">SiliconKit.io</span>
                <ToastButton message="In-Feed Native Sponsored Card placeholder." className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-semibold transition">View Kit →</ToastButton>
            </div>
        </div>
    );
}
