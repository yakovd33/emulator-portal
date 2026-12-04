import { Cpu } from 'lucide-react';

export default function Brand({ href, subtitle }: { href: string; subtitle: string }) {
    return (
        <a href={href} className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 via-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20 group-hover:scale-105 transition">
                <Cpu className="w-5 h-5 text-white" />
            </div>
            <div>
                <div className="flex items-center gap-1.5">
                    <span className="text-base font-extrabold tracking-tight text-slate-100">SiliconBench</span>
                    <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30 rounded">PORTAL</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-none hidden md:block">{subtitle}</p>
            </div>
        </a>
    );
}
