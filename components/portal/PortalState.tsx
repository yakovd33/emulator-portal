'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { SIMULATORS, type TrackId, type Simulator } from '../../lib/simulators';

const favoritesKey = 'siliconbench_favorites_v1';

function usePortalState() {
    const [favorites, setFavorites] = useState<string[]>([]);
    const [onlyFavorites, setOnlyFavorites] = useState(false);
    const [category, setCategory] = useState('All');
    const [track, setTrack] = useState<TrackId | null>(null);
    const [preview, setPreview] = useState<Simulator | null>(null);
    const [message, setMessage] = useState('');
    const [adSpecs, setAdSpecs] = useState(false);
    const searchInput = useRef<HTMLInputElement>(null);
    const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => {
        try {
            const saved: unknown = JSON.parse(localStorage.getItem(favoritesKey) || '[]');
            if (Array.isArray(saved)) setFavorites(saved.filter((id): id is string => typeof id === 'string'));
        } catch { /* Storage can be unavailable in private browsing. */ }

        function shortcut(event: KeyboardEvent) {
            if (event.key === '/' && document.activeElement !== searchInput.current) {
                event.preventDefault();
                searchInput.current?.focus();
            } else if (event.key === 'Escape') {
                setPreview(null);
            }
        }
        document.addEventListener('keydown', shortcut);
        return () => {
            document.removeEventListener('keydown', shortcut);
            clearTimeout(toastTimer.current);
            document.body.classList.remove('show-ad-specs');
        };
    }, []);

    function notify(text: string) {
        setMessage(text);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setMessage(''), 2500);
    }

    function toggleFavorite(id: string) {
        const removing = favorites.includes(id);
        const next = removing ? favorites.filter(item => item !== id) : [...favorites, id];
        setFavorites(next);
        try { localStorage.setItem(favoritesKey, JSON.stringify(next)); } catch { /* Keep in-memory favorites. */ }
        notify(removing ? 'Removed from Favorites.' : 'Saved to Favorites.');
    }

    function selectTrack(id: TrackId) {
        setTrack(id);
        setCategory('All');
        setOnlyFavorites(false);
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    }

    function toggleAdSpecs(enabled: boolean) {
        setAdSpecs(enabled);
        document.body.classList.toggle('show-ad-specs', enabled);
        notify(enabled ? 'Ad Specs Mode ON — Highlighting all 5 IAB ad placement zones.' : 'Ad Specs Mode OFF.');
    }

    function openPreview(id: string) {
        setPreview(SIMULATORS.find(sim => sim.id === id) ?? null);
    }

    return { favorites, toggleFavorite, onlyFavorites, setOnlyFavorites, category, setCategory,
        track, setTrack, selectTrack, preview, openPreview, closePreview: () => setPreview(null),
        message, notify, adSpecs, toggleAdSpecs, searchInput };
}

const PortalContext = createContext<ReturnType<typeof usePortalState> | null>(null);

export function usePortal() {
    const state = useContext(PortalContext);
    if (!state) throw new Error('Portal controls require a PortalProvider');
    return state;
}

export function PortalProvider({ children }: { children: ReactNode }) {
    const state = usePortalState();
    return (
        <PortalContext.Provider value={state}>
            {children}
            <div id="toast" className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 shadow-2xl pointer-events-none transition-opacity duration-200 max-w-sm ${state.message ? 'opacity-100' : 'opacity-0'}`}>{state.message}</div>
        </PortalContext.Provider>
    );
}

export function ToastButton({ message, children, className }: { message: string; children: ReactNode; className: string }) {
    const { notify } = usePortal();
    return <button type="button" data-toast={message} className={className} onClick={() => notify(message)}>{children}</button>;
}
