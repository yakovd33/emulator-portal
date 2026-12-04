'use client';

import { useRef, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { decodeBase64, encodeBase64, MAX_BASE64_BYTES, utf8Text } from '../../../lib/base64';
import { useSwapAnimation } from '../../converter/useSwapAnimation';

export default function Base64Tool() {
    const [mode, setMode] = useState<'encode' | 'decode'>('encode');
    const [source, setSource] = useState<'text' | 'file'>('text');
    const [text, setText] = useState('Hi');
    const [fileEncoded, setFileEncoded] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    const [loading, setLoading] = useState(false);
    const sequence = useRef(0);
    const { card, animateSwap } = useSwapAnimation();
    const bytes = mode === 'decode' ? decodeBase64(text) : null;
    const invalidUnicode = [...text].some(char => {
        const code = char.codePointAt(0)!;
        return code >= 0xD800 && code <= 0xDFFF;
    });
    const textBytes = mode === 'encode' && source === 'text' && !invalidUnicode ? new TextEncoder().encode(text) : null;
    const encoded = mode === 'encode' ? source === 'file' ? fileEncoded : textBytes && textBytes.length <= MAX_BASE64_BYTES ? encodeBase64(textBytes) : null : null;
    const decoded = bytes ? utf8Text(bytes) : null;
    const validation = error || (mode === 'decode' && text && !bytes ? 'Enter valid canonical Base64 with padding (up to 1 MiB decoded).' : mode === 'encode' && source === 'text' && invalidUnicode ? 'The text contains an unpaired UTF-16 surrogate.' : mode === 'encode' && textBytes && textBytes.length > MAX_BASE64_BYTES ? 'Text is limited to 1 MiB of UTF-8 bytes.' : '');

    async function readFile(file: File | undefined) {
        const current = ++sequence.current;
        setFileEncoded(null); setError(''); setStatus(''); setLoading(false);
        if (!file) return;
        if (file.size > MAX_BASE64_BYTES) { setError('Choose a file no larger than 1 MiB.'); return; }
        setLoading(true);
        try {
            const data = await file.arrayBuffer();
            if (current === sequence.current) setFileEncoded(encodeBase64(new Uint8Array(data)));
        } catch {
            if (current === sequence.current) setError('Could not read the file. Try selecting it again.');
        } finally {
            if (current === sequence.current) setLoading(false);
        }
    }
    async function readEncodedFile(file: File | undefined) {
        const current = ++sequence.current;
        setError(''); setStatus(''); setLoading(false);
        if (!file) return;
        if (file.size > Math.ceil(MAX_BASE64_BYTES / 3) * 4 + 4096) { setError('The Base64 text file is too large.'); return; }
        setLoading(true);
        try {
            const content = utf8Text(new Uint8Array(await file.arrayBuffer()));
            if (current === sequence.current) {
                if (content === null) setError('The selected file is not valid UTF-8 text.');
                else setText(content);
            }
        } catch {
            if (current === sequence.current) setError('Could not read the file. Try selecting it again.');
        } finally {
            if (current === sequence.current) setLoading(false);
        }
    }
    function swap() {
        if (loading) { setStatus('Wait for the file to finish loading before swapping.'); return; }
        if (mode === 'encode') {
            if (encoded === null) { setStatus('Enter valid text or select a file before swapping.'); return; }
            setText(encoded); setMode('decode');
        } else {
            if (!bytes || decoded === null) { setStatus('Only valid UTF-8 text can be swapped into text encoding. Download binary data instead.'); return; }
            setText(decoded); setMode('encode'); setSource('text');
        }
        setError(''); setStatus(''); animateSwap();
    }
    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setStatus('Copied.');
        } catch {
            setStatus('Could not copy. Select the result and copy it manually.');
        }
    }
    function download() {
        if (!bytes) return;
        const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/octet-stream' }));
        const link = document.createElement('a');
        link.href = url; link.download = 'decoded.bin'; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return <section ref={card} aria-label="Base64 converter" className="mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={mode === 'encode'} onClick={() => { ++sequence.current; setLoading(false); setMode('encode'); setError(''); setStatus(''); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'encode' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>Encode</button>
            <button type="button" aria-pressed={mode === 'decode'} onClick={() => { ++sequence.current; setLoading(false); setMode('decode'); setError(''); setStatus(''); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'decode' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>Decode</button>
            <button type="button" onClick={swap} className="inline-flex items-center gap-2 rounded-lg border border-sky-500/35 px-3 py-2 text-xs font-semibold text-sky-300"><ArrowLeftRight className="w-3.5 h-3.5" /> Swap direction</button>
        </div>
        {mode === 'encode' && <label className="block text-sm font-bold text-slate-200">Input type
            <select value={source} onChange={event => { ++sequence.current; setLoading(false); setSource(event.target.value as 'text' | 'file'); setError(''); setStatus(''); }} className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100"><option value="text">UTF-8 text</option><option value="file">File</option></select>
        </label>}
        {mode === 'decode' && <label className="block text-sm font-bold text-slate-200">Or load a Base64 text file
            <input type="file" accept=".txt,.b64,text/plain" onChange={event => readEncodedFile(event.target.files?.[0])} className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100" />
        </label>}
        {mode === 'encode' && source === 'file' ? <label className="block text-sm font-bold text-slate-200">File (maximum 1 MiB)
            <input type="file" onChange={event => readFile(event.target.files?.[0])} className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100" />
        </label> : <label className="block text-sm font-bold text-slate-200">{mode === 'encode' ? 'Text' : 'Base64'}
            <textarea value={text} onChange={event => { ++sequence.current; setLoading(false); setText(event.target.value); setError(''); setStatus(''); }} maxLength={Math.ceil(MAX_BASE64_BYTES / 3) * 4 + 4096} rows={5} spellCheck={false} className="mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 font-mono text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400" />
        </label>}
        <p className="text-xs text-slate-400">Files and text are processed locally. Base64 decoding accepts whitespace and requires canonical padding. Maximum decoded size: 1 MiB.</p>
        {loading && <p role="status" className="text-sm text-slate-400">Reading file…</p>}
        {validation && <p role="alert" className="text-sm text-rose-400">{validation}</p>}
        {mode === 'encode' && encoded !== null && !validation && !loading && <Result label="Base64" value={encoded} onCopy={() => copy(encoded)} />}
        {mode === 'decode' && bytes && !validation && !loading && <>
            <p className="text-sm text-slate-300">{bytes.length} decoded bytes</p>
            {decoded !== null ? <Result label="UTF-8 text" value={decoded} onCopy={() => copy(decoded)} /> : <p className="text-sm text-amber-300">The decoded bytes are not valid UTF-8. Download the binary data instead.</p>}
            <button type="button" onClick={download} className="rounded-lg bg-sky-500/20 border border-sky-500/40 px-3 py-2 text-sm font-semibold text-sky-300">Download decoded file</button>
        </>}
        <p role="status" className="min-h-4 text-xs text-slate-400">{status}</p>
    </section>;
}

function Result({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
    return <div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="flex justify-between gap-3"><h2 className="text-xs font-semibold text-slate-400">{label}</h2><button type="button" onClick={onCopy} className="text-xs font-semibold text-sky-300">Copy</button></div><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-sm text-sky-300">{value}</pre></div>;
}
