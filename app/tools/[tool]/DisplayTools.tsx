'use client';

import { useEffect, useRef, useState } from 'react';
import { bitmapBytes, cBytes, hexBytes, matrixBytes, sevenSegment } from '../../../lib/display-conversions';

const fieldClass = 'mt-2 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400';
const buttonClass = 'rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400';
const cardClass = 'mt-7 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl p-5 sm:p-6 space-y-5';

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
        <div className="flex items-center justify-between gap-3"><h3 className="text-xs font-semibold text-slate-400">{label}</h3><button type="button" onClick={copy} className="text-xs font-semibold text-sky-300 hover:text-sky-200">Copy</button></div>
        <pre className="mt-2 overflow-x-auto whitespace-pre font-mono text-sm text-sky-300">{value}</pre>
        <p role="status" className="text-xs text-slate-400">{status}</p>
    </div>;
}

function SevenSegment() {
    const [text, setText] = useState('0123456789ABCDEF');
    const [low, setLow] = useState(false);
    const [point, setPoint] = useState(false);
    const bytes = sevenSegment(text, point, low);
    return <section aria-label="Seven-segment generator" className={cardClass}>
        <label className="block text-sm font-bold text-slate-200">Hexadecimal digits
            <input className={fieldClass + ' font-mono'} value={text} onChange={event => setText(event.target.value)} maxLength={128} spellCheck={false} />
        </label>
        <p className="text-xs text-slate-400">Spaces are ignored. A–F use standard seven-segment approximations; bit 0 = a, bit 6 = g, bit 7 = decimal point.</p>
        <div className="flex flex-wrap gap-5 text-sm text-slate-300">
            <label><input type="checkbox" checked={point} onChange={event => setPoint(event.target.checked)} /> Decimal point on</label>
            <label><input type="checkbox" checked={low} onChange={event => setLow(event.target.checked)} /> Active-low outputs</label>
        </div>
        {bytes ? <>
            <div className="flex gap-2 overflow-x-auto rounded-xl bg-slate-950 p-3" aria-label="Digit preview">
                {bytes.map((byte, index) => {
                    const lit = byte ^ (low ? 0xFF : 0);
                    const lines = [[10, 5, 30, 5], [34, 9, 34, 25], [34, 31, 34, 47], [10, 51, 30, 51], [6, 31, 6, 47], [6, 9, 6, 25], [10, 28, 30, 28]];
                    return <svg key={index} viewBox="0 0 42 57" role="img" aria-label={`Digit ${index + 1}`} className="h-16 w-12 shrink-0">
                        {lines.map(([x1, y1, x2, y2], bit) => <line key={bit} {...{ x1, y1, x2, y2 }} stroke={lit & (1 << bit) ? '#38bdf8' : '#334155'} strokeWidth="4" strokeLinecap="round" />)}
                        <circle cx="40" cy="51" r="2" fill={lit & 0x80 ? '#38bdf8' : '#334155'} />
                    </svg>;
                })}
            </div>
            <Output label="Hex bytes" value={hexBytes(bytes)} />
            <Output label="Binary bytes" value={bytes.map(byte => byte.toString(2).padStart(8, '0')).join(' ')} />
            <Output label="C array" value={cBytes(bytes, 'digits')} />
        </> : <p role="status" className="text-sm text-rose-400">Enter hexadecimal digits 0–9 and A–F.</p>}
    </section>;
}

type Segment = { name: string; x1: number; y1: number; x2: number; y2: number };
const segment14: Segment[] = [
    { name: 'A', x1: 25, y1: 10, x2: 75, y2: 10 }, { name: 'B', x1: 80, y1: 15, x2: 80, y2: 65 },
    { name: 'C', x1: 80, y1: 75, x2: 80, y2: 125 }, { name: 'D', x1: 25, y1: 130, x2: 75, y2: 130 },
    { name: 'E', x1: 20, y1: 75, x2: 20, y2: 125 }, { name: 'F', x1: 20, y1: 15, x2: 20, y2: 65 },
    { name: 'G1', x1: 25, y1: 70, x2: 46, y2: 70 }, { name: 'G2', x1: 54, y1: 70, x2: 75, y2: 70 },
    { name: 'H', x1: 26, y1: 16, x2: 45, y2: 63 }, { name: 'I', x1: 50, y1: 16, x2: 50, y2: 63 },
    { name: 'J', x1: 74, y1: 16, x2: 55, y2: 63 }, { name: 'K', x1: 55, y1: 77, x2: 74, y2: 124 },
    { name: 'L', x1: 50, y1: 77, x2: 50, y2: 124 }, { name: 'M', x1: 45, y1: 77, x2: 26, y2: 124 }
];
const segment16: Segment[] = [
    { name: 'A1', x1: 25, y1: 10, x2: 47, y2: 10 }, { name: 'A2', x1: 53, y1: 10, x2: 75, y2: 10 },
    segment14[1], segment14[2],
    { name: 'D1', x1: 25, y1: 130, x2: 47, y2: 130 }, { name: 'D2', x1: 53, y1: 130, x2: 75, y2: 130 },
    ...segment14.slice(4)
];

function Alphanumeric() {
    const [layout, setLayout] = useState<'14' | '16'>('14');
    const [selected, setSelected] = useState<string[]>(['A', 'B', 'C', 'E', 'F', 'G1', 'G2']);
    const segments = layout === '14' ? segment14 : segment16;
    const mask = segments.reduce((sum, segment, index) => sum | (selected.includes(segment.name) ? 1 << index : 0), 0);
    function chooseLayout(next: '14' | '16') {
        setLayout(next);
        setSelected([]);
    }
    return <section aria-label="Alphanumeric segment generator" className={cardClass}>
        <label className="block text-sm font-bold text-slate-200">Display layout
            <select className={fieldClass} value={layout} onChange={event => chooseLayout(event.target.value as '14' | '16')}><option value="14">14 segments</option><option value="16">16 segments</option></select>
        </label>
        <div className="flex flex-col sm:flex-row gap-5 items-start">
            <svg viewBox="0 0 100 140" role="img" aria-label="Selected segment preview" className="w-36 h-48 rounded-xl bg-slate-950 p-2">
                {segments.map(segment => <g key={segment.name}>
                    <line {...{ x1: segment.x1, y1: segment.y1, x2: segment.x2, y2: segment.y2 }} stroke={selected.includes(segment.name) ? '#38bdf8' : '#334155'} strokeWidth="4" strokeLinecap="round" />
                    <text x={(segment.x1 + segment.x2) / 2} y={(segment.y1 + segment.y2) / 2 - 2} fill="#e2e8f0" fontSize="5" textAnchor="middle">{segment.name}</text>
                </g>)}
            </svg>
            <div className="flex-1"><p className="text-sm text-slate-300">Toggle segments to draw a glyph. Each button shows its bit position.</p>
                <div className="mt-3 flex flex-wrap gap-2">{segments.map((segment, index) => <button key={segment.name} type="button" aria-pressed={selected.includes(segment.name)} onClick={() => setSelected(current => current.includes(segment.name) ? current.filter(name => name !== segment.name) : [...current, segment.name])} className={`${buttonClass} ${selected.includes(segment.name) ? 'bg-sky-500/25 border-sky-400' : ''}`}>{segment.name} · bit {index}</button>)}</div>
                <button type="button" onClick={() => setSelected([])} className="mt-3 text-xs font-semibold text-sky-300">Clear segments</button>
            </div>
        </div>
        <Output label="16-bit mask" value={`0x${mask.toString(16).toUpperCase().padStart(4, '0')}  /  ${mask.toString(2).padStart(16, '0')}`} />
        <Output label="C value" value={`const uint16_t glyph = 0x${mask.toString(16).toUpperCase().padStart(4, '0')};`} />
    </section>;
}

function DotMatrix() {
    const [size, setSize] = useState<'5x7' | '8x8'>('5x7');
    const [pixels, setPixels] = useState<boolean[]>(() => ['00100', '01010', '10001', '11111', '10001', '10001', '10001'].join('').split('').map(bit => bit === '1'));
    const [columns, setColumns] = useState(false);
    const [msb, setMsb] = useState(false);
    const [low, setLow] = useState(false);
    const width = size === '5x7' ? 5 : 8, height = size === '5x7' ? 7 : 8;
    const bytes = matrixBytes(pixels, width, height, columns, msb, low);
    function changeSize(next: '5x7' | '8x8') {
        setSize(next);
        setPixels(Array(next === '5x7' ? 35 : 64).fill(false));
    }
    return <section aria-label="Dot-matrix generator" className={cardClass}>
        <label className="block text-sm font-bold text-slate-200">Matrix size
            <select className={fieldClass} value={size} onChange={event => changeSize(event.target.value as '5x7' | '8x8')}><option value="5x7">5 × 7</option><option value="8x8">8 × 8</option></select>
        </label>
        <p className="text-sm text-slate-400">Click a pixel to toggle it. Changing size clears the drawing.</p>
        <div className="grid gap-1 w-fit" style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))` }}>
            {pixels.map((on, index) => <button key={index} type="button" aria-label={`Row ${Math.floor(index / width) + 1}, column ${index % width + 1}`} aria-pressed={on} onClick={() => setPixels(current => current.map((pixel, i) => i === index ? !pixel : pixel))} className={`w-9 h-9 sm:w-10 sm:h-10 rounded-md border focus:outline-none focus:ring-2 focus:ring-sky-300 ${on ? 'bg-sky-400 border-sky-300' : 'bg-slate-950 border-slate-700'}`} />)}
        </div>
        <div className="flex gap-2"><button type="button" className={buttonClass} onClick={() => setPixels(pixels.map(() => false))}>Clear</button><button type="button" className={buttonClass} onClick={() => setPixels(pixels.map(pixel => !pixel))}>Invert</button></div>
        <div className="flex flex-wrap gap-5 text-sm text-slate-300">
            <label><input type="checkbox" checked={columns} onChange={event => setColumns(event.target.checked)} /> Column bytes</label>
            <label><input type="checkbox" checked={msb} onChange={event => setMsb(event.target.checked)} /> First pixel at highest used bit</label>
            <label><input type="checkbox" checked={low} onChange={event => setLow(event.target.checked)} /> Active-low pixels</label>
        </div>
        <p className="text-xs text-slate-400">Unused high bits are zero. Rows run left to right; columns run top to bottom.</p>
        <Output label="Hex bytes" value={hexBytes(bytes)} />
        <Output label="C array" value={cBytes(bytes, 'glyph')} />
    </section>;
}

function Monochrome() {
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [size, setSize] = useState('128x64');
    const [threshold, setThreshold] = useState(128);
    const [invert, setInvert] = useState(false);
    const [format, setFormat] = useState<'xbm' | 'ssd1306'>('xbm');
    const [pixels, setPixels] = useState<boolean[]>([]);
    const [error, setError] = useState('');
    const preview = useRef<HTMLCanvasElement>(null);
    const request = useRef(0);
    const [width, height] = size.split('x').map(Number);
    useEffect(() => {
        if (!image) return;
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) { setError('Canvas is not available in this browser.'); return; }
        context.fillStyle = 'white'; context.fillRect(0, 0, width, height);
        const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
        const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        let data: Uint8ClampedArray;
        try {
            context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
            data = context.getImageData(0, 0, width, height).data;
        } catch (issue) {
            if (!(issue instanceof DOMException)) throw issue;
            setPixels([]);
            setError('Could not process this image. Try a different image file.');
            return;
        }
        setError('');
        const next = Array.from({ length: width * height }, (_, i) => {
            const dark = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2] < threshold;
            return dark !== invert;
        });
        setPixels(next);
    }, [image, width, height, threshold, invert]);
    useEffect(() => {
        const context = preview.current?.getContext('2d');
        if (!context || pixels.length !== width * height) return;
        const data = context.createImageData(width, height);
        pixels.forEach((on, i) => { const color = on ? 0 : 255; data.data.set([color, color, color, 255], i * 4); });
        context.putImageData(data, 0, 0);
    }, [pixels, width, height]);
    function load(file: File | undefined) {
        const id = ++request.current;
        setImage(null); setPixels([]); setError('');
        if (!file) return;
        if (!file.type.startsWith('image/') || file.size > 4 * 1024 * 1024) { setError('Choose an image file no larger than 4 MiB.'); return; }
        const url = URL.createObjectURL(file);
        const loaded = new Image();
        loaded.onload = () => {
            URL.revokeObjectURL(url);
            if (id !== request.current) return;
            if (loaded.naturalWidth * loaded.naturalHeight > 32000000) setError('Image dimensions are too large. Choose an image under 32 megapixels.');
            else setImage(loaded);
        };
        loaded.onerror = () => { URL.revokeObjectURL(url); if (id === request.current) setError('Could not read this image. Choose a supported image file.'); };
        loaded.src = url;
    }
    const bytes = pixels.length === width * height ? bitmapBytes(pixels, width, height, format) : [];
    const lines: string[] = [];
    for (let i = 0; i < bytes.length; i += 12) lines.push('    ' + hexBytes(bytes.slice(i, i + 12)));
    const source = format === 'xbm'
        ? `#define image_width ${width}\n#define image_height ${height}\nstatic unsigned char image_bits[] = {\n${lines.join(',\n')}\n};`
        : cBytes(bytes, 'bitmap');
    return <section aria-label="Monochrome bitmap converter" className={cardClass}>
        <label className="block text-sm font-bold text-slate-200">Image file (maximum 4 MiB)
            <input type="file" accept="image/*" onChange={event => load(event.target.files?.[0])} className={fieldClass} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-200">Display size<select value={size} onChange={event => setSize(event.target.value)} className={fieldClass}><option value="128x64">128 × 64</option><option value="128x32">128 × 32</option><option value="84x48">84 × 48</option><option value="64x64">64 × 64</option></select></label>
            <label className="text-sm font-bold text-slate-200">Export format<select value={format} onChange={event => setFormat(event.target.value as 'xbm' | 'ssd1306')} className={fieldClass}><option value="xbm">XBM (horizontal, LSB first)</option><option value="ssd1306">SSD1306 C array (vertical pages)</option></select></label>
        </div>
        <label className="block text-sm text-slate-200">Threshold: {threshold}<input type="range" min="0" max="255" value={threshold} onChange={event => setThreshold(Number(event.target.value))} className="block w-full mt-2" /></label>
        <label className="block text-sm text-slate-300"><input type="checkbox" checked={invert} onChange={event => setInvert(event.target.checked)} /> Invert pixels</label>
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        {image && <><p className="text-xs text-slate-400">Black pixels set bits to 1. Image is fitted on a white background.</p><canvas ref={preview} width={width} height={height} aria-label="Monochrome preview" role="img" className="max-w-full border border-slate-700 bg-white" style={{ width: width * 2, imageRendering: 'pixelated' }} />
            {bytes.length > 0 && <Output label={format === 'xbm' ? 'XBM source' : 'C array'} value={source} />}
        </>}
    </section>;
}

export default function DisplayTools({ id }: { id: 'seven-segment' | 'alphanumeric-display' | 'dot-matrix' | 'monochrome-bitmap' }) {
    if (id === 'seven-segment') return <SevenSegment />;
    if (id === 'alphanumeric-display') return <Alphanumeric />;
    if (id === 'dot-matrix') return <DotMatrix />;
    return <Monochrome />;
}
