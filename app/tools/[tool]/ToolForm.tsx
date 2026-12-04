'use client';

import { useRef, useState } from 'react';
import { ArrowLeftRight, Check, Clipboard, RotateCcw } from 'lucide-react';
import { calculateTool } from '../../../lib/tool-conversions';
import type { ToolId, ToolPage } from '../../../lib/tool-pages';
import { useSwapAnimation } from '../../converter/useSwapAnimation';

export default function ToolForm({ id, page }: { id: ToolId; page: ToolPage }) {
    const defaults = Object.fromEntries([...(page.fields || []), ...(page.inputs || [])].map(field => [field.name, field.initial]));
    const [value, setValue] = useState(page.initial);
    const [options, setOptions] = useState<Record<string, string>>(defaults);
    const [copyStatus, setCopyStatus] = useState('');
    const input = useRef<HTMLTextAreaElement>(null);
    const { card, animateSwap } = useSwapAnimation();
    const { outputs, error } = calculateTool(id, value, options);
    const color = outputs.find(output => output.label === 'Expanded RGB888' || output.label === 'RGB hex')?.value;
    const showPicker = (id === 'rgb888-converter' || (id === 'rgb565-converter' && options.mode === 'encode')) && /^#?[0-9a-f]{6}$/i.test(value.trim());
    const canSwap = Boolean((options.from && options.to) || page.fields?.some(field =>
        field.name === 'mode' && field.options.length === 2 && field.options.some(option => option.value === 'encode') && field.options.some(option => option.value === 'decode')));

    function edit(next: string) {
        setValue(next);
        setCopyStatus('');
    }

    function reset() {
        setValue(page.initial);
        setOptions(defaults);
        setCopyStatus('');
        input.current?.focus();
    }

    function swap() {
        if (error) {
            setCopyStatus('Fix the input before swapping direction.');
            return;
        }
        const next = id === 'rgb565-converter' && options.mode === 'decode'
            ? outputs.find(output => output.label === 'Expanded RGB888')?.value
            : outputs[0]?.value;
        if ((id === 'data-size' || id === 'data-rate') && next?.endsWith('…')) {
            setCopyStatus('The result is truncated; choose units manually instead.');
            return;
        }
        if (options.mode) {
            setOptions({ ...options, mode: options.mode === 'encode' ? 'decode' : 'encode' });
        } else {
            setOptions({ ...options, from: options.to, to: options.from });
        }
        setValue(next ?? '');
        setCopyStatus('');
        animateSwap();
        input.current?.focus();
    }

    async function copy(label: string, text: string) {
        try {
            await navigator.clipboard.writeText(text);
            setCopyStatus(`${label} copied.`);
        } catch {
            setCopyStatus('Could not copy. Select the result and copy it manually.');
        }
    }

    return (
        <section ref={card} aria-label="Converter" className="mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl overflow-hidden">
            <div className="p-5 sm:p-6 space-y-4">
                {page.fields && <><div className="grid gap-3 sm:grid-cols-2">{page.fields.map(field => (
                    <div key={field.name}>
                        <label htmlFor={`field-${field.name}`} className="block text-sm font-bold text-slate-200">{field.label}</label>
                        <select id={`field-${field.name}`} value={options[field.name]} onChange={event => { setOptions({ ...options, [field.name]: event.target.value }); setCopyStatus(''); }} className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400">
                            {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                    </div>
                ))}</div>{canSwap && <button type="button" onClick={swap} className="inline-flex items-center gap-2 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"><ArrowLeftRight className="w-3.5 h-3.5" /> Swap {options.mode ? 'direction' : id === 'arbitrary-base' ? 'bases' : 'units'}</button>}</>}
                <div>
                    <div className="flex items-center justify-between gap-3">
                        <label htmlFor="tool-input" className="text-sm font-bold text-slate-200">{page.inputLabel}</label>
                        <div className="flex items-center gap-3">
                            <button type="button" onClick={() => { edit(''); input.current?.focus(); }} className="text-xs font-semibold text-slate-400 hover:text-slate-200">Clear</button>
                            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-200"><RotateCcw className="w-3.5 h-3.5" /> Reset example</button>
                        </div>
                    </div>
                    <textarea id="tool-input" ref={input} value={value} onChange={event => edit(event.target.value)} aria-invalid={Boolean(error)} aria-describedby="tool-help tool-error" maxLength={4096} rows={id === 'ascii-converter' || id === 'url-encoder' || id === 'hex-dump' ? 3 : 2} spellCheck={false} className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 font-mono text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400" />
                    <p id="tool-help" className="mt-2 text-xs leading-relaxed text-slate-400">{page.inputHelp}</p>
                    {showPicker && <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-300">Choose a color <input type="color" value={'#' + value.trim().replace(/^#/, '')} onChange={event => edit(event.target.value)} className="h-8 w-12 cursor-pointer rounded border border-slate-700 bg-slate-950" /></label>}
                </div>
                {page.inputs && <div className="grid gap-3 sm:grid-cols-2">{page.inputs.map(field => (
                    <div key={field.name}>
                        <label htmlFor={`field-${field.name}`} className="block text-sm font-bold text-slate-200">{field.label}</label>
                        <input id={`field-${field.name}`} type="text" inputMode="decimal" maxLength={256} value={options[field.name]} onChange={event => { setOptions({ ...options, [field.name]: event.target.value }); setCopyStatus(''); }} aria-describedby="tool-error" className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400" />
                        {field.help && <p className="mt-2 text-xs text-slate-400">{field.help}</p>}
                    </div>
                ))}</div>}
                <p id="tool-error" role="status" className="text-xs text-rose-400">{error}</p>
            </div>
            <div className="border-t border-slate-800 bg-slate-950/40 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-bold text-slate-200">Results</h2>
                    {color && <div className="flex items-center gap-2 text-xs text-slate-400"><span aria-hidden="true" className="w-6 h-6 rounded border border-slate-600" style={{ backgroundColor: color }} />{color}</div>}
                </div>
                {outputs.length === 0 && <p className="text-sm text-slate-500">{error ? 'Fix the input to see results.' : 'Enter a value to see results.'}</p>}
                {outputs.map(output => (
                    <div key={output.label} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="text-xs font-semibold text-slate-400">{output.label}</h3>
                            <button type="button" onClick={() => copy(output.label, output.value)} disabled={(id === 'data-size' || id === 'data-rate') && output.value.endsWith('…')} aria-label={`Copy ${output.label}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200 disabled:opacity-40 disabled:cursor-not-allowed">{copyStatus === `${output.label} copied.` ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />} Copy</button>
                        </div>
                        <pre className={`mt-2 font-mono text-sm text-sky-300 ${id === 'hex-dump' ? 'overflow-x-auto whitespace-pre' : 'whitespace-pre-wrap break-all'}`}>{output.value}</pre>
                    </div>
                ))}
                <p role="status" className="min-h-4 text-xs text-slate-400">{copyStatus || (outputs.length ? `Calculated locally in your browser.${page.rounded ? ' Numeric results may be rounded to 8 significant digits.' : ''}` : '')}</p>
            </div>
        </section>
    );
}
