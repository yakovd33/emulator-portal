'use client';

import { useEffect, useState } from 'react';
import type { WebField, WebToolId } from '../../../lib/web-tool-pages';
import { MapInputs, BitButtons } from './LogicInputs';
import type { EngineeringId } from '../../../lib/engineering-pages';

type Reply = { results?: Record<string, string>; error?: string };

export default function WebTool({ id, fields }: { id: WebToolId | EngineeringId; fields: WebField[] }) {
    const defaults = () => fields.map(field => field.initial);
    const [values, setValues] = useState(defaults);
    const [reply, setReply] = useState<Reply>({});
    const [copyStatus, setCopyStatus] = useState('');

    useEffect(() => {
        let worker: Worker | undefined;
        let timeout: ReturnType<typeof setTimeout>;
        setReply({});
        setCopyStatus('');
        const debounce = setTimeout(() => {
            worker = new Worker(new URL('./web-tools.worker.ts', import.meta.url));
            timeout = setTimeout(() => {
                worker?.terminate();
                setReply({ error: 'Calculation timed out. Try a smaller input or a simpler expression.' });
            }, 6000);
            worker.onmessage = (event: MessageEvent<Reply>) => {
                clearTimeout(timeout);
                setReply(event.data);
                worker?.terminate();
            };
            worker.onerror = () => {
                clearTimeout(timeout);
                setReply({ error: 'Could not run the calculator. Reload the page and try again.' });
                worker?.terminate();
            };
            worker.postMessage({ id, values });
        }, 180);
        return () => { clearTimeout(debounce); clearTimeout(timeout); worker?.terminate(); };
    }, [id, values]);

    async function copy(label: string, value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setCopyStatus(label + ' copied.');
        } catch {
            setCopyStatus('Select the result and copy it manually.');
        }
    }

    const control = 'mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400';
    return <section aria-label="Calculator" className="mt-7 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-xl">
        <div className="space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
                <h2 className="font-bold text-slate-100">Inputs</h2>
                <button onClick={() => setValues(defaults())} className="text-sm text-sky-300">Reset example</button>
            </div>
            {id.startsWith('kmap-') && <MapInputs width={Number(id.slice(-1))} values={values} change={setValues} />}
            {id === 'bit-flipper' && <BitButtons width={Number(values[0])} word={values[1]} change={word => setValues([values[0],word])} />}
            {(id === 'resistor-four-band' || id === 'resistor-precision') &&
                <div role="img" aria-label={'Resistor bands: ' + values.filter(color => color !== 'Absent').join(', ')} className="flex items-center justify-center py-3">
                    <span className="h-1 w-10 bg-slate-400" />
                    <div className="flex h-12 items-stretch justify-center gap-2 overflow-hidden rounded-2xl border border-amber-800 bg-amber-100 px-5">
                        {values.map((color, index) => color !== 'Absent' && <span key={index} className="w-3 border-x border-black/15" style={{ backgroundColor: color.toLowerCase() }} />)}
                    </div>
                    <span className="h-1 w-10 bg-slate-400" />
                </div>}
            <div className={fields.length > 3 ? 'grid gap-4 sm:grid-cols-2' : 'space-y-4'}>
                {fields.map((field, index) => {
                    const props = {
                        id: 'web-input-' + index, className: control, value: values[index],
                        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
                            setValues(values.map((v, i) => i === index ? e.target.value : v))
                    };
                    return <div key={field.label}>
                        <label htmlFor={props.id} className="text-sm font-bold text-slate-200">{field.label}</label>
                        {field.choices ? <select {...props}>{field.choices.map(choice => <option key={choice}>{choice}</option>)}</select> :
                            field.rows ? <textarea {...props} rows={field.rows} spellCheck={false} /> : <input {...props} spellCheck={false} />}
                    </div>;
                })}
            </div>
        </div>
        <div className="space-y-4 border-t border-slate-800 bg-slate-950/40 p-5 sm:p-6">
            <h2 className="font-bold text-slate-100">Results</h2>
            <p role="status" className={reply.error ? 'text-sm text-rose-300' : 'text-sm text-slate-400'}>
                {reply.error || (reply.results ? copyStatus : 'Calculating…')}
            </p>
            {Object.entries(reply.results ?? {}).map(([label, value]) => <div key={label} className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="flex justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-300">{label}</h3>
                    <button aria-label={'Copy ' + label} className="text-sm text-sky-300" onClick={() => copy(label, value)}>Copy</button>
                </div>
                {label === 'Sign | exponent | fraction' ? <div className="mt-3 flex flex-wrap gap-2">
                    {value.split(' | ').map((bits, i) => <div key={i} className={'min-w-0 rounded p-2 ' + ['bg-violet-950 text-violet-200','bg-sky-950 text-sky-200','bg-emerald-950 text-emerald-200'][i]}>
                        <span className="block text-xs">{['Sign','Exponent','Fraction'][i]} · {bits.length} {bits.length === 1 ? 'bit' : 'bits'}</span>
                        <code className="break-all">{bits}</code>
                    </div>)}
                </div> : <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words text-sm text-sky-300">{value}</pre>}
            </div>)}
        </div>
    </section>;
}
