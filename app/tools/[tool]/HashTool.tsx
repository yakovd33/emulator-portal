'use client';

import { useEffect, useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { Clipboard, Upload } from 'lucide-react';
import { algorithmLabels, hashToolAlgorithms, type HashAlgorithm, type HashToolId } from '../../../lib/hash-tool-config';
import { compareHash, createHasher, hashBytes, hashDigest } from '../../../lib/hashes';

const CHUNK_SIZE = 256 * 1024;
const fieldClass = 'mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400';

type FileState = {
    file: File;
    algorithm: HashAlgorithm;
    processed: number;
    status: 'working' | 'done' | 'error';
    digest?: string;
};

export default function HashTool({ id }: { id: HashToolId }) {
    const options: readonly HashAlgorithm[] = hashToolAlgorithms[id];
    const [algorithm, setAlgorithm] = useState<HashAlgorithm>(options[0]);
    const [source, setSource] = useState<'text' | 'file'>(id === 'file-checksum' ? 'file' : 'text');
    const [text, setText] = useState('abc');
    const [file, setFile] = useState<File | null>(null);
    const [fileState, setFileState] = useState<FileState | null>(null);
    const [fileError, setFileError] = useState('');
    const [expected, setExpected] = useState('');
    const [copyStatus, setCopyStatus] = useState('');

    const invalidText = [...text].some(char => {
        const code = char.codePointAt(0)!;
        return code >= 0xD800 && code <= 0xDFFF;
    });
    const textBytes = useMemo(() => invalidText ? null : new TextEncoder().encode(text), [text, invalidText]);
    const textDigest = useMemo(() => source === 'text' && textBytes ? hashBytes(algorithm, textBytes) : null, [algorithm, source, textBytes]);

    useEffect(() => {
        if (source !== 'file' || !file) return;
        const selectedFile = file;
        let active = true;
        setFileState({ file: selectedFile, algorithm, processed: 0, status: 'working' });
        async function run() {
            let hasher: ReturnType<typeof createHasher> | undefined;
            let finished = false;
            try {
                hasher = createHasher(algorithm);
                for (let offset = 0; offset < selectedFile.size; offset += CHUNK_SIZE) {
                    const chunk = await selectedFile.slice(offset, offset + CHUNK_SIZE).arrayBuffer();
                    if (!active) return;
                    hasher.update(new Uint8Array(chunk));
                    const processed = Math.min(offset + CHUNK_SIZE, selectedFile.size);
                    setFileState({ file: selectedFile, algorithm, processed, status: 'working' });
                    await new Promise<void>(resolve => setTimeout(resolve, 0));
                    if (!active) return;
                }
                const digest = hashDigest(hasher);
                finished = true;
                if (active) setFileState({ file: selectedFile, algorithm, processed: selectedFile.size, status: 'done', digest });
            } catch {
                if (active) setFileState({ file: selectedFile, algorithm, processed: 0, status: 'error' });
            } finally {
                if (!finished) hasher?.destroy();
            }
        }
        void run();
        return () => { active = false; };
    }, [algorithm, file, source]);

    const currentFileState = fileState?.file === file && fileState.algorithm === algorithm ? fileState : null;
    const digest = source === 'text' ? textDigest : currentFileState?.status === 'done' ? currentFileState.digest ?? null : null;
    const comparison = digest === null ? null : compareHash(expected, digest);
    const legacy = algorithm === 'md5' || algorithm === 'sha1';

    function selectFile(files: FileList | null) {
        setCopyStatus('');
        if (!files || files.length === 0) return;
        if (files.length !== 1) {
            setFile(null);
            setFileError('Choose exactly one file.');
            return;
        }
        setFileError('');
        setFile(files[0]);
    }

    function drop(event: DragEvent<HTMLLabelElement>) {
        event.preventDefault();
        selectFile(event.dataTransfer.files);
    }

    async function copy() {
        if (digest === null) return;
        try {
            await navigator.clipboard.writeText(digest);
            setCopyStatus('Digest copied.');
        } catch {
            setCopyStatus('Could not copy. Select the digest and copy it manually.');
        }
    }

    return <section aria-label="Hash calculator" className="mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl p-5 sm:p-6 space-y-5">
        {options.length > 1 && <label className="block text-sm font-bold text-slate-200">Algorithm
            <select className={fieldClass} value={algorithm} onChange={event => {
                const next = options.find(option => option === event.target.value);
                if (next) { setAlgorithm(next); setCopyStatus(''); }
            }}>
                {options.map(option => <option key={option} value={option}>{algorithmLabels[option]}</option>)}
            </select>
        </label>}
        {legacy && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{algorithmLabels[algorithm]} has practical collision attacks. Prefer SHA-256 for security-sensitive checks when possible.</p>}
        {id !== 'file-checksum' && <div className="flex flex-wrap gap-2" aria-label="Input type">
            <button type="button" aria-pressed={source === 'text'} onClick={() => { setSource('text'); setCopyStatus(''); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${source === 'text' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>Text</button>
            <button type="button" aria-pressed={source === 'file'} onClick={() => { setSource('file'); setCopyStatus(''); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${source === 'file' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>File</button>
        </div>}
        {source === 'text' ? <div>
            <div className="flex justify-between gap-3"><label htmlFor="hash-text" className="text-sm font-bold text-slate-200">Text (UTF-8)</label><button type="button" onClick={() => { setText(''); setCopyStatus(''); }} className="text-xs font-semibold text-slate-400 hover:text-slate-200">Clear</button></div>
            <textarea id="hash-text" value={text} onChange={event => { setText(event.target.value); setCopyStatus(''); }} maxLength={100000} rows={5} spellCheck={false} aria-invalid={invalidText} className={fieldClass + ' font-mono'} />
            <p className="mt-2 text-xs text-slate-400">{textBytes ? `${textBytes.length.toLocaleString('en-US')} UTF-8 bytes.` : 'Invalid Unicode text.'} Whitespace is included; the text box normalizes line endings to LF. No Unicode normalization is applied.</p>
            {invalidText && <p role="alert" className="mt-2 text-sm text-rose-400">Text contains an unpaired UTF-16 surrogate.</p>}
        </div> : <div>
            <label onDragOver={event => event.preventDefault()} onDrop={drop} className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-slate-600 bg-slate-950/50 p-6 text-center hover:border-sky-400 focus-within:ring-2 focus-within:ring-sky-400">
                <Upload aria-hidden="true" className="h-6 w-6 text-sky-400" />
                <span className="text-sm font-semibold text-slate-200">Drop one file here or choose a file</span>
                <span className="text-xs text-slate-400">Processed locally in chunks, without uploading</span>
                <input type="file" className="sr-only" onChange={event => { selectFile(event.currentTarget.files); event.currentTarget.value = ''; }} />
            </label>
            {file && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-300">
                <span className="break-all">{file.name} <span className="text-slate-500">({file.size.toLocaleString()} bytes)</span></span>
                <button type="button" onClick={() => { setFile(null); setFileError(''); setCopyStatus(''); }} className="text-xs font-semibold text-sky-300">{currentFileState?.status === 'working' ? 'Cancel' : 'Remove file'}</button>
            </div>}
            {fileError && <p role="alert" className="mt-2 text-sm text-rose-400">{fileError}</p>}
            {file && (!currentFileState || currentFileState.status === 'working') && <div className="mt-3">
                <label htmlFor="hash-progress" className="text-xs text-slate-400">Hashing file… {Math.round((currentFileState?.processed ?? 0) / (file.size || 1) * 100)}%</label>
                <progress id="hash-progress" max={file.size || 1} value={currentFileState?.processed ?? 0} className="mt-2 block w-full" />
            </div>}
            {currentFileState?.status === 'error' && <p role="alert" className="mt-2 text-sm text-rose-400">Could not read or hash this file. Select it again and retry.</p>}
        </div>}
        <div>
            <label htmlFor="expected-hash" className="block text-sm font-bold text-slate-200">Expected digest {id === 'file-checksum' ? '' : '(optional)'}</label>
            <input id="expected-hash" value={expected} onChange={event => setExpected(event.target.value)} autoComplete="off" spellCheck={false} placeholder={`Paste the full ${algorithmLabels[algorithm]} hex digest`} className={fieldClass + ' font-mono'} aria-invalid={comparison === 'invalid'} />
            <p className="mt-2 text-xs text-slate-400">Use a checksum from a trusted source. Hexadecimal is case-insensitive.</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-200">{algorithmLabels[algorithm]} digest</h2>
                <button type="button" onClick={copy} disabled={digest === null} className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 disabled:opacity-40"><Clipboard className="w-3.5 h-3.5" /> Copy</button>
            </div>
            {digest !== null ? <pre className="mt-3 whitespace-pre-wrap break-all font-mono text-sm text-sky-300">{digest}</pre> : <p className="mt-3 text-sm text-slate-500">{source === 'file' && !file ? 'Choose a file to calculate its digest.' : 'The digest is not available yet.'}</p>}
            <p role="status" className="mt-3 text-xs text-slate-400">{copyStatus}</p>
        </div>
        {comparison === 'invalid' && <p role="status" className="text-sm text-rose-400">Enter exactly {digest?.length} hexadecimal characters for {algorithmLabels[algorithm]}.</p>}
        {comparison === 'match' && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-300">Digest matches the expected value.</p>}
        {comparison === 'mismatch' && <p role="status" className="rounded-xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-300">Digest does not match the expected value.</p>}
        {id === 'file-checksum' && comparison === 'empty' && <p role="status" className="text-sm text-slate-400">Enter an expected digest to verify this file.</p>}
        <p className="text-xs leading-relaxed text-slate-400">Hashes are not encryption or password-storage tools. A matching checksum does not authenticate a file unless the expected value is trusted.</p>
    </section>;
}
