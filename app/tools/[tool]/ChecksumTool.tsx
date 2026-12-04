'use client';

import { useMemo, useState } from 'react';
import { Clipboard } from 'lucide-react';
import {
    calculateCrc, calculateLuhn, checksumBytes, compareCrc, crcPresets, parseCrcFields,
    type ChecksumToolId, type CrcFields, type CrcPresetId
} from '../../../lib/checksums';

const fieldClass = 'mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400';
const cardClass = 'mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl p-5 sm:p-6 space-y-5';
const presetsByTool: Record<Exclude<ChecksumToolId, 'luhn'>, readonly CrcPresetId[]> = {
    crc8: ['maxim', 'autosar'],
    'crc16-modbus': ['modbus'],
    'crc16-ccitt': ['xmodem', 'ccitt'],
    crc32: ['ieee'],
    'crc-custom': ['ccitt', 'xmodem', 'modbus', 'maxim', 'autosar', 'ieee']
};

function CopyResult({ label, value }: { label: string; value: string }) {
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
        <div className="flex items-center justify-between gap-3"><h3 className="text-xs font-semibold text-slate-400">{label}</h3><button type="button" onClick={copy} className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300"><Clipboard className="w-3.5 h-3.5" /> Copy</button></div>
        <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-sm text-sky-300">{value}</pre>
        <p role="status" className="text-xs text-slate-400">{status}</p>
    </div>;
}

function CrcTool({ id }: { id: Exclude<ChecksumToolId, 'luhn'> }) {
    const choices = presetsByTool[id];
    const custom = id === 'crc-custom';
    const [preset, setPreset] = useState<CrcPresetId | 'custom'>(choices[0]);
    const [fields, setFields] = useState<CrcFields>(() => ({ ...crcPresets[choices[0]].fields }));
    const [mode, setMode] = useState<'text' | 'hex'>('text');
    const [text, setText] = useState('123456789');
    const [hex, setHex] = useState('31 32 33 34 35 36 37 38 39');
    const [expected, setExpected] = useState('');
    const input = mode === 'text' ? text : hex;
    const parsed = useMemo(() => parseCrcFields(fields), [fields]);
    const data = useMemo(() => checksumBytes(input, mode), [input, mode]);
    const result = useMemo(() => parsed.params && data.bytes ? calculateCrc(data.bytes, parsed.params) : null, [parsed, data]);
    const width = parsed.params?.width;
    const resultHex = result !== null && width ? result.toString(16).toUpperCase().padStart(Math.ceil(width / 4), '0') : '';
    const bytes = width && width > 8 && width % 8 === 0 && result !== null ? resultHex.match(/../g) : null;
    const comparison = result !== null && width ? compareCrc(expected, result, width) : null;
    const showSelector = choices.length > 1 || custom;

    function choosePreset(value: string) {
        const selected = choices.find(choice => choice === value);
        if (!selected) return;
        setPreset(selected);
        setFields({ ...crcPresets[selected].fields });
    }
    function changeField<K extends keyof CrcFields>(name: K, value: CrcFields[K]) {
        setFields(previous => ({ ...previous, [name]: value }));
        setPreset('custom');
    }

    return <section aria-label="CRC calculator" className={cardClass}>
        {showSelector && <label className="block text-sm font-bold text-slate-200">{custom ? 'Load a preset' : 'CRC variant'}
            <select value={preset} onChange={event => choosePreset(event.target.value)} className={fieldClass}>
                {custom && <option value="custom">Custom parameters</option>}
                {choices.map(choice => <option key={choice} value={choice}>{crcPresets[choice].label}</option>)}
            </select>
        </label>}
        {custom ? <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
                {([
                    ['width', 'Width (bits)', 'decimal'],
                    ['polynomial', 'Polynomial (hex)', 'text'],
                    ['initial', 'Initial register (hex)', 'text'],
                    ['xorOut', 'Final XOR (hex)', 'text']
                ] as const).map(([name, label, inputMode]) => <label key={name} className="text-sm font-bold text-slate-200">{label}
                    <input value={fields[name]} onChange={event => changeField(name, event.target.value)} inputMode={inputMode} maxLength={name === 'width' ? 3 : 18} spellCheck={false} className={fieldClass + ' font-mono'} />
                </label>)}
            </div>
            <div className="flex flex-wrap gap-5 text-sm text-slate-300">
                <label><input type="checkbox" checked={fields.reflectInput} onChange={event => changeField('reflectInput', event.target.checked)} /> Reflect input bytes</label>
                <label><input type="checkbox" checked={fields.reflectOutput} onChange={event => changeField('reflectOutput', event.target.checked)} /> Reflect output register</label>
            </div>
            <p className="text-xs text-slate-400">Polynomial is normal MSB-first notation, without the implicit leading x^width term. Initial and XOR values are hexadecimal.</p>
            {parsed.error && <p role="alert" className="text-sm text-rose-400">{parsed.error}</p>}
        </div> : <p className="text-xs leading-relaxed text-slate-400">
            {preset === 'custom' ? 'Custom parameters' : crcPresets[preset].label}
            {' · '}width {fields.width}, poly 0x{fields.polynomial}, init 0x{fields.initial}, xor 0x{fields.xorOut}, RefIn {fields.reflectInput ? 'yes' : 'no'}, RefOut {fields.reflectOutput ? 'yes' : 'no'}.
        </p>}
        <div className="flex flex-wrap gap-2" aria-label="Input encoding">
            <button type="button" aria-pressed={mode === 'text'} onClick={() => setMode('text')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'text' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>UTF-8 text</button>
            <button type="button" aria-pressed={mode === 'hex'} onClick={() => setMode('hex')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'hex' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>Hexadecimal bytes</button>
        </div>
        <div>
            <div className="flex items-center justify-between gap-3">
                <label htmlFor="crc-input" className="text-sm font-bold text-slate-200">{mode === 'text' ? 'Text input' : 'Hexadecimal bytes'}</label>
                <div className="flex gap-4">
                    <button type="button" onClick={() => mode === 'text' ? setText('') : setHex('')} className="text-xs font-semibold text-slate-400 hover:text-slate-200">Clear</button>
                    <button type="button" onClick={() => mode === 'text' ? setText('123456789') : setHex('31 32 33 34 35 36 37 38 39')} className="text-xs font-semibold text-slate-400 hover:text-slate-200">Reset example</button>
                </div>
            </div>
            <textarea id="crc-input" value={input} onChange={event => mode === 'text' ? setText(event.target.value) : setHex(event.target.value)} rows={3} maxLength={4096} spellCheck={false} aria-invalid={Boolean(data.error)} className={fieldClass + ' font-mono'} />
            <p className="mt-2 text-xs text-slate-400">{mode === 'text' ? 'Text uses UTF-8. The text box normalizes line endings to LF; whitespace is included.' : 'Enter byte pairs with optional spaces, commas or 0x prefixes. Empty input calculates the CRC of zero bytes.'} Text and hex inputs are kept separately.</p>
            {data.error && <p role="alert" className="mt-2 text-sm text-rose-400">{data.error}</p>}
        </div>
        <label className="block text-sm font-bold text-slate-200">Expected CRC (hex, optional)
            <input value={expected} onChange={event => setExpected(event.target.value)} maxLength={18} spellCheck={false} aria-invalid={comparison === 'invalid'} className={fieldClass + ' font-mono'} placeholder="Compare the calculated value" />
            <span className="mt-2 block text-xs font-normal text-slate-400">Compare the calculated CRC with a numeric value; existing CRC bytes are not stripped from input.</span>
        </label>
        {result !== null && width && data.bytes ? <div className="space-y-3">
            <p className="text-xs text-slate-400">{data.bytes.length} input bytes · {width}-bit CRC</p>
            <CopyResult label="CRC (hexadecimal)" value={resultHex} />
            <CopyResult label="CRC (binary)" value={result.toString(2).padStart(width, '0')} />
            {bytes && <><CopyResult label={id === 'crc16-modbus' ? 'Low byte first (Modbus RTU wire order)' : 'Low byte first'} value={[...bytes].reverse().join(' ')} /><CopyResult label="High byte first" value={bytes.join(' ')} /></>}
        </div> : <p className="text-sm text-slate-500">Fix the input or parameters to calculate a CRC.</p>}
        {comparison === 'invalid' && <p role="status" className="text-sm text-rose-400">Enter a hexadecimal CRC that fits in {width} bits.</p>}
        {comparison === 'match' && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-300">CRC matches the expected value.</p>}
        {comparison === 'mismatch' && <p role="status" className="rounded-xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-300">CRC does not match the expected value.</p>}
        <p className="text-xs leading-relaxed text-slate-400">CRCs detect accidental changes; they do not authenticate data or protect against deliberate modification.</p>
    </section>;
}

function LuhnTool() {
    const [mode, setMode] = useState<'verify' | 'generate'>('verify');
    const [full, setFull] = useState('79927398713');
    const [body, setBody] = useState('7992739871');
    const input = mode === 'verify' ? full : body;
    const result = calculateLuhn(input, mode);
    return <section aria-label="Luhn calculator" className={cardClass}>
        <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={mode === 'verify'} onClick={() => setMode('verify')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'verify' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>Check number</button>
            <button type="button" aria-pressed={mode === 'generate'} onClick={() => setMode('generate')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'generate' ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-300'}`}>Generate check digit</button>
        </div>
        <label className="block text-sm font-bold text-slate-200">{mode === 'verify' ? 'Complete number (including check digit)' : 'Number without check digit'}
            <input value={input} onChange={event => mode === 'verify' ? setFull(event.target.value) : setBody(event.target.value)} inputMode="numeric" autoComplete="off" maxLength={1024} aria-invalid={'error' in result} className={fieldClass + ' font-mono'} />
            <span className="mt-2 block text-xs font-normal text-slate-400">Spaces and hyphens are ignored; leading zeros are preserved.</span>
        </label>
        {'error' in result ? <p role="alert" className="text-sm text-rose-400">{result.error}</p> : <>
            {mode === 'verify' ? <p role="status" className={`rounded-xl p-3 text-sm font-semibold ${result.valid ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'}`}>{result.valid ? 'Valid Luhn checksum.' : 'Invalid Luhn checksum.'}</p> : null}
            <CopyResult label={mode === 'verify' ? 'Expected check digit' : 'Check digit'} value={result.checkDigit} />
            {mode === 'generate' && <>
                <CopyResult label="Complete number" value={result.digits + result.checkDigit} />
                <button type="button" onClick={() => { setFull(result.digits + result.checkDigit); setMode('verify'); }} className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300">Check this number</button>
            </>}
            <p className="text-xs text-slate-400">Luhn sum: {result.sum}; remainder modulo 10: {result.sum % 10}.</p>
        </>}
        <p className="text-xs leading-relaxed text-slate-400">Avoid entering real payment-card numbers. A valid checksum does not verify an account, card or IMEI.</p>
    </section>;
}

export default function ChecksumTool({ id }: { id: ChecksumToolId }) {
    return id === 'luhn' ? <LuhnTool /> : <CrcTool id={id} />;
}
