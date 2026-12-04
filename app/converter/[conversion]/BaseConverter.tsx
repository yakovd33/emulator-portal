'use client';

import { useRef, useState } from 'react';
import { ArrowLeftRight, Check, Clipboard, RotateCcw } from 'lucide-react';
import Brand from '../../../components/Brand';
import { convertBase, type NumberBase } from '../../../lib/convert';
import { baseNames, converterSlug } from '../../../lib/converter-pages';
import { useSwapAnimation } from '../useSwapAnimation';
import ConverterGuide from '../ConverterGuide';

const examples: Record<NumberBase, string[]> = {
    2: ['101010', '11111111', '1010.101'],
    10: ['42', '255', '10.625'],
    16: ['2A', 'FF', 'A.A']
};

export default function BaseConverter({ initialFrom, initialTo }: { initialFrom: NumberBase; initialTo: NumberBase }) {
    const [from, setFrom] = useState(initialFrom);
    const [to, setTo] = useState(initialTo);
    const [value, setValue] = useState(examples[initialFrom][0]);
    const [copyStatus, setCopyStatus] = useState('');
    const [hint, setHint] = useState('');
    const input = useRef<HTMLInputElement>(null);
    const { card, animateSwap } = useSwapAnimation();
    const drafts = useRef(new Map<NumberBase, string>());
    const source = baseNames[from];
    const target = baseNames[to];
    const { result, notice, invalid } = convertBase(value, from, to);

    function edit(next: string) {
        drafts.current.clear();
        setValue(next);
        setCopyStatus('');
        setHint('');
    }

    function swap() {
        drafts.current.set(from, value);
        const truncated = result.endsWith('…');
        const nextValue = result && !truncated ? result : (drafts.current.get(to) || '');
        setFrom(to);
        setTo(from);
        setValue(nextValue);
        setCopyStatus('');
        setHint(truncated && !nextValue ? 'The result was truncated. Enter a value to convert in the other direction.'
            : invalid && !nextValue ? 'The previous input was invalid. Enter a value to convert in the other direction.' : '');
        history.replaceState(null, '', `/converter/${converterSlug(to, from)}`);
        document.title = `${target} to ${source} Converter | SiliconBench`;
        animateSwap();
        input.current?.focus();
    }

    async function copy() {
        try {
            await navigator.clipboard.writeText(result);
            setCopyStatus('Copied to clipboard.');
        } catch {
            setCopyStatus('Could not copy. Select the result and copy it manually.');
        }
    }

    return (
        <>
            <header className="sticky top-0 z-40 bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-800/90">
                <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Brand href="/index.html" subtitle="Engineering Tools" />
                    <a href="/index.html#tool-directory" className="text-xs font-semibold text-sky-300 hover:text-sky-200">← Tool Directory</a>
                </div>
            </header>
            <main className="bg-grid-pattern border-b border-slate-800 min-h-[calc(100vh-4rem)]">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
                    <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-mono text-sky-300">NUMBER SYSTEMS <span className="text-slate-500">/</span> BASE {from} → BASE {to}</div>
                    <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-100">{source} to {target} Converter</h1>
                    <p className="mt-3 text-sm text-slate-400 leading-relaxed">Convert signed integers and fractions instantly, without losing integer precision. Use parentheses for repeating fractional digits.</p>
                    <section ref={card} aria-label="Number conversion" className="mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl overflow-hidden">
                        <div className="p-5 sm:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <label htmlFor="number" className="text-sm font-bold text-slate-200">{source} input <span className="ml-1 font-normal text-slate-500">(base {from})</span></label>
                                <button onClick={swap} type="button" className="inline-flex items-center gap-2 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"><ArrowLeftRight className="w-3.5 h-3.5" /> Swap direction</button>
                            </div>
                            <input id="number" ref={input} value={value} onChange={event => edit(event.target.value)} aria-invalid={invalid} aria-describedby="input-help notice" maxLength={4096} spellCheck={false} autoComplete="off" type="text"
                                className="mt-3 w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-xl font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400" />
                            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                <span id="input-help" className="text-slate-500">Try:</span>
                                {examples[from].map(example => <button key={example} type="button" onClick={() => { edit(example); input.current?.focus(); }} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-slate-300 hover:border-sky-500/50 hover:text-sky-300">{example}</button>)}
                                <button type="button" onClick={() => { edit(''); input.current?.focus(); }} className="ml-auto inline-flex items-center gap-1 text-slate-400 hover:text-slate-200"><RotateCcw className="w-3 h-3" /> Clear</button>
                            </div>
                        </div>
                        <div className="p-5 sm:p-6 border-t border-slate-800 bg-slate-950/40">
                            <div className="flex items-center justify-between gap-3">
                                <label htmlFor="result" className="text-sm font-bold text-slate-200">{target} output <span className="ml-1 font-normal text-slate-500">(base {to})</span></label>
                                <button type="button" onClick={copy} disabled={!result || result.endsWith('…')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed">{copyStatus === 'Copied to clipboard.' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />} Copy</button>
                            </div>
                            <output id="result" htmlFor="number" className="block mt-3 min-h-9 break-all font-mono text-2xl font-semibold text-sky-300">{result || <span className="text-slate-600">—</span>}</output>
                            <p id="notice" role="status" className={`mt-2 min-h-4 text-xs ${invalid ? 'text-rose-400' : 'text-slate-400'}`}>{copyStatus || hint || notice || (result ? 'Converted locally in your browser.' : '')}</p>
                        </div>
                    </section>
                    <p className="mt-5 text-xs text-slate-500 leading-relaxed">Digits in parentheses repeat. Long fractional results are truncated, not rounded; enter the value in the other direction to continue.</p>
                    <ConverterGuide from={from} to={to} />
                </div>
            </main>
        </>
    );
}
