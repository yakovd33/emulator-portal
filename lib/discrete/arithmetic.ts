import { calculator, field } from '../calculator';

import { parseWord } from './word';

const binary = (n: bigint, width: number) => BigInt.asUintN(width,n).toString(2).padStart(width,'0');

function halfValue(raw: number) {
    const e = raw >>> 10, fraction = raw & 1023;
    return e ? (1 + fraction / 1024) * 2 ** (e - 15) : fraction * 2 ** -24;
}
function encodeHalf(n: number) {
    const sign = (n < 0 || Object.is(n,-0)) ? 0x8000 : 0;
    const x = Math.abs(n);
    if (Number.isNaN(x)) return 0x7e00;
    if (x >= 65520) return sign + 0x7c00;
    // Search finite half values directly to avoid double rounding through float32.
    let low = 0, high = 0x7bff;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (halfValue(mid) <= x) low = mid;
        else high = mid - 1;
    }
    if (low < 0x7bff) {
        const down = x - halfValue(low), up = halfValue(low + 1) - x;
        if (up < down || (up === down && low % 2)) low++;
    }
    return sign + low;
}

function floatPage(width: number, precision: string, exponentBits: number) {
    return calculator(`IEEE-754 ${precision}-Precision (${width}-bit) Float Visualizer`, 'Inspect the sign, exponent and fraction of a floating-point word.',
        'Enter a decimal value (including -0, Infinity or NaN), or choose hex to inspect an exact bit pattern. Decimal input is parsed as a JavaScript binary64 value and rounded to the selected format.',
        'In every format, −1.5 has sign 1, unbiased exponent 0 and significand 1.5.', [field('Input format','Decimal',['Decimal','Hex bits']),field('Input value','-1.5')], ([mode, input]) => {
            const raw = input.trim(), view = new DataView(new ArrayBuffer(8));
            let word: bigint;
            if (mode === 'Hex bits') {
                const digits = raw.replace(/^0x/i,'');
                if (!/^[\da-f]+$/i.test(digits) || digits.length > width / 4) throw new Error('Enter up to ' + width / 4 + ' hexadecimal digits.');
                word = BigInt('0x' + digits);
            } else {
                if (!/^(?:NaN|[+-]?Infinity|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i.test(raw)) throw new Error('Enter a decimal value, Infinity or NaN.');
                const n = /infinity$/i.test(raw) ? (raw.startsWith('-') ? -Infinity : Infinity) : Number(raw);
                if (width === 16) word = BigInt(encodeHalf(n));
                else if (width === 32) { view.setFloat32(0,n); word = BigInt(view.getUint32(0)); }
                else { view.setFloat64(0,n); word = view.getBigUint64(0); }
            }
            const bits = binary(word,width), sign = bits[0], exp = bits.slice(1,1+exponentBits), fraction = bits.slice(1+exponentBits);
            const e = parseInt(exp,2), f = parseInt(fraction,2), bias = 2 ** (exponentBits-1)-1;
            const kind = e === 2*bias+1 ? (f ? 'NaN' : 'Infinity') : e ? 'Normal' : f ? 'Subnormal' : 'Zero';
            const unbiased = e ? e - bias : 1 - bias;
            const significand = (e ? 1 : 0) + f / 2 ** fraction.length;
            const magnitude = kind === 'Infinity' ? Infinity : kind === 'NaN' ? NaN : significand * 2 ** unbiased;
            const value = sign === '1' ? -magnitude : magnitude;
            return { 'Stored value': Object.is(value,-0) ? '-0' : String(value), Classification: kind, 'Hex word': '0x' + word.toString(16).toUpperCase().padStart(width/4,'0'), 'Sign | exponent | fraction': [sign,exp,fraction].join(' | '), 'Unbiased exponent': kind === 'Normal' || kind === 'Subnormal' ? String(unbiased) : '—' };
        });
}

function unsignedBits(text: string) {
    const bits = text.trim().replace(/^0b/i,'');
    if (!/^[01]{1,64}$/.test(bits)) throw new Error('Enter one to 64 binary digits per operand.');
    return bits;
}

function digitArithmetic(operation: string, first: string, second: string) {
    const a = unsignedBits(first), b = unsignedBits(second), width = Math.max(a.length,b.length);
    const x = BigInt('0b' + a), y = BigInt('0b' + b);
    const steps: string[] = [];
    let result = 0n;
    if (operation === 'Multiply') {
        for (let i = 0; i < b.length; i++) {
            const part = b[b.length - 1 - i] === '1' ? x << BigInt(i) : 0n;
            result += part;
            steps.push(`Bit ${i}: add ${part.toString(2)} → ${result.toString(2)}`);
        }
    } else {
        const subtract = operation === 'Subtract';
        let carry = 0;
        for (let i = 0; i < width; i++) {
            const left = Number(a[a.length-1-i] || 0), right = Number(b[b.length-1-i] || 0);
            const total = subtract ? left - right - carry : left + right + carry;
            const bit = total & 1, next = subtract ? Number(total < 0) : total >> 1;
            result |= BigInt(bit) << BigInt(i);
            steps.push(`Bit ${i}: ${left} ${subtract ? '−' : '+'} ${right} ${subtract ? '−' : '+'} ${carry} → ${bit}, ${subtract ? 'borrow' : 'carry'} ${next}`);
            carry = next;
        }
        result += (subtract ? -1n : 1n) * (BigInt(carry) << BigInt(width));
    }
    return { 'Binary result': result.toString(2), 'Decimal result': String(result), 'Steps (least significant bit first)': steps.join('\n') };
}

export const arithmeticPages = {
    'bit-flipper': calculator('8/16/32/64-Bit Signed/Unsigned Bit-Flipper', 'Toggle bits and inspect the signed and unsigned interpretations of the resulting word.',
        'Enter decimal, 0x hexadecimal or 0b binary. Bit 0 is the least significant bit. Signed values use two’s complement.', 'Setting bit 7 in an 8-bit zero word gives unsigned 128 and signed −128.', [
            field('Word width','8',['8','16','32','64']),field('Word value','0x2A')
        ], ([width,raw]) => {
            const n = Number(width), word = parseWord(raw,n);
            return { Binary: binary(word,n), Hex: '0x' + word.toString(16).toUpperCase().padStart(n/4,'0'), Unsigned: String(word), Signed: String(BigInt.asIntN(n,word)) };
        }),
    'float16': floatPage(16,'Half',5), 'float32': floatPage(32,'Single',8), 'float64': floatPage(64,'Double',11),
    'binary-arithmetic': calculator('Binary Addition/Subtraction/Multiplication Step-by-Step Calculator','Follow carries, borrows and shifted partial products.',
        'Enter two unsigned binary operands. Subtraction displays a leading minus for a negative mathematical result. Multiplication accumulates one partial product per multiplier bit.', '1011 + 0110 produces 10001.', [
            field('Operation','Add',['Add','Subtract','Multiply']),field('First binary operand','1011'),field('Second binary operand','0110')
        ], ([op,a,b]) => digitArithmetic(op,a,b)),
    'booth-multiply': calculator('Booth’s Multiplication Algorithm Visualizer','Trace signed radix-2 multiplication through the accumulator and multiplier.',
        'Enter signed decimal integers that fit the chosen width. Inspect Q₀ and Q₋₁ to decide whether to add or subtract M before each arithmetic right shift. An extra accumulator bit handles the most negative multiplicand.',
        'At four bits, −7 × 3 yields the eight-bit product 11101011 (−21).', [
            field('Operand width (bits)','4',['4','8','16','32']),field('Multiplicand M (signed decimal)','-7'),field('Multiplier Q (signed decimal)','3')
        ], ([width,mText,qText]) => {
            const n = Number(width);
            function operand(text: string) {
                if (!/^-?\d{1,11}$/.test(text.trim())) throw new Error('Enter signed decimal integers.');
                const value = BigInt(text.trim());
                if (BigInt.asIntN(n,value) !== value) throw new Error('Both operands must fit the selected signed width.');
                return value;
            }
            const m = operand(mText);
            let q = BigInt.asUintN(n,operand(qText)), a = 0n, prior = 0n;
            const steps = ['Step  Pair  Action  A' + ' '.repeat(n) + 'Q' + ' '.repeat(n) + 'Q₋₁'];
            for (let i = 1; i <= n; i++) {
                const last = q & 1n, pair = String(last) + String(prior);
                const action = pair === '01' ? 'A+M' : pair === '10' ? 'A−M' : '—';
                if (pair === '01') a += m;
                if (pair === '10') a -= m;
                q = (q >> 1n) | ((a & 1n) << BigInt(n-1));
                a >>= 1n;
                prior = last;
                steps.push(`${String(i).padEnd(6)}${pair}    ${action.padEnd(8)}${binary(a,n+1)}  ${binary(q,n)}  ${prior}`);
            }
            const product = BigInt.asIntN(2*n,(a << BigInt(n)) | q);
            return { 'Signed product': String(product), 'Product bits': binary(product,2*n), 'Registers after each shift': steps.join('\n') };
        }),
    'nonrestoring-division': calculator('Non-Restoring Binary Division Visualizer','Follow the partial remainder and quotient at each shift.',
        'Enter an unsigned binary dividend and nonzero divisor. Each step shifts in a dividend bit and adds or subtracts the divisor according to the previous remainder sign. A final addition restores a negative remainder.',
        '1101 ÷ 11 gives quotient 100 and remainder 1.', [field('Dividend (binary)','1101'),field('Divisor (binary)','11')], ([left,right]) => {
            const dividend = unsignedBits(left), d = BigInt('0b'+unsignedBits(right));
            if (!d) throw new Error('Divisor must be nonzero.');
            let r = 0n, q = 0n;
            const steps: string[] = [];
            for (const bit of dividend) {
                const subtract = r >= 0n;
                r = (r << 1n) + BigInt(bit) + (subtract ? -d : d);
                q = (q << 1n) + (r >= 0n ? 1n : 0n);
                steps.push(`Shift in ${bit}, ${subtract ? 'subtract' : 'add'} divisor → R = ${r.toString(2)}, Q = ${q.toString(2)}`);
            }
            if (r < 0n) { r += d; steps.push('Restore R by adding the divisor → ' + r.toString(2)); }
            return { Quotient: q.toString(2), Remainder: r.toString(2), Steps: steps.join('\n') };
        })
};
