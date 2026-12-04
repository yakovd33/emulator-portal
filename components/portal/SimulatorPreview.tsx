'use client';

import { statusBadgeClasses } from '../../lib/simulators';
import { ExternalLink, Star, X } from 'lucide-react';
import { usePortal } from './PortalState';

export default function SimulatorPreview() {
    const { preview: sim, closePreview, toggleFavorite, favorites, notify } = usePortal();
    if (!sim) return null;

    return (
        <div id="preview-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) closePreview(); }} className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div id="preview-modal-card" className="w-full max-w-xl rounded-2xl bg-[#0f172a] border border-slate-700/90 shadow-2xl overflow-hidden">
                <div className="px-5 py-4 bg-slate-900/90 border-b border-slate-800 flex items-start justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2">
                            <span id="modal-status-badge" className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${statusBadgeClasses(sim.status)}`}>{sim.status.toUpperCase()}</span>
                            <span id="modal-vendor" className="text-xs font-mono text-slate-400">{sim.vendor} · {sim.category}</span>
                        </div>
                        <h3 id="modal-title" className="text-lg font-extrabold text-slate-100 mt-1">{sim.name}</h3>
                    </div>
                    <button id="btn-close-modal" onClick={closePreview} type="button" className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition" aria-label="Close modal">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="p-5 space-y-4">
                    <p id="modal-desc" className="text-xs sm:text-sm text-slate-300 leading-relaxed">{sim.desc}</p>
                    <div id="modal-specs" className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                        {sim.tags.map(tag => <span key={tag} className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-sky-300">{tag}</span>)}
                    </div>
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">Interactive Inspector Features</div>
                        <div id="modal-features" className="grid grid-cols-2 gap-1.5 text-xs text-slate-300">
                            {sim.features.map(feature => <div key={feature} className="flex items-center gap-1.5"><span className="text-emerald-400 font-bold">✓</span><span>{feature}</span></div>)}
                        </div>
                    </div>
                    <div>
                        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                            <span>Sample Program Preview</span>
                            <span id="modal-lang" className="text-sky-400">{sim.lang}</span>
                        </div>
                        <pre id="modal-code" className="rounded-xl bg-[#0b1120] border border-slate-800 p-3 font-mono text-xs text-sky-300 overflow-x-auto leading-relaxed">{sim.sample}</pre>
                    </div>
                </div>
                <div className="px-5 py-3.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between gap-3">
                    <button id="btn-modal-fav" onClick={() => toggleFavorite(sim.id)} type="button" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition">
                        <Star className="w-3.5 h-3.5 text-amber-400" />
                        <span id="modal-fav-label">{favorites.includes(sim.id) ? 'Bookmarked' : 'Bookmark'}</span>
                    </button>
                    <div className="flex items-center gap-2">
                        <button id="btn-modal-cancel" onClick={closePreview} type="button" className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition">Close</button>
                        <a id="btn-modal-launch" href={sim.launchUrl} onClick={e => { if (sim.launchUrl.startsWith('#')) { e.preventDefault(); notify('Coming Soon'); } }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-lg shadow-sky-500/20 transition">
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span id="modal-launch-label">{sim.status === 'Coming Soon' ? 'Coming Soon' : sim.id === 'riscv' ? 'Launch RISC-V Studio' : sim.id === 'avr' ? 'Launch AVR Studio' : ['8051', '8085', '8086'].includes(sim.id) ? `Launch ${sim.id} Studio` : 'Launch Simulator'}</span>
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
