const variables = 'ABCDE';
const bits = (n: number, width: number) => n.toString(2).padStart(width, '0');

export function parseTerms(text: string, width: number) {
    if (!text.trim()) return [];
    const values = text.trim().split(/[\s,]+/).map(term => {
        if (!/^\d+$/.test(term) || Number(term) >= 2 ** width)
            throw new Error(`Enter minterm indices from 0 through ${2 ** width - 1}.`);
        return Number(term);
    });
    return [...new Set(values)].sort((a, b) => a - b);
}

export function product(pattern: string) {
    return [...pattern].map((bit, i) => bit === '-' ? '' : variables[i] + (bit === '0' ? "'" : '')).join('') || '1';
}

export function canonical(rows: number[], width: number, sop: boolean) {
    if (!rows.length) return sop ? '0' : '1';
    return rows.map(row => {
        const pattern = bits(row, width);
        if (sop) return product(pattern);
        return '(' + [...pattern].map((bit, i) => variables[i] + (bit === '1' ? "'" : '')).join(' + ') + ')';
    }).join(sop ? ' + ' : ' · ');
}

export function minimize(width: number, on: number[], dc: number[]) {
    if (on.some(row => dc.includes(row))) throw new Error('A minterm cannot be both 1 and a don’t-care.');
    let current = new Set([...on, ...dc].map(row => bits(row, width)));
    const primes: string[] = [], passes: string[] = [];
    while (current.size) {
        passes.push([...current].sort().join('  '));
        const next = new Set<string>(), combined = new Set<string>();
        for (const cube of current) {
            for (let i = 0; i < width; i++) {
                if (cube[i] !== '0') continue;
                const peer = cube.slice(0, i) + '1' + cube.slice(i + 1);
                if (!current.has(peer)) continue;
                next.add(cube.slice(0, i) + '-' + cube.slice(i + 1));
                combined.add(cube);
                combined.add(peer);
            }
        }
        primes.push(...[...current].filter(cube => !combined.has(cube)));
        current = next;
    }
    const chart = primes.map(pattern => {
        const mask = parseInt(pattern.replace(/-/g, '0'), 2);
        const fixed = parseInt([...pattern].map(bit => bit === '-' ? '0' : '1').join(''), 2);
        const rows = on.filter(row => (row & fixed) === mask);
        const cover = rows.reduce((acc, row) => acc | (1n << BigInt(row)), 0n);
        return { pattern, rows, cover, literals: pattern.replace(/-/g, '').length };
    }).filter(p => p.rows.length);
    // Exact cover by branching on the remaining minterm with the fewest choices.
    type Cover = { terms: number[]; literals: number };
    const memo = new Map<bigint, Cover>();
    function solve(remaining: bigint): Cover {
        if (!remaining) return { terms: [], literals: 0 };
        const cached = memo.get(remaining);
        if (cached) return cached;
        let choices: number[] | undefined;
        for (const row of on) {
            const flag = 1n << BigInt(row);
            if (!(remaining & flag)) continue;
            const indices = chart.flatMap((p, i) => p.cover & flag ? [i] : []);
            if (!choices || indices.length < choices.length) choices = indices;
            if (choices.length === 1) break;
        }
        let best: Cover | undefined;
        for (const i of choices!) {
            const rest = solve(remaining & ~chart[i].cover);
            const literals = chart[i].literals + rest.literals;
            if (!best || rest.terms.length + 1 < best.terms.length || (rest.terms.length + 1 === best.terms.length && literals < best.literals))
                best = { terms: [i, ...rest.terms], literals };
        }
        memo.set(remaining, best!);
        return best!;
    }
    const selected = solve(on.reduce((acc, row) => acc | (1n << BigInt(row)), 0n)).terms.map(i => chart[i]);
    return {
        expression: selected.map(p => product(p.pattern)).join(' + ') || '0',
        groups: selected.map(p => {
            const members = [...on, ...dc].filter(row => [...p.pattern].every((b, i) => b === '-' || b === bits(row, width)[i]));
            return product(p.pattern) + ' → ' + members.sort((a, b) => a - b).join(', ');
        }).join('\n') || 'No groups',
        passes: passes.map((p, i) => 'Pass ' + (i + 1) + ': ' + p).join('\n') || 'No minterms',
        chart: chart.map(p => p.pattern + ' → ' + p.rows.join(', ')).join('\n') || 'No required minterms'
    };
}
