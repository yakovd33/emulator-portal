'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Menu, Search, Star } from 'lucide-react';
import { usePortal } from './PortalState';
import Brand from '../Brand';

export default function PortalHeader() {
    const { searchInput, onlyFavorites, setOnlyFavorites, favorites, adSpecs, toggleAdSpecs, notify } = usePortal();
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const menuButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!menuOpen) return;

        function dismissOnOutsideClick(event: PointerEvent) {
            if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false);
        }

        function dismissOnEscape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                menuButtonRef.current?.focus();
            }
        }

        document.addEventListener('pointerdown', dismissOnOutsideClick);
        document.addEventListener('keydown', dismissOnEscape);
        return () => {
            document.removeEventListener('pointerdown', dismissOnOutsideClick);
            document.removeEventListener('keydown', dismissOnEscape);
        };
    }, [menuOpen]);

    function focusSearch() {
        setMenuOpen(false);
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
        setTimeout(() => searchInput.current?.focus(), 250);
    }

    return (
        <header className="sticky top-0 z-40 bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-800/90">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
                <Brand href="#top" subtitle="Browser-Based Chip &amp; ISA Simulators" />
                <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 text-sm font-medium text-slate-300">
                    <a href="#catalog" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Simulators</a>
                    <a href="#tool-directory" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Tools</a>
                    <a href="#tracks" className="whitespace-nowrap px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Learning Paths</a>
                    <Link href="/blog" className="px-3 py-2 rounded-lg hover:bg-slate-800/80 hover:text-sky-400 transition">Blog</Link>
                </nav>
                <div className="flex items-center gap-2">
                    <button id="btn-quick-search" onClick={focusSearch} type="button" aria-label="Search simulators" className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-400 hover:text-slate-200 transition" title="Jump to Search (Press /)">
                        <Search className="w-3.5 h-3.5 text-slate-400" />
                        <span className="hidden xl:inline">Search chips...</span>
                        <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-800 text-slate-300 rounded border border-slate-700">/</kbd>
                    </button>
                    <button id="btn-favorites-filter" onClick={() => setOnlyFavorites(!onlyFavorites)} type="button" aria-label="Filter favorites" aria-pressed={onlyFavorites} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-300 transition ${onlyFavorites ? 'border-amber-500/60 bg-amber-500/15 text-amber-200' : ''}`}>
                        <Star className="w-3.5 h-3.5 text-amber-400" />
                        <span className="hidden sm:inline">Favorites</span>
                        <span id="fav-count-badge" className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-slate-800 text-amber-300 border border-slate-700">{favorites.length}</span>
                    </button>
                    <div ref={menuRef} className="relative">
                        <button
                            ref={menuButtonRef}
                            type="button"
                            aria-label="Explore"
                            aria-expanded={menuOpen}
                            aria-controls="portal-explore-menu"
                            onClick={() => setMenuOpen(open => !open)}
                            className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/50 hover:text-sky-300"
                        >
                            <Menu aria-hidden="true" className="h-4 w-4 lg:hidden" />
                            <span className="hidden sm:inline">Explore</span>
                            <ChevronDown aria-hidden="true" className={`hidden h-3.5 w-3.5 transition-transform lg:block ${menuOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {menuOpen && (
                            <div id="portal-explore-menu" className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5rem)] overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl shadow-black/40">
                                <nav aria-label="Explore SiliconBench" className="space-y-0.5 text-sm text-slate-200">
                                    <div className="lg:hidden">
                                        <a href="#catalog" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-slate-800 hover:text-sky-300">Simulators</a>
                                        <a href="#tool-directory" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-slate-800 hover:text-sky-300">Tool Directory</a>
                                        <button type="button" onClick={focusSearch} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-800 hover:text-sky-300 sm:hidden">Search simulators</button>
                                    </div>
                                    <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Learn</p>
                                    <a href="#tracks" onClick={() => setMenuOpen(false)} className="block lg:hidden rounded-lg px-3 py-2 hover:bg-slate-800 hover:text-sky-300">Learning Paths</a>
                                    <a href="#isa-widget" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-slate-800 hover:text-sky-300">ISA Reference</a>
                                    <Link href="/blog" onClick={() => setMenuOpen(false)} className="block lg:hidden rounded-lg px-3 py-2 hover:bg-slate-800 hover:text-sky-300">Engineering Blog</Link>
                                    <button type="button" onClick={() => { setMenuOpen(false); notify('Interactive IC Pinout Atlas coming in v2.1'); }} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-800 hover:text-sky-300">
                                        <span>Pinouts</span>
                                        <span className="text-xs text-slate-400">Coming soon</span>
                                    </button>
                                    <div className="my-2 border-t border-slate-800" />
                                    <a href="#sponsor-footer" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-slate-800 hover:text-amber-300">Advertise / Sponsors</a>
                                    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-slate-800" title="Highlight all IAB ad placement zones & dimensions">
                                        <span>Ad Specs</span>
                                        <input id="toggle-ad-specs" checked={adSpecs} onChange={e => toggleAdSpecs(e.target.checked)} type="checkbox" className="h-4 w-4 accent-amber-500" />
                                    </label>
                                </nav>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
}
