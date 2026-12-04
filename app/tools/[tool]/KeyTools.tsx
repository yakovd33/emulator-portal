'use client';

import { useState } from 'react';
import { ArrowLeftRight, Clipboard } from 'lucide-react';
import { calculateCipher, calculateHmac, decodeJwt, jwtTime, type Cipher, type KeyToolId } from '../../../lib/key-tools';
import { compareHash } from '../../../lib/hashes';
import { generateIdentifier, inspectIdentifier, type IdentifierKind } from '../../../lib/identifiers';
import { useSwapAnimation } from '../../converter/useSwapAnimation';
import PasswordTools from './PasswordTools';

const fieldClass = 'mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400';
const cardClass = 'mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl p-5 sm:p-6 space-y-5';
const noteClass = 'rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200';

function Output({ label, value }: { label: string; value: string }) {
    const [status, setStatus] = useState('');
    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
            setStatus('Copied.');
        } catch {
            setStatus('Could not copy. Select the result and copy it manually.');
        }
    }
    return <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-xs font-semibold text-slate-400">{label}</h2><button type="button" onClick={copy} className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300"><Clipboard className="w-3.5 h-3.5" /> Copy</button></div>
        <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-sm text-sky-300">{value}</pre>
        <p role="status" className="text-xs text-slate-400">{status}</p>
    </div>;
}

function HmacTool() {
    const [algorithm, setAlgorithm] = useState<'sha256' | 'sha512'>('sha256');
    const [key, setKey] = useState('key');
    const [message, setMessage] = useState('The quick brown fox jumps over the lazy dog');
    const [keyMode, setKeyMode] = useState<'text' | 'hex'>('text');
    const [messageMode, setMessageMode] = useState<'text' | 'hex'>('text');
    const [showKey, setShowKey] = useState(false);
    const [expected, setExpected] = useState('');
    const result = calculateHmac(algorithm, key, keyMode, message, messageMode);
    const comparison = result.value === undefined ? null : compareHash(expected, result.value);
    return <section aria-label="HMAC calculator" className={cardClass}>
        <p className={noteClass}>Use test data rather than production secrets. A tag authenticates data only when verified with the correct secret key.</p>
        <label className="block text-sm font-bold text-slate-200">Hash algorithm
            <select className={fieldClass} value={algorithm} onChange={event => setAlgorithm(event.target.value === 'sha512' ? 'sha512' : 'sha256')}><option value="sha256">HMAC-SHA-256</option><option value="sha512">HMAC-SHA-512</option></select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-200">Key format<select className={fieldClass} value={keyMode} onChange={event => setKeyMode(event.target.value === 'hex' ? 'hex' : 'text')}><option value="text">UTF-8 text</option><option value="hex">Hex bytes</option></select></label>
            <label className="text-sm font-bold text-slate-200">Message format<select className={fieldClass} value={messageMode} onChange={event => setMessageMode(event.target.value === 'hex' ? 'hex' : 'text')}><option value="text">UTF-8 text</option><option value="hex">Hex bytes</option></select></label>
        </div>
        <label className="block text-sm font-bold text-slate-200">Secret key<input type={showKey ? 'text' : 'password'} value={key} onChange={event => setKey(event.target.value)} autoComplete="off" maxLength={4096} spellCheck={false} className={fieldClass + ' font-mono'} /></label>
        <label className="block text-sm text-slate-300"><input type="checkbox" checked={showKey} onChange={event => setShowKey(event.target.checked)} /> Show key</label>
        <label className="block text-sm font-bold text-slate-200">Message<textarea value={message} onChange={event => setMessage(event.target.value)} rows={4} maxLength={4096} spellCheck={false} className={fieldClass + ' font-mono'} /></label>
        <p className="text-xs text-slate-400">Text is UTF-8. Textarea line endings are normalized to LF; hex mode accepts byte pairs and an empty input.</p>
        <label className="block text-sm font-bold text-slate-200">Expected tag (optional)<input value={expected} onChange={event => setExpected(event.target.value)} maxLength={128} spellCheck={false} aria-invalid={comparison === 'invalid'} className={fieldClass + ' font-mono'} /></label>
        {result.error !== undefined ? <p role="alert" className="text-sm text-rose-400">{result.error}</p> : <Output label="HMAC tag (hex)" value={result.value} />}
        {comparison === 'invalid' && <p role="status" className="text-sm text-rose-400">Enter a full {result.value?.length}-character hexadecimal tag.</p>}
        {comparison === 'match' && <p role="status" className="text-sm font-semibold text-emerald-300">Tag matches.</p>}
        {comparison === 'mismatch' && <p role="status" className="text-sm font-semibold text-rose-300">Tag does not match.</p>}
    </section>;
}

function JwtTool() {
    const [token, setToken] = useState('');
    const result = token.trim() ? decodeJwt(token) : null;
    return <section aria-label="JWT decoder" className={cardClass}>
        <p className={noteClass}><strong>Not verified.</strong> This decoder does not validate signatures or claims. Never treat decoded data as trusted.</p>
        <label className="block text-sm font-bold text-slate-200">Compact JWT<textarea value={token} onChange={event => setToken(event.target.value)} rows={5} maxLength={16384} spellCheck={false} autoComplete="off" className={fieldClass + ' font-mono'} placeholder="header.payload.signature" /></label>
        <p className="text-xs text-slate-400">Processing stays in this browser. Avoid pasting production tokens or sensitive claims.</p>
        {result?.error && <p role="alert" className="text-sm text-rose-400">{result.error}</p>}
        {result?.header && result.payload && <>
            <Output label="Unverified header" value={JSON.stringify(result.header, null, 2)} />
            <Output label="Unverified payload" value={JSON.stringify(result.payload, null, 2)} />
            {(['iat', 'nbf', 'exp'] as const).some(name => jwtTime(result.payload[name]) !== null) && <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <h2 className="text-xs font-semibold text-slate-400">Time claims (UTC, not validated)</h2>
                <ul className="mt-2 space-y-1 text-sm text-slate-300">{(['iat', 'nbf', 'exp'] as const).map(name => {
                    const time = jwtTime(result.payload[name]);
                    return time ? <li key={name}>{name}: {time}</li> : null;
                })}</ul>
            </div>}
        </>}
    </section>;
}

const identifierOptions: { value: IdentifierKind; label: string }[] = [
    { value: 'uuid-v1', label: 'UUID v1' }, { value: 'uuid-v4', label: 'UUID v4' },
    { value: 'uuid-v7', label: 'UUID v7' }, { value: 'ulid', label: 'ULID' }
];

function IdentifierTool() {
    const [kind, setKind] = useState<IdentifierKind>('uuid-v4');
    const [generated, setGenerated] = useState('');
    const [input, setInput] = useState('');
    const [error, setError] = useState('');
    const inspection = input.trim() ? inspectIdentifier(input) : null;
    function generate() {
        if (!globalThis.crypto?.getRandomValues) { setError('Secure browser randomness is not available.'); return; }
        try {
            const random = globalThis.crypto.getRandomValues(new Uint8Array(16));
            const value = generateIdentifier(kind, Date.now(), random);
            setGenerated(value); setInput(value); setError('');
        } catch (issue) {
            if (!(issue instanceof Error)) throw issue;
            setError('Could not generate an identifier with secure randomness.');
        }
    }
    return <section aria-label="Identifier generator" className={cardClass}>
        <label className="block text-sm font-bold text-slate-200">Identifier type<select value={kind} onChange={event => {
            const option = identifierOptions.find(item => item.value === event.target.value);
            if (option) setKind(option.value);
        }} className={fieldClass}>{identifierOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <button type="button" onClick={generate} className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-4 py-2 text-sm font-semibold text-sky-300">Generate identifier</button>
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        {generated && <Output label="Generated identifier" value={generated} />}
        <label className="block text-sm font-bold text-slate-200">Inspect an identifier<input value={input} onChange={event => setInput(event.target.value)} maxLength={64} spellCheck={false} className={fieldClass + ' font-mono'} placeholder="UUID or ULID" /></label>
        {inspection?.error && <p role="status" className="text-sm text-rose-400">{inspection.error}</p>}
        {inspection?.kind && <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm text-slate-300"><p>Type: {inspection.kind}</p><p className="mt-2">Timestamp: {inspection.timestamp ?? 'Not available'}</p></div>}
        <p className="text-xs text-slate-400">v1 uses a random multicast node, not a MAC address. v1, v7 and ULID expose timestamps; v7 and ULID are not monotonic within a millisecond.</p>
    </section>;
}

const cipherOptions: { value: Cipher; label: string }[] = [
    { value: 'caesar', label: 'Caesar' }, { value: 'rot13', label: 'ROT13' },
    { value: 'vigenere', label: 'Vigenère' }, { value: 'xor', label: 'Repeating-key XOR' }
];

function CipherTool() {
    const [cipher, setCipher] = useState<Cipher>('caesar');
    const [direction, setDirection] = useState<'encode' | 'decode'>('encode');
    const [input, setInput] = useState('HELLO WORLD');
    const [key, setKey] = useState('KEY');
    const [shift, setShift] = useState('3');
    const { card, animateSwap } = useSwapAnimation();
    const result = calculateCipher(cipher, direction, input, key, shift);
    function swap() {
        if (result.value === undefined) return;
        setInput(result.value);
        setDirection(direction === 'encode' ? 'decode' : 'encode');
        animateSwap();
    }
    return <section ref={card} aria-label="Cipher visualizer" className={cardClass}>
        <p className={noteClass}>These ciphers are educational and are not suitable for protecting sensitive data.</p>
        <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-200">Cipher<select className={fieldClass} value={cipher} onChange={event => {
                const option = cipherOptions.find(item => item.value === event.target.value);
                if (option) setCipher(option.value);
            }}>{cipherOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            <label className="text-sm font-bold text-slate-200">Direction<select className={fieldClass} value={direction} onChange={event => setDirection(event.target.value === 'decode' ? 'decode' : 'encode')}><option value="encode">Encode</option><option value="decode">Decode</option></select></label>
        </div>
        <button type="button" onClick={swap} disabled={result.value === undefined} className="inline-flex items-center gap-2 rounded-lg border border-sky-500/35 px-3 py-2 text-xs font-semibold text-sky-300 disabled:opacity-40"><ArrowLeftRight className="w-3.5 h-3.5" /> Swap direction</button>
        {cipher === 'caesar' && <label className="block text-sm font-bold text-slate-200">Shift<input value={shift} onChange={event => setShift(event.target.value)} inputMode="numeric" maxLength={18} className={fieldClass + ' font-mono'} /></label>}
        {(cipher === 'vigenere' || cipher === 'xor') && <label className="block text-sm font-bold text-slate-200">{cipher === 'vigenere' ? 'Alphabetic key' : 'UTF-8 key'}<input value={key} onChange={event => setKey(event.target.value)} autoComplete="off" maxLength={4096} className={fieldClass + ' font-mono'} /></label>}
        <label className="block text-sm font-bold text-slate-200">{cipher === 'xor' && direction === 'decode' ? 'Hexadecimal ciphertext' : 'Text input'}<textarea value={input} onChange={event => setInput(event.target.value)} rows={4} maxLength={16384} spellCheck={false} className={fieldClass + ' font-mono'} /></label>
        <p className="text-xs text-slate-400">Letter ciphers leave non-ASCII letters and punctuation unchanged. XOR works on UTF-8 bytes and is limited to 4,096 bytes.</p>
        {result.error !== undefined ? <p role="alert" className="text-sm text-rose-400">{result.error}</p> : <Output label={cipher === 'xor' && direction === 'encode' ? 'Hexadecimal output' : 'Text output'} value={result.value} />}
    </section>;
}

export default function KeyTools({ id }: { id: KeyToolId }) {
    if (id === 'hmac-generator') return <HmacTool />;
    if (id === 'jwt-decoder') return <JwtTool />;
    if (id === 'uuid-generator') return <IdentifierTool />;
    if (id === 'classical-ciphers') return <CipherTool />;
    return <PasswordTools id={id} />;
}
