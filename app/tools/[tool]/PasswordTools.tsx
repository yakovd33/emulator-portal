'use client';

import { useEffect, useRef, useState } from 'react';
import { compare, hash } from 'bcryptjs';
import { estimateEntropy, scientificFromLog, type CharacterPool } from '../../../lib/key-tools';
import { derivePbkdf2, parsePbkdf2Settings, validateBcryptHash, validateTestPassword } from '../../../lib/password-tools';

const fieldClass = 'mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400';
const cardClass = 'mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl p-5 sm:p-6 space-y-5';
const warningClass = 'rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200';
type Result = { type: 'value'; value: string } | { type: 'match'; matches: boolean };

function PasswordHashTool() {
    const [algorithm, setAlgorithm] = useState<'bcrypt' | 'pbkdf2'>('bcrypt');
    const [mode, setMode] = useState<'generate' | 'verify'>('generate');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [cost, setCost] = useState('10');
    const [bcryptHash, setBcryptHash] = useState('');
    const [salt, setSalt] = useState('');
    const [iterations, setIterations] = useState('600000');
    const [hashAlgorithm, setHashAlgorithm] = useState<'SHA-256' | 'SHA-512'>('SHA-256');
    const [expected, setExpected] = useState('');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<Result | null>(null);
    const [error, setError] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

    function clearResult() { setError(''); setResult(null); setCopyStatus(''); }
    function generateSalt() {
        if (!globalThis.crypto?.getRandomValues) { setError('Secure browser randomness is not available.'); return; }
        try {
            const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
            setSalt(Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''));
            clearResult();
        } catch (issue) {
            if (!(issue instanceof Error)) throw issue;
            setError('Could not generate a secure random salt.');
        }
    }
    async function run() {
        clearResult();
        const passwordError = validateTestPassword(password, algorithm === 'bcrypt');
        if (passwordError) { setError(passwordError); return; }
        if (algorithm === 'bcrypt') {
            if (mode === 'generate' && (!/^\d+$/.test(cost) || Number(cost) < 4 || Number(cost) > 16)) { setError('Bcrypt cost must be a whole number from 4 to 16.'); return; }
            if (mode === 'generate' && !globalThis.crypto?.getRandomValues) { setError('Secure browser randomness is not available.'); return; }
            if (mode === 'verify') {
                const issue = validateBcryptHash(bcryptHash.trim());
                if (issue) { setError(issue); return; }
            }
        } else {
            const settings = parsePbkdf2Settings(salt, iterations);
            if (settings.error) { setError(settings.error); return; }
            if (!globalThis.crypto?.subtle) { setError('Web Crypto is unavailable. Use HTTPS or localhost.'); return; }
            if (mode === 'verify' && !/^[0-9a-f]{64}$/i.test(expected.trim())) { setError('Enter the complete 64-digit hexadecimal derived key.'); return; }
        }
        setBusy(true);
        try {
            let next: Result;
            if (algorithm === 'bcrypt') {
                next = mode === 'generate'
                    ? { type: 'value', value: await hash(password, Number(cost)) }
                    : { type: 'match', matches: await compare(password, bcryptHash.trim()) };
            } else {
                const settings = parsePbkdf2Settings(salt, iterations);
                if (!settings.salt || settings.iterations === undefined) throw new Error('Invalid PBKDF2 settings.');
                const value = await derivePbkdf2(globalThis.crypto, password, settings.salt, settings.iterations, hashAlgorithm);
                next = mode === 'generate' ? { type: 'value', value } : { type: 'match', matches: value === expected.trim().toLowerCase() };
            }
            if (active.current) setResult(next);
        } catch {
            if (active.current) setError('Could not complete the calculation. Check the settings and try again.');
        } finally {
            if (active.current) setBusy(false);
        }
    }
    async function copy(value: string) {
        try { await navigator.clipboard.writeText(value); setCopyStatus('Copied.'); }
        catch { setCopyStatus('Could not copy. Select the result and copy it manually.'); }
    }
    return <section aria-label="Password hash tester" className={cardClass}>
        <p className={warningClass}>Use test values, not real passwords. This tool is not an authentication system.</p>
        <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-bold text-slate-200">Algorithm<select value={algorithm} onChange={event => { setAlgorithm(event.target.value === 'pbkdf2' ? 'pbkdf2' : 'bcrypt'); clearResult(); }} className={fieldClass}><option value="bcrypt">Bcrypt</option><option value="pbkdf2">PBKDF2</option></select></label>
                <label className="text-sm font-bold text-slate-200">Action<select value={mode} onChange={event => { setMode(event.target.value === 'verify' ? 'verify' : 'generate'); clearResult(); }} className={fieldClass}><option value="generate">Generate</option><option value="verify">Verify candidate</option></select></label>
            </div>
            <label className="block text-sm font-bold text-slate-200">Test password<input type={show ? 'text' : 'password'} value={password} onChange={event => { setPassword(event.target.value); clearResult(); }} maxLength={4096} autoComplete="off" spellCheck={false} className={fieldClass + ' font-mono'} /></label>
            <label className="block text-sm text-slate-300"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} /> Show test password</label>
            {algorithm === 'bcrypt' ? <>
                {mode === 'generate' ? <label className="block text-sm font-bold text-slate-200">Bcrypt cost (4–16)<input value={cost} onChange={event => { setCost(event.target.value); clearResult(); }} inputMode="numeric" maxLength={2} className={fieldClass + ' font-mono'} /></label>
                    : <label className="block text-sm font-bold text-slate-200">Bcrypt hash<input value={bcryptHash} onChange={event => { setBcryptHash(event.target.value); clearResult(); }} autoComplete="off" spellCheck={false} maxLength={60} className={fieldClass + ' font-mono'} /></label>}
                <p className="text-xs text-slate-400">Bcrypt uses a random salt when generating a hash; cost and salt are included in the hash. Inputs over 72 UTF-8 bytes are rejected.</p>
            </> : <>
                <label className="block text-sm font-bold text-slate-200">PBKDF2 hash<select value={hashAlgorithm} onChange={event => { setHashAlgorithm(event.target.value === 'SHA-512' ? 'SHA-512' : 'SHA-256'); clearResult(); }} className={fieldClass}><option>SHA-256</option><option>SHA-512</option></select></label>
                <label className="block text-sm font-bold text-slate-200">Salt (hexadecimal)<input value={salt} onChange={event => { setSalt(event.target.value); clearResult(); }} maxLength={191} spellCheck={false} className={fieldClass + ' font-mono'} /></label>
                <button type="button" onClick={generateSalt} className="rounded-lg border border-sky-500/35 px-3 py-2 text-xs font-semibold text-sky-300">Generate random 16-byte salt</button>
                <label className="block text-sm font-bold text-slate-200">Iterations (1–1,000,000)<input value={iterations} onChange={event => { setIterations(event.target.value); clearResult(); }} inputMode="numeric" maxLength={7} className={fieldClass + ' font-mono'} /></label>
                {mode === 'verify' && <label className="block text-sm font-bold text-slate-200">Expected 32-byte key (hex)<input value={expected} onChange={event => { setExpected(event.target.value); clearResult(); }} maxLength={64} spellCheck={false} className={fieldClass + ' font-mono'} /></label>}
                <p className="text-xs text-slate-400">Output is 32 bytes. Keep the salt, hash algorithm and iteration count with the result. For new uses, generate a unique random salt and tune the work factor.</p>
            </>}
            <button type="button" onClick={run} className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-4 py-2 text-sm font-semibold text-sky-300">{mode === 'generate' ? algorithm === 'bcrypt' ? 'Generate bcrypt hash' : 'Derive PBKDF2 key' : 'Verify candidate'}</button>
        </fieldset>
        {busy && <p role="status" className="text-sm text-slate-400">Calculating locally…</p>}
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        {result?.type === 'value' && <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
            <div className="flex items-center justify-between gap-3"><h2 className="text-xs font-semibold text-slate-400">{algorithm === 'bcrypt' ? 'Bcrypt hash' : 'PBKDF2 derived key (hex)'}</h2><button type="button" onClick={() => copy(result.value)} className="text-xs font-semibold text-sky-300">Copy</button></div>
            <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-sm text-sky-300">{result.value}</pre>
            <button type="button" onClick={() => { if (algorithm === 'bcrypt') setBcryptHash(result.value); else setExpected(result.value); setMode('verify'); clearResult(); }} className="mt-3 text-xs font-semibold text-sky-300">Use for verification</button>
            <p role="status" className="mt-2 text-xs text-slate-400">{copyStatus}</p>
        </div>}
        {result?.type === 'match' && <p role="status" className={`rounded-xl p-3 text-sm font-semibold ${result.matches ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'}`}>{result.matches ? 'Candidate matches.' : 'Candidate does not match.'}</p>}
    </section>;
}

function timeFromLog(logSeconds: number): string {
    const units: [number, string][] = [[31557600, 'years'], [86400, 'days'], [3600, 'hours'], [60, 'minutes']];
    for (const [seconds, label] of units) if (logSeconds >= Math.log10(seconds)) return `${scientificFromLog(logSeconds - Math.log10(seconds))} ${label}`;
    return `${scientificFromLog(logSeconds)} seconds`;
}

function EntropyTool() {
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [rate, setRate] = useState('1e9');
    const [pool, setPool] = useState<CharacterPool>({ lower: true, upper: true, digits: true, symbols: true, space: false });
    const result = estimateEntropy(password, pool, rate);
    return <section aria-label="Password entropy estimator" className={cardClass}>
        <p className={warningClass}>This is a uniform-random model, not a strength guarantee. Human-chosen patterns or leaked passwords may be guessed much sooner. Do not enter real passwords.</p>
        <label className="block text-sm font-bold text-slate-200">Test value<input type={show ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} maxLength={256} autoComplete="off" spellCheck={false} className={fieldClass + ' font-mono'} /></label>
        <label className="block text-sm text-slate-300"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} /> Show test value</label>
        <fieldset><legend className="text-sm font-bold text-slate-200">Assumed generator character pool</legend>
            <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-300">{([
                ['lower', 'a–z (26)'], ['upper', 'A–Z (26)'], ['digits', '0–9 (10)'], ['symbols', 'ASCII symbols (32)'], ['space', 'Space (1)']
            ] as const).map(([name, label]) => <label key={name}><input type="checkbox" checked={pool[name]} onChange={event => setPool({ ...pool, [name]: event.target.checked })} /> {label}</label>)}</div>
        </fieldset>
        <label className="block text-sm font-bold text-slate-200">Assumed guesses per second<input value={rate} onChange={event => setRate(event.target.value)} inputMode="decimal" maxLength={32} className={fieldClass + ' font-mono'} /></label>
        <p className="text-xs text-slate-400">Select the pool actually used to randomly generate each character. Guessing rates depend on the attacker and the password-hashing scheme.</p>
        {result.error !== undefined ? <p role="status" className="text-sm text-rose-400">{result.error}</p> : <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm text-slate-300 space-y-2">
            <p>Pool size: {result.poolSize} characters</p>
            <p>Modeled entropy: <strong className="text-sky-300">{result.bits.toFixed(2)} bits</strong></p>
            <p>Possible values: {scientificFromLog(result.logGuesses)}</p>
            <p>Average exhaustive-search time: {timeFromLog(result.logSeconds)}</p>
        </div>}
    </section>;
}

export default function PasswordTools({ id }: { id: 'password-hash' | 'password-entropy' }) {
    return id === 'password-hash' ? <PasswordHashTool /> : <EntropyTool />;
}
