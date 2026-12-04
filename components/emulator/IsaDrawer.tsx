'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';

export interface IsaGuideItem {
    mnemonic: string;
    syntax: string;
    category: string;
    flags: string;
    cycles: string;
    summary: string;
    example: string;
}

interface IsaDrawerProps {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle: string;
    items: IsaGuideItem[];
}

export default function IsaDrawer({ open, onClose, title, subtitle, items }: IsaDrawerProps) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('All');

    const categories = useMemo(() => {
        const set = new Set<string>(['All']);
        for (const item of items) set.add(item.category);
        return Array.from(set);
    }, [items]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return items.filter(item => {
            if (category !== 'All' && item.category !== category) return false;
            if (!q) return true;
            return (
                item.mnemonic.toLowerCase().includes(q) ||
                item.syntax.toLowerCase().includes(q) ||
                item.summary.toLowerCase().includes(q) ||
                item.category.toLowerCase().includes(q)
            );
        });
    }, [items, query, category]);

    if (!open) return null;

    return (
        <>
            <div
                onClick={onClose}
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] z-40"
                aria-hidden="true"
            />
            <aside className="fixed inset-y-0 right-0 w-full max-w-md h-[100dvh] flex flex-col overflow-hidden z-50 bg-slate-900 border-l border-slate-800 shadow-2xl">
                <div className="shrink-0 p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-bold text-slate-100">{title}</h2>
                            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-500/15 text-sky-400 border border-sky-500/30">
                                {filtered.length} / {items.length}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400">{subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                        aria-label="Close ISA Guide"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="shrink-0 p-3 border-b border-slate-800 space-y-2 bg-slate-900/95">
                    <div className="relative">
                        <input
                            type="text"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Search mnemonic (e.g. MOV, ADD, PUSH, INT)..."
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-3 pr-8 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs font-bold px-1"
                                aria-label="Clear search"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                        {categories.map(cat => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setCategory(cat)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition border ${
                                    category === cat
                                        ? 'bg-sky-600 text-white border-sky-500'
                                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                                }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 select-text">
                    {filtered.map(item => (
                        <div key={item.mnemonic} className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold text-sky-400">{item.syntax}</span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900 border border-slate-800 text-slate-400">
                                    {item.cycles}
                                </span>
                            </div>
                            <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
                            <div className="flex items-center justify-between gap-2 pt-1 text-[10px] font-mono">
                                <span className="text-slate-500">Flags: <strong className="text-amber-300">{item.flags}</strong></span>
                                <span className="text-emerald-400">{item.example}</span>
                            </div>
                        </div>
                    ))}
                </div>
            </aside>
        </>
    );
}
