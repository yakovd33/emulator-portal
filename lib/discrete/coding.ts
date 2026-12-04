import { calculator, field } from '../calculator';
import { checksumBytes } from '../checksums';

function hamming(length: number, encode: boolean, input: string) {
    const data = input.replace(/\s+/g,'');
    const positions = Array.from({length}, (_,i) => i + 1);
    const parity = positions.filter(p => (p & (p-1)) === 0);
    const payload = positions.filter(p => !parity.includes(p));
    const required = encode ? payload.length : length;
    if (!/^[01]+$/.test(data) || data.length !== required) throw new Error('Enter exactly ' + required + ' bits.');
    const word = Array<number>(length + 1).fill(0);
    (encode ? payload : positions).forEach((p,i) => word[p] = Number(data[i]));
    let syndrome = 0;
    const checks = parity.map(p => {
        const group = positions.filter(i => i & p);
        const bit = group.reduce((sum,i) => sum ^ word[i], 0);
        if (encode) word[p] = bit;
        else if (bit) syndrome += p;
        return 'P' + p + ' (' + group.join(', ') + ') → ' + bit;
    });
    if (syndrome) word[syndrome] ^= 1;
    return { [encode ? 'Encoded word' : 'Corrected word']: word.slice(1).join(''), 'Data bits': payload.map(p => word[p]).join(''), 'Parity checks': checks.join('\n'), [encode ? 'Parity convention' : 'Syndrome']: encode ? 'Even' : syndrome ? syndrome + ' (assumed single error at this position)' : '0 (all checks passed)' };
}

// Polynomial-basis GF(16), reduced by x⁴ + x + 1.
function multiply(a: number, b: number) {
    let product = 0;
    while (b) {
        if (b & 1) product ^= a;
        a <<= 1;
        if (a & 16) a ^= 0x13;
        b >>= 1;
    }
    return product;
}

export const codingPages = {
    'hamming-code': calculator('Hamming (7,4) & (15,11) Encoder and Error Corrector','Place parity bits, calculate a syndrome and correct one flipped bit.',
        'Position 1 is the leftmost bit. Parity bits occupy powers of two and use even parity. Decoding assumes at most one bit error. Multiple errors can lead to an incorrect correction.',
        'Data 1011 encodes to 0110011 with this position convention.', [field('Code','(7,4)',['(7,4)','(15,11)']),field('Operation','Encode',['Encode','Decode and correct']),field('Input bits','1011')],
        ([code,mode,input]) => hamming(code === '(7,4)' ? 7 : 15,mode === 'Encode',input)),
    'fletcher-adler': calculator('Fletcher-16 / Adler-32 Checksum Calculator','Calculate both checksums over the same text or hexadecimal bytes.',
        'Text uses UTF-8. Fletcher-16 starts both sums at zero and reduces modulo 255. Adler-32 starts its first sum at one and reduces modulo 65521. The second sum occupies the high half of each checksum.',
        'The UTF-8 text abc gives Fletcher-16 0x4C27 and Adler-32 0x024D0127.', [field('Input encoding','UTF-8 text',['UTF-8 text','Hex bytes']),{label:'Input',initial:'abc',rows:3}],
        ([format,input]) => {
            const parsed = checksumBytes(input,format === 'Hex bytes' ? 'hex' : 'text');
            if (!parsed.bytes) throw new Error(parsed.error);
            let f1 = 0, f2 = 0, a1 = 1, a2 = 0;
            for (const byte of parsed.bytes) {
                f1 = (f1 + byte) % 255; f2 = (f2 + f1) % 255;
                a1 = (a1 + byte) % 65521; a2 = (a2 + a1) % 65521;
            }
            const hex = (v: number,n: number) => '0x' + v.toString(16).toUpperCase().padStart(n,'0');
            return { 'Fletcher-16': hex(f2 * 256 + f1,4), 'Adler-32': hex(a2 * 65536 + a1,8), Bytes: String(parsed.bytes.length) };
        }),
    'rs-bch-syndromes': calculator('Reed-Solomon & BCH Syndrome Basics Visualizer','Evaluate a received word at the four roots of a narrow-sense code over GF(16).',
        'RS(15,11) takes 15 hexadecimal symbols and BCH(15,7) takes 15 bits, highest polynomial degree first. Both use α = x modulo x⁴ + x + 1. For each root α¹ through α⁴, the trace shows the running polynomial value in hex after each symbol.',
        'A received word ending in a single 1 with every other coefficient zero gives S₁ = S₂ = S₃ = S₄ = 1.', [
            field('Code','RS(15,11)',['RS(15,11)','BCH(15,7)']),field('Received word (highest degree first)','000000000000001')
        ], ([code,input]) => {
            const text = input.replace(/\s+/g,'');
            if (!(code === 'RS(15,11)' ? /^[\da-f]{15}$/i : /^[01]{15}$/).test(text)) throw new Error(code === 'RS(15,11)' ? 'Enter 15 hexadecimal symbols.' : 'Enter 15 binary coefficients.');
            let root = 1;
            const syndromes: number[] = [], trace: string[] = [];
            for (let i = 1; i <= 4; i++) {
                root = multiply(root,2);
                let acc = 0;
                const values = [...text].map(symbol => {
                    acc = multiply(acc,root) ^ parseInt(symbol,16);
                    return acc.toString(16).toUpperCase();
                });
                syndromes.push(acc);
                trace.push('S' + i + ' at 0x' + root.toString(16).toUpperCase() + ': ' + values.join(' '));
            }
            return { 'Syndromes (S1–S4, hex)': syndromes.map(s => s.toString(16).toUpperCase()).join(' '), Result: syndromes.some(Boolean) ? 'Nonzero syndrome: the received word fails the code checks.' : 'All syndromes zero: the received word belongs to the code.', 'Evaluation trace': trace.join('\n') };
        })
};
