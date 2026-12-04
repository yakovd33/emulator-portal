import { calculator, field } from '../calculator';
import { canonical, minimize, parseTerms } from './minimize';

type Node = { op: 'input'; value: string } | { op: 'not'; child: Node } | { op: 'and' | 'or' | 'xor'; left: Node; right: Node };
function expression(text: string) {
    const tokens = text.toUpperCase().replace(/\s+/g, '').split('');
    if (tokens.length > 256) throw new Error('Use at most 256 expression symbols.');
    let pos = 0;
    function operand(): Node {
        const token = tokens[pos++];
        let node: Node;
        if (token === '!' || token === '~') node = { op: 'not', child: operand() };
        else if (token === '(') {
            node = parse(1);
            if (tokens[pos++] !== ')') throw new Error('Close the parenthesis.');
        } else if (token && /^[A-Z01]$/.test(token)) node = { op: 'input', value: token };
        else throw new Error('Enter a letter, constant, or parenthesized expression.');
        while (tokens[pos] === "'") { node = { op: 'not', child: node }; pos++; }
        return node;
    }
    function parse(min: number): Node {
        let left = operand();
        while (pos < tokens.length) {
            const symbol = tokens[pos];
            const implied = /^[A-Z01(!~]$/.test(symbol);
            const precedence = implied || '*&·'.includes(symbol) ? 3 : symbol === '^' ? 2 : '+|'.includes(symbol) ? 1 : 0;
            if (precedence < min) break;
            if (!implied) pos++;
            left = { op: precedence === 3 ? 'and' : precedence === 2 ? 'xor' : 'or', left, right: parse(precedence + 1) };
        }
        return left;
    }
    const root = parse(1);
    if (pos !== tokens.length) throw new Error('Unexpected symbol: ' + tokens[pos]);
    const variables = [...new Set(tokens.filter(t => /^[A-Z]$/.test(t)))].sort();
    if (variables.length > 8) throw new Error('Use at most eight variables.');
    return { root, variables };
}

function evaluate(node: Node, values: Record<string, number>): number {
    if (node.op === 'input') return values[node.value] ?? Number(node.value);
    if (node.op === 'not') return 1 - evaluate(node.child, values);
    const a = evaluate(node.left, values), b = evaluate(node.right, values);
    return node.op === 'and' ? a & b : node.op === 'or' ? a | b : a ^ b;
}

function gateList(node: Node, family: string) {
    const lines: string[] = [], existing = new Map<string,string>();
    function gate(a: string, b: string) {
        const args = [a,b].sort().join(', ');
        const cached = existing.get(args);
        if (cached) return cached;
        const name = 'g' + (lines.length + 1);
        existing.set(args, name);
        lines.push(`${name} = ${family}(${args})`);
        return name;
    }
    function convert(n: Node): string {
        if (n.op === 'input') return n.value;
        if (n.op === 'not') { const a = convert(n.child); return gate(a,a); }
        const a = convert(n.left), b = convert(n.right);
        if (n.op === 'xor') {
            const shared = gate(a,b);
            const out = gate(gate(a,shared),gate(b,shared));
            return family === 'NAND' ? out : gate(out,out);
        }
        if ((n.op === 'and') === (family === 'NAND')) {
            const inverted = gate(a,b);
            return gate(inverted,inverted);
        }
        return gate(gate(a,a),gate(b,b));
    }
    const output = convert(node);
    return { 'Gate connections': lines.join('\n') || 'Direct input or constant', Output: output, 'Two-input gates': String(lines.length) };
}
const syntax = "Use single-letter variables, 0 or 1, and parentheses. NOT (! or postfix ′, entered as '), AND (& or adjacent letters), XOR (^) and OR (+ or |) are evaluated in that order.";
function kmap(width: number) {
    return calculator(width + '-Variable Karnaugh Map (K-Map) Solver', 'Edit the map to find a minimum sum of products.',
        'Click a cell to cycle through 0, 1 and X. Adjacent cells use Gray-code order, including the wraparound edges. The five-variable map uses two planes. The solver minimizes term count, then literal count.',
        'When only odd-indexed cells are 1, the result is the least significant variable.', [
            field('Minterms (1)', Array.from({length: 2 ** (width - 1)}, (_,i) => 2*i + 1).join(', ')), field('Don’t-care terms (X)', '')
        ], ([ones, dc]) => {
            const result = minimize(width, parseTerms(ones,width), parseTerms(dc,width));
            return { 'Minimum SOP': result.expression, 'Groups (minterm indices)': result.groups };
        });
}

export const booleanPages = {
    'kmap-2': kmap(2), 'kmap-3': kmap(3), 'kmap-4': kmap(4), 'kmap-5': kmap(5),
    'quine-mccluskey': calculator('Quine-McCluskey Tabular Minimizer', 'Inspect the combination passes, prime implicant chart and minimum SOP.',
        'Enter minterm and optional don’t-care indices, with A as the most significant variable. A dash marks an eliminated literal. Only required 1s appear in the coverage chart.',
        'For three variables, 1, 3, 5 and 7 combine to --1, or C.', [field('Variables','3',['2','3','4','5']), field('Minterms (1)','1, 3, 5, 7'),field('Don’t-care terms (X)','')],
        ([width, on, dc]) => {
            const result = minimize(Number(width),parseTerms(on,Number(width)),parseTerms(dc,Number(width)));
            return { 'Minimum SOP': result.expression, 'Combination passes': result.passes, 'Prime implicant chart': result.chart, 'Selected groups': result.groups };
        }),
    'boolean-truth-table': calculator('Boolean Expression to Truth Table Generator', 'Evaluate an expression for every input combination.', syntax,
        'A ^ B gives 1 on the rows 01 and 10.', [field('Boolean expression','A ^ B')], ([text]) => {
            const { root, variables } = expression(text);
            const rows = [variables.concat('F').join('  ')], ones = [];
            for (let i = 0; i < 2 ** variables.length; i++) {
                const inputs = variables.map((_, j) => (i >> (variables.length - 1 - j)) & 1);
                const y = evaluate(root,Object.fromEntries(variables.map((v,j) => [v,inputs[j]])));
                rows.push([...inputs,y].join('  '));
                if (y) ones.push(i);
            }
            return { 'Truth table': rows.join('\n'), Minterms: ones.join(', ') || 'None' };
        }),
    'canonical-sop-pos': calculator('Truth Table to SOP/POS Canonical Form Converter','Generate canonical minterms and maxterms from the output column.',
        'Enter 2, 4, 8, 16 or 32 outputs in ascending binary input order. A is the most significant variable. Each 1 contributes one product term and each 0 contributes one sum term.',
        "The column 0110 gives SOP A′B + AB′ and POS (A + B)(A′ + B′).", [field('Truth table output column','0 1 1 0')], ([text]) => {
            const column = text.replace(/[\s,]+/g,'');
            if (!/^[01]+$/.test(column) || ![2,4,8,16,32].includes(column.length)) throw new Error('Enter a complete output column for one to five variables.');
            const width = Math.log2(column.length);
            const rows = [...column].map((_, i) => i), on = rows.filter(i => column[i] === '1'), off = rows.filter(i => column[i] === '0');
            return { 'Canonical SOP': canonical(on,width,true), 'Canonical POS': canonical(off,width,false), 'Minterm indices': on.join(', ') || 'None', 'Maxterm indices': off.join(', ') || 'None' };
        }),
    'universal-gates': calculator('NAND-Only / NOR-Only Gate Converter', 'Translate a Boolean expression into a list of two-input gate connections.',
        syntax + ' The gate list reuses identical connections. Connect both inputs together to invert a signal.', 'NOT A can be built with NAND(A, A) or NOR(A, A).', [
            field('Boolean expression', 'A ^ B'),field('Gate family','NAND',['NAND','NOR'])
        ], ([text, family]) => gateList(expression(text).root,family))
};
