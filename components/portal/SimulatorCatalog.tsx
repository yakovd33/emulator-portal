'use client';

import { Fragment, useState } from 'react';
import { CATEGORIES, SIMULATORS, TRACKS } from '../../lib/simulators';
import { searchDirectory } from '../../lib/directory';
import SponsoredCard from './SponsoredCard';
import SimulatorCard from './SimulatorCard';
import { Compass, Search, SearchX } from 'lucide-react';
import { usePortal } from './PortalState';

const statusOrder = ['Live', 'Beta', 'Coming Soon'];

export default function SimulatorCatalog() {
    const { category, setCategory, onlyFavorites, setOnlyFavorites, favorites, track, setTrack, searchInput } = usePortal();
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState('popular');
    const query = search.trim().toLowerCase();
    const tools = searchDirectory(query);
    const items = SIMULATORS.filter(sim => {
        if (track && !TRACKS[track].ids.includes(sim.id)) return false;
        if (onlyFavorites && !favorites.includes(sim.id)) return false;
        if (category !== 'All' && category !== sim.category) return false;
        return [sim.name, sim.vendor, sim.category, sim.desc, ...sim.tags].join(' ').toLowerCase().includes(query);
    }).sort((a, b) => {
        if (sort === 'name') return a.name.localeCompare(b.name);
        if (sort === 'bits') return b.bits - a.bits || b.popularity - a.popularity;
        if (sort === 'status') return statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status) || b.popularity - a.popularity;
        return b.popularity - a.popularity;
    });

    function reset() {
        setCategory('All');
        setSearch('');
        setOnlyFavorites(false);
        setTrack(null);
    }

    return (
        <div className="flex-1 min-w-0 w-full space-y-5">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input id="catalog-search" ref={searchInput} value={search} onChange={e => setSearch(e.target.value)} type="text" placeholder="Search simulators and tools (e.g. 8051, RISC-V, resistor)..." className="w-full bg-slate-950 border border-slate-700/90 focus:border-sky-500 rounded-xl pl-9 pr-9 py-2 text-xs sm:text-sm text-slate-100 placeholder-slate-500 outline-none transition" />
                        <button id="btn-clear-search" onClick={() => { setSearch(''); searchInput.current?.focus(); }} type="button" className={`${search.trim() ? '' : 'hidden'} absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold px-1`} aria-label="Clear search">✕</button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <label htmlFor="catalog-sort" className="text-xs text-slate-400 hidden sm:inline">Sort:</label>
                        <select id="catalog-sort" value={sort} onChange={e => setSort(e.target.value)} className="w-full sm:w-auto bg-slate-950 border border-slate-700/90 focus:border-sky-500 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 outline-none cursor-pointer">
                            <option value="popular">Popular</option>
                            <option value="name">Name (A–Z)</option>
                            <option value="bits">Bit Width (High → Low)</option>
                            <option value="status">Status (Live First)</option>
                        </select>
                    </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div id="category-pills" className="flex flex-wrap items-center gap-1.5">
                            {CATEGORIES.map(cat => (
                                <button key={cat} type="button" onClick={() => setCategory(cat)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${category === cat
                                        ? 'bg-sky-600 text-white border-sky-500 shadow-sm shadow-sky-500/20'
                                        : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'}`}>{cat}</button>
                            ))}
                        </div>
                    <span id="catalog-count" className="text-[11px] font-mono text-slate-400">Showing {items.length} simulator{items.length === 1 ? '' : 's'}</span>
                </div>
                <div id="active-track-banner" className={`${track ? 'flex' : 'hidden'} items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-xs text-indigo-200`}>
                    <div className="flex items-center gap-2">
                        <Compass className="w-4 h-4 text-indigo-400 shrink-0" />
                        <span>Filtering by Engineering Track: <strong id="active-track-name" className="text-white">{track && TRACKS[track].name}</strong></span>
                    </div>
                    <button id="btn-clear-track" onClick={() => setTrack(null)} type="button" className="px-2 py-0.5 rounded-md bg-indigo-500/25 hover:bg-indigo-500/40 text-indigo-200 font-semibold transition">Clear Track</button>
                </div>
            </div>
            <div id="simulator-grid" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {items.map((sim, index) => (
                    <Fragment key={sim.id}>
                        {index === 5 && <SponsoredCard />}
                        <SimulatorCard sim={sim} />
                    </Fragment>
                ))}
            </div>
            {query && tools.length > 0 && (
                <section aria-label="Tool directory search results" className="space-y-3">
                    <h2 className="text-sm font-bold text-slate-200">Tool Directory ({tools.length})</h2>
                    <p className="text-xs text-slate-400">Simulator filters and sorting do not apply to tools.</p>
                    <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {tools.map((tool, index) => (
                            <li key={`${tool.group}-${tool.section}-${tool.name}-${index}`} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs">
                                {tool.href ? <a href={tool.href} className="font-semibold text-sky-300 hover:underline">{tool.name}</a> : <span className="font-semibold text-slate-300">{tool.name}</span>}
                                <span className={`ml-2 ${tool.href ? 'text-emerald-300' : 'text-slate-500'}`}>{tool.href ? 'Live' : 'Coming Soon'}</span>
                                <p className="mt-1 text-slate-500">{tool.group} · {tool.section}</p>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <div id="catalog-empty" className={`${items.length || tools.length ? 'hidden' : ''} text-center py-14 px-4 rounded-2xl bg-slate-900/60 border border-slate-800`}>
                <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center mx-auto mb-3">
                    <SearchX className="w-6 h-6 text-slate-400" />
                </div>
                <h3 className="text-sm font-bold text-slate-200">No matching simulators or tools found</h3>
                <p className="text-xs text-slate-400 mt-1">Try clearing your search query, category filter, or favorites toggle.</p>
                <button id="btn-reset-filters" onClick={reset} type="button" className="mt-4 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition">Reset All Filters</button>
            </div>
        </div>
    );
}
