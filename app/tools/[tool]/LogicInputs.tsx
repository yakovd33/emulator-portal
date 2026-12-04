'use client';

import { parseWord } from '../../../lib/discrete/word';
import { parseTerms } from '../../../lib/discrete/minimize';

const gray = (width: number) => Array.from({length: 2 ** width}, (_, i) => i ^ (i >> 1));
const bits = (n: number, width: number) => n.toString(2).padStart(width,'0');

export function MapInputs({ width, values, change }: { width: number; values: string[]; change: (v: string[]) => void }) {
    let on: number[], dc: number[];
    try { on = parseTerms(values[0],width); dc = parseTerms(values[1],width); }
    catch { return null; }
    if (on.some(i => dc.includes(i))) return null;
    const rowWidth = width >= 4 ? 2 : 1, colWidth = width === 2 ? 1 : 2;
    const planes = width === 5 ? [0,1] : [0];
    const labels = width === 5 ? 'BCDE' : 'ABCD'.slice(0,width);
    function cycle(i: number) {
        const ones = on.filter(n => n !== i), xs = dc.filter(n => n !== i);
        if (on.includes(i)) xs.push(i);
        else if (!dc.includes(i)) ones.push(i);
        change([ones, xs].map(list => list.sort((a,b) => a-b).join(', ')));
    }
    return <div className="flex flex-wrap gap-6">{planes.map(plane => <table key={plane} className="border-separate border-spacing-1 text-center font-mono text-sm">
        <caption className="text-left font-semibold text-slate-300">{width === 5 ? 'A = ' + plane : 'Karnaugh map'}</caption>
        <thead><tr><th className="pr-2 text-slate-400">{labels.slice(0,rowWidth)} / {labels.slice(rowWidth)}</th>{gray(colWidth).map(c => <th key={c} scope="col" className="text-slate-300">{bits(c,colWidth)}</th>)}</tr></thead>
        <tbody>{gray(rowWidth).map(r => <tr key={r}><th scope="row" className="text-slate-300">{bits(r,rowWidth)}</th>{gray(colWidth).map(c => {
            const i = plane * 16 + (r << colWidth) + c, value = on.includes(i) ? '1' : dc.includes(i) ? 'X' : '0';
            const color = value === '1' ? 'bg-sky-900 text-sky-100' : value === 'X' ? 'bg-amber-950 text-amber-200' : 'bg-slate-950 text-slate-400';
            return <td key={c}><button type="button" aria-label={`Minterm ${i}, ${value}. Cycle value`} onClick={() => cycle(i)} className={'h-11 w-11 rounded border border-slate-700 ' + color}>{value}</button></td>;
        })}</tr>)}</tbody>
    </table>)}</div>;
}

export function BitButtons({ width, word, change }: { width: number; word: string; change: (word: string) => void }) {
    let binary: string;
    try { binary = parseWord(word, width).toString(2).padStart(width, '0'); }
    catch { return null; }
    return <div className="flex flex-wrap gap-1.5">{[...binary].map((value,i) => {
        const bit = binary.length - 1 - i;
        return <button key={bit} type="button" aria-label={'Toggle bit ' + bit} aria-pressed={value === '1'} onClick={() => {
            const word = BigInt('0b' + binary) ^ (1n << BigInt(bit));
            change('0x' + word.toString(16).toUpperCase().padStart(binary.length / 4,'0'));
        }} className={'flex w-10 flex-col items-center rounded border border-slate-700 py-1 font-mono ' + (value === '1' ? 'bg-sky-900 text-sky-100' : 'bg-slate-950 text-slate-400')}>
            <span className="text-xs">{bit}</span><strong>{value}</strong>
        </button>;
    })}</div>;
}
