const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLib } = require('./load-lib.cjs');
const { engineeringPages: pages, discreteToolGroups } = loadLib('engineering-pages');
const { minimize } = loadLib('discrete/minimize');

function run(id, ...args) {
    const page = pages[id];
    return page.calculate(args.length ? args : page.fields.map(field => field.initial));
}

test('the complete discrete directory links existing and new tools', () => {
    const { directory } = loadLib('directory');
    const links = directory.find(g => g.name === 'Digital Logic & Discrete Math Tools').sections.flatMap(s => s.tools.map(t => t.href));
    assert.equal(new Set(links).size, 22);
    for (const id of [...discreteToolGroups.flat(), 'parity-bit','twos-complement','ones-complement','gray-code'])
        assert.ok(links.includes('/tools/' + id));
    for (const id of discreteToolGroups.flat()) assert.ok(Object.keys(run(id)).length);
});

test('every three-variable function gets an equivalent minimum cover', () => {
    // Enumerate all 27 ternary cubes independently, then minimize over 256 truth masks.
    const cubes = [];
    for (const a of [-1,0,1]) for (const b of [-1,0,1]) for (const c of [-1,0,1]) {
        const digits = [a,b,c];
        let mask = 0;
        for (let i = 0; i < 8; i++) {
            if (digits.every((d,j) => d < 0 || ((i >> (2-j)) & 1) === d)) mask |= 1 << i;
        }
        cubes.push([mask, 100 + digits.filter(d => d >= 0).length]);
    }
    const best = Array(256).fill(Infinity);
    best[0] = 0;
    for (let i = 0; i < 256; i++) for (const [mask,cost] of cubes) best[i | mask] = Math.min(best[i | mask],best[i] + cost);
    for (let mask = 0; mask < 256; mask++) {
        const on = Array.from({length:8}, (_,i) => i).filter(i => (mask >> i) & 1);
        const { expression } = minimize(3,on,[]);
        const terms = expression === '0' ? [] : expression.split(' + ');
        assert.equal(terms.length * 100 + (expression.match(/[ABC]/g) || []).length, best[mask]);
        for (let i = 0; i < 8; i++) {
            const value = terms.some(t => t === '1' || t.match(/[ABC]'?/g).every(s =>
                ((i >> (2-'ABC'.indexOf(s[0]))) & 1) === Number(s.length === 1)));
            assert.equal(value, on.includes(i));
        }
    }
});

test('five-variable maps combine across planes and through don’t-care cells', () => {
    assert.equal(run('kmap-5','0,16','1,17')['Minimum SOP'], "B'C'D'");
    assert.throws(() => run('kmap-5','33',''));
    assert.throws(() => run('kmap-3','1','1'));
    assert.equal(run('quine-mccluskey','3','','')['Minimum SOP'], '0');
});

test('canonical forms, expression precedence and universal gate networks agree', () => {
    const forms = run('canonical-sop-pos','0110');
    for (const label of ['Canonical SOP','Canonical POS'])
        assert.equal(run('boolean-truth-table',forms[label]).Minterms,'1, 2');
    assert.throws(() => run('boolean-truth-table','A + (B'));
    const expression = "A(B + !C) ^ C'";
    const expected = run('boolean-truth-table',expression).Minterms;
    for (const family of ['NAND','NOR']) {
        const gates = run('universal-gates',expression,family);
        const yes = [];
        for (let i = 0; i < 8; i++) {
            const nodes = { A: (i >> 2) & 1, B: (i >> 1) & 1, C: i & 1 };
            for (const line of gates['Gate connections'].split('\n')) {
                const [,out,kind,a,b] = /^(g\d+) = (NAND|NOR)\((\w+), (\w+)\)$/.exec(line);
                assert.equal(kind,family);
                nodes[out] = 1 - (kind === 'NAND' ? nodes[a] & nodes[b] : nodes[a] | nodes[b]);
            }
            if (nodes[gates.Output]) yes.push(i);
        }
        assert.equal(yes.join(', '),expected);
    }
});

test('floating point preserves raw payloads, signed zero and ties-to-even', () => {
    assert.equal(run('float16','Decimal','1.00048828125')['Hex word'], '0x3C00');
    assert.equal(run('float16','Decimal','1.00146484375')['Hex word'], '0x3C02');
    assert.equal(run('float16','Decimal','65520').Classification, 'Infinity');
    assert.equal(run('float16','Hex bits','0001')['Stored value'], String(2 ** -24));
    assert.equal(run('float32','Hex bits','80000000')['Stored value'], '-0');
    assert.equal(run('float64','Hex bits','7FF8000000000123')['Hex word'], '0x7FF8000000000123');
    assert.equal(run('float64','Hex bits','0000000000000001')['Stored value'], String(Number.MIN_VALUE));
    assert.equal(run('bit-flipper','64','-1').Unsigned, '18446744073709551615');
    assert.throws(() => run('bit-flipper','8','256'));
});

test('Booth and non-restoring traces produce exact products, quotients and remainders', () => {
    for (let a = -8; a < 8; a++) for (let b = -8; b < 8; b++)
        assert.equal(run('booth-multiply','4',String(a),String(b))['Signed product'], String(a*b));
    for (let a = 0; a < 32; a++) for (let b = 1; b < 16; b++) {
        const result = run('nonrestoring-division',a.toString(2),b.toString(2));
        assert.equal(result.Quotient, Math.floor(a/b).toString(2));
        assert.equal(result.Remainder, (a%b).toString(2));
    }
    assert.throws(() => run('nonrestoring-division','10','0'));
    assert.equal(run('binary-arithmetic','Subtract','10','1000')['Decimal result'],'-6');
    assert.equal(run('binary-arithmetic','Multiply','111','101')['Decimal result'],'35');
});

test('Hamming corrects a flip in every position for both supported block sizes', () => {
    for (const [code,data] of [['(7,4)','1011'], ['(15,11)','10110011001']]) {
        const word = run('hamming-code',code,'Encode',data)['Encoded word'];
        for (let i = 0; i < word.length; i++) {
            const damaged = word.slice(0,i) + (1 - Number(word[i])) + word.slice(i+1);
            const decoded = run('hamming-code',code,'Decode and correct',damaged);
            assert.equal(decoded['Corrected word'],word);
            assert.equal(decoded['Data bits'],data);
        }
    }
});

test('checksums and syndromes handle empty bytes and known field polynomials', () => {
    assert.equal(run('fletcher-adler','Hex bytes','')['Adler-32'],'0x00000001');
    assert.equal(run('fletcher-adler')['Fletcher-16'],'0x4C27');
    assert.equal(run('fletcher-adler','UTF-8 text','Wikipedia')['Adler-32'],'0x11E60398');
    for (const code of ['RS(15,11)','BCH(15,7)']) {
        assert.equal(run('rs-bch-syndromes',code,'000000000000010')['Syndromes (S1–S4, hex)'],'2 4 8 3');
        assert.equal(run('rs-bch-syndromes',code,'111111111111111')['Syndromes (S1–S4, hex)'],'0 0 0 0');
    }
});
