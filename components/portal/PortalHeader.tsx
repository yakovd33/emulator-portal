'use client';

import { Search, Star } from 'lucide-react';
import { usePortal, ToastButton } from './PortalState';
import Brand from '../Brand';

export default function PortalHeader() {
    const { searchInput, onlyFavorites, setOnlyFavorites, favorites, adSpecs, toggleAdSpecs } = usePortal();
    function focusSearch() {
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
        setTimeout(() => searchInput.current?.focus(), 250);
    }

    return (
        <header className="sticky top-0 z-40 bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-800/90">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                <Brand href="#top" subtitle="Browser-Based Chip &amp; ISA Simulators" />
                <nav className="hidden lg:flex items-center gap-1 text-xs font-medium text-slate-300">
                    <a href="#catalog" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Simulators</a>
                    <a href="#tool-directory" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Tool Directory</a>
                    <a href="#tracks" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Learning Paths</a>
                    <a href="#isa-widget" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">ISA Reference</a>
                    <ToastButton message="Interactive IC Pinout Atlas coming in v2.1" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Pinouts <small className="text-slate-400">Coming Soon</small></ToastButton>
                    <a href="#sponsor-footer" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-amber-300 transition">Advertise / Sponsors</a>
                </nav>
                <div className="flex items-center gap-2 sm:gap-2.5">
                    <button id="btn-quick-search" onClick={focusSearch} type="button" className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-400 hover:text-slate-200 transition" title="Jump to Search (Press /)">
                        <Search className="w-3.5 h-3.5 text-slate-400" />
                        <span className="hidden xl:inline">Search chips...</span>
                        <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-800 text-slate-300 rounded border border-slate-700">/</kbd>
                    </button>
                    <button id="btn-favorites-filter" onClick={() => setOnlyFavorites(!onlyFavorites)} type="button" className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-300 transition ${onlyFavorites ? 'border-amber-500/60 bg-amber-500/15 text-amber-200' : ''}`}>
                        <Star className="w-3.5 h-3.5 text-amber-400" />
                        <span className="hidden sm:inline">Favorites</span>
                        <span id="fav-count-badge" className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-slate-800 text-amber-300 border border-slate-700">{favorites.length}</span>
                    </button>
                    <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 cursor-pointer transition select-none" title="Highlight all IAB ad placement zones & dimensions">
                        <input id="toggle-ad-specs" checked={adSpecs} onChange={e => toggleAdSpecs(e.target.checked)} type="checkbox" className="sr-only peer" />
                        <div className="w-7 h-4 bg-slate-700 peer-checked:bg-amber-500 rounded-full relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-3 after:h-3 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-3"></div>
                        <span className="text-[11px] font-mono font-medium text-slate-300 peer-checked:text-amber-300">Ad Specs</span>
                    </label>
                </div>
            </div>
        </header>
    );
}
