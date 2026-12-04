'use client';

import { useRef, useState } from 'react';
import Brand from '../../components/Brand';
import { convert } from '../../lib/convert';
import { useSwapAnimation } from './useSwapAnimation';
import ConverterGuide from './ConverterGuide';

export default function Converter({ initialBinary }: { initialBinary: boolean }) {
    const [fromBinary, setFromBinary] = useState(initialBinary);
    const [value, setValue] = useState(initialBinary ? '101010' : '42');
    const [hint, setHint] = useState('');
    const drafts = useRef(new Map<boolean, string>());
    const input = useRef<HTMLInputElement>(null);
    const { card, animateSwap } = useSwapAnimation();
    const source = fromBinary ? 'Binary' : 'Decimal';
    const target = fromBinary ? 'Decimal' : 'Binary';
    const heading = source + ' to ' + target + ' Converter';
    const { result, notice, invalid } = convert(value, fromBinary);

    function edit(event: React.ChangeEvent<HTMLInputElement>) {
        drafts.current.clear();
        setHint('');
        setValue(event.target.value);
    }

    function swap() {
        drafts.current.set(fromBinary, value);
        const truncated = result.endsWith('…');
        const next = result && !truncated ? result : (drafts.current.get(!fromBinary) || '');
        setValue(next);
        setFromBinary(!fromBinary);
        setHint(!next && truncated ? 'The previous result was truncated. Enter a value to convert.' : '');
        const url = new URL(location.href);
        if (fromBinary) url.searchParams.delete('from');
        else url.searchParams.set('from', 'binary');
        history.replaceState(null, '', url);
        document.title = target + ' to ' + source + ' Converter | SiliconBench';
        animateSwap();
        input.current?.focus();
    }

    return (
        <>
            <header className="sticky top-0 z-40 bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-800/90">
                <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Brand href="/index.html" subtitle="Engineering Tools" />
                    <a href="/index.html#tool-directory" className="text-xs font-semibold text-sky-300 hover:text-sky-200">← Tool Directory</a>
                </div>
            </header>
            <main className="bg-grid-pattern border-b border-slate-800">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-100">{heading}</h1>
                    <p className="mt-3 text-sm text-slate-400">Enter an integer or fraction. Use parentheses around repeating fractional digits.</p>
                    <section ref={card} aria-label="Number conversion" className="mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl overflow-hidden">
                        <div className="p-5 sm:p-6">
                            <div className="flex items-center justify-between gap-3">
                                <label id="input-label" htmlFor="number" className="block text-sm font-bold text-slate-200">{source} input</label>
                                <button onClick={swap} id="swap" type="button" className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20">⇄ Swap direction</button>
                            </div>
                            <input id="number" type="text" ref={input} value={value} onChange={edit} aria-invalid={invalid} spellCheck={false} autoComplete="off" aria-describedby="notice"
                                className="mt-3 w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-xl font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400" />
                        </div>
                        <div className="p-5 sm:p-6 border-t border-slate-800 bg-slate-950/40">
                            <label id="output-label" htmlFor="result" className="block text-sm font-bold text-slate-200">{target} output</label>
                            <output id="result" htmlFor="number" className="block mt-3 min-h-9 break-all font-mono text-2xl font-semibold text-sky-300">{result}</output>
                            <p id="notice" aria-live="polite" className="mt-2 text-xs text-slate-400">{hint || notice}</p>
                        </div>
                    </section>
                    <ConverterGuide from={fromBinary ? 2 : 10} to={fromBinary ? 10 : 2} />
                </div>
            </main>
        </>
    );
}
