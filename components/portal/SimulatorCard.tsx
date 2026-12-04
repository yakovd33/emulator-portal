import { ArrowRight, CircleHelp, Star } from 'lucide-react';
import { statusBadgeClasses, type Simulator } from '../../lib/simulators';
import { usePortal } from './PortalState';

export default function SimulatorCard({ sim }: { sim: Simulator }) {
    const { favorites, toggleFavorite, openPreview } = usePortal();
    const isFavorite = favorites.includes(sim.id);
    const comingSoon = sim.status === 'Coming Soon';
    return (
        <article className="group rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/45 p-4 flex flex-col justify-between transition shadow-sm hover:shadow-lg hover:shadow-sky-950/30">
            <div>
                <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${statusBadgeClasses(sim.status)}`}>{sim.status}</span>
                        <span className="text-[11px] font-mono text-slate-500">{sim.vendor}</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <button type="button" onClick={() => openPreview(sim.id)} className="p-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 transition" aria-label={`More information about ${sim.name}`}>
                            <CircleHelp className="w-3.5 h-3.5 text-slate-500 hover:text-sky-300" />
                        </button>
                        <button type="button" onClick={() => toggleFavorite(sim.id)} className="btn-fav p-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 transition" aria-label={`Bookmark ${sim.name}`} aria-pressed={isFavorite}>
                            <Star className={`w-3.5 h-3.5 ${isFavorite ? 'text-amber-400 fill-amber-400' : 'text-slate-500 hover:text-amber-300'}`} />
                        </button>
                    </div>
                </div>
                <h3 className="text-sm font-bold text-slate-100 group-hover:text-sky-300 transition">{sim.name}</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{sim.desc}</p>
                <div className="flex flex-wrap gap-1 mt-3 font-mono text-[10px]">
                    {sim.tags.slice(0, 4).map(tag => <span key={tag} className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">{tag}</span>)}
                </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-500">{sim.category}</span>
                {comingSoon ? (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-800 text-slate-400 text-xs font-semibold">Coming Soon</span>
                ) : (
                    <a href={sim.launchUrl} className="btn-open-sim inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition bg-sky-600/20 hover:bg-sky-600 text-sky-300 hover:text-white border border-sky-500/35">
                        <span>Open Simulator</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                )}
            </div>
        </article>
    );
}
