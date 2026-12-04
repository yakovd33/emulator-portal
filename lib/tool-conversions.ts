import type { ToolId } from './tool-pages';
import { decode as decodeEntities, encode as encodeEntities } from 'html-entities';
import { parseHexBytes } from './hex-bytes';

type Output = { label: string; value: string };
export type ToolResult = { outputs: Output[]; error?: string };

const error = (message: string): ToolResult => ({ outputs: [], error: message });
const result = (...outputs: Output[]): ToolResult => ({ outputs });
const byteHex = (value: number) => value.toString(16).toUpperCase().padStart(2, '0');
const utf8 = new TextEncoder();
const wellFormed = (value: string) => ![...value].some(char => {
    const code = char.codePointAt(0)!;
    return code >= 0xD800 && code <= 0xDFFF;
});

const base32Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const base58Alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeBase32(bytes: Uint8Array): string {
    let bits = 0, buffer = 0, text = '';
    for (const byte of bytes) {
        buffer = (buffer << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            text += base32Alphabet[(buffer >> bits) & 31];
        }
    }
    if (bits) text += base32Alphabet[(buffer << (5 - bits)) & 31];
    return text.padEnd(Math.ceil(text.length / 8) * 8, '=');
}

function decodeBase32(text: string): Uint8Array | null {
    if (!/^(?:[A-Z2-7]{8})*(?:[A-Z2-7]{2}======|[A-Z2-7]{4}====|[A-Z2-7]{5}===|[A-Z2-7]{7}=)?$/.test(text)) return null;
    let bits = 0, buffer = 0;
    const bytes: number[] = [];
    for (const char of text.replace(/=+$/, '')) {
        buffer = (buffer << 5) | base32Alphabet.indexOf(char);
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 255);
        }
    }
    const result = Uint8Array.from(bytes);
    return encodeBase32(result) === text ? result : null;
}

function encodeBase58(bytes: Uint8Array): string {
    let number = 0n;
    for (const byte of bytes) number = number * 256n + BigInt(byte);
    let encoded = '';
    while (number > 0n) {
        encoded = base58Alphabet[Number(number % 58n)] + encoded;
        number /= 58n;
    }
    let zeros = 0;
    while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
    return '1'.repeat(zeros) + encoded;
}

function decodeBase58(text: string): Uint8Array | null {
    let number = 0n;
    for (const char of text) {
        const index = base58Alphabet.indexOf(char);
        if (index < 0) return null;
        number = number * 58n + BigInt(index);
    }
    const bytes: number[] = [];
    while (number > 0n) {
        bytes.push(Number(number % 256n));
        number /= 256n;
    }
    bytes.reverse();
    let zeros = 0;
    while (text[zeros] === '1') zeros++;
    return Uint8Array.from([...Array(zeros).fill(0), ...bytes]);
}

function decodeUtf8(bytes: Uint8Array): string | null {
    try {
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch (issue) {
        if (!(issue instanceof TypeError)) throw issue;
        return null;
    }
}

function decodeEscapes(value: string): string | null {
    let output = '';
    for (let i = 0; i < value.length;) {
        if (value[i] !== '\\') {
            output += value[i++];
            continue;
        }
        if (value[i + 1] === 'x') {
            const bytes: number[] = [];
            while (value.slice(i, i + 2) === '\\x') {
                const hex = value.slice(i + 2, i + 4);
                if (!/^[0-9a-f]{2}$/i.test(hex)) return null;
                bytes.push(parseInt(hex, 16));
                i += 4;
            }
            const decoded = decodeUtf8(Uint8Array.from(bytes));
            if (decoded === null) return null;
            output += decoded;
            continue;
        }
        const rest = value.slice(i);
        const unicode = /^\\u(?:\{([0-9a-f]{1,6})\}|([0-9a-f]{4}))/i.exec(rest);
        if (unicode) {
            const code = parseInt(unicode[1] || unicode[2], 16);
            if (code > 0x10FFFF || (unicode[1] && code >= 0xD800 && code <= 0xDFFF)) return null;
            output += unicode[1] ? String.fromCodePoint(code) : String.fromCharCode(code);
            i += unicode[0].length;
            continue;
        }
        const simple: Record<string, string> = { '\\': '\\', n: '\n', r: '\r', t: '\t' };
        if (!Object.hasOwn(simple, value[i + 1])) return null;
        output += simple[value[i + 1]];
        i += 2;
    }
    return wellFormed(output) ? output : null;
}

const bcd = ['0000', '0001', '0010', '0011', '0100', '0101', '0110', '0111', '1000', '1001'];
const excess3 = ['0011', '0100', '0101', '0110', '0111', '1000', '1001', '1010', '1011', '1100'];
const aiken = ['0000', '0001', '0010', '0011', '0100', '1011', '1100', '1101', '1110', '1111'];

function decimalCode(value: string, mode: string, codes: string[], label: string): ToolResult {
    if (mode === 'encode') {
        if (!/^\d+$/.test(value)) return error('Enter decimal digits 0–9 without a sign or decimal point.');
        return result({ label, value: [...value].map(digit => codes[Number(digit)]).join(' ') });
    }
    if (mode !== 'decode') return error('Choose a valid direction.');
    const bits = value.replace(/\s/g, '');
    if (!/^[01]+$/.test(bits) || bits.length % 4 !== 0) return error('Enter complete 4-bit groups containing only 0 and 1.');
    const decoded = bits.match(/.{4}/g)!.map(group => codes.indexOf(group));
    if (decoded.includes(-1)) return error(`One or more groups are not valid ${label} digits.`);
    return result({ label: 'Decimal digits', value: decoded.join('') });
}

const sizeUnits: Record<string, bigint> = {
    bit: 1n, byte: 8n, KB: 8000n, KiB: 8192n, MB: 8000000n, MiB: 8388608n,
    GB: 8000000000n, GiB: 8589934592n, TB: 8000000000000n, TiB: 8796093022208n
};
const rateUnits: Record<string, bigint> = {
    bps: 1n, Kbps: 1000n, Mbps: 1000000n, Gbps: 1000000000n,
    'B/s': 8n, 'KB/s': 8000n, 'MB/s': 8000000n, 'GB/s': 8000000000n, 'KiB/s': 8192n, 'MiB/s': 8388608n
};

function unitConversion(value: string, from: string, to: string, units: Record<string, bigint>): ToolResult {
    const match = /^(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(value);
    if (!match) return error('Enter a non-negative decimal number.');
    if (!Object.hasOwn(units, from) || !Object.hasOwn(units, to)) return error('Choose valid units.');
    const fraction = match[2] ?? match[3] ?? '';
    const numerator = BigInt((match[1] || '0') + fraction) * units[from];
    const denominator = 10n ** BigInt(fraction.length) * units[to];
    let text = (numerator / denominator).toString();
    let remainder = numerator % denominator;
    if (remainder) {
        let digits = '';
        while (remainder && digits.length < 40) {
            remainder *= 10n;
            digits += (remainder / denominator).toString();
            remainder %= denominator;
        }
        text += '.' + digits + (remainder ? '…' : '');
    }
    return result({ label: `Result (${to})`, value: text });
}

function positiveNumber(text: string | undefined): number | null {
    if (!text || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim())) return null;
    const number = Number(text);
    return Number.isFinite(number) && number > 0 ? number : null;
}

function finiteNumber(text: string | undefined): number | null {
    if (!text || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim())) return null;
    const number = Number(text);
    const mantissa = text.trim().split(/[eE]/)[0];
    return Number.isFinite(number) && !(number === 0 && /[1-9]/.test(mantissa)) ? number : null;
}

function resolution(value: string | undefined): number | null {
    if (!value || !/^\d+$/.test(value)) return null;
    const bits = Number(value);
    return bits >= 1 && bits <= 32 ? bits : null;
}

function positiveFinite(...values: number[]) {
    return values.every(number => Number.isFinite(number) && number > 0);
}

function formatted(number: number) {
    return Number(number.toPrecision(8)).toString();
}

function signedInteger(value: string | undefined): bigint | null {
    if (!value || !/^[+-]?\d+$/.test(value.trim())) return null;
    return BigInt(value.trim());
}

function bitWidth(value: string | undefined): number | null {
    return value && ['8', '16', '32', '64'].includes(value) ? Number(value) : null;
}

export function calculateTool(id: ToolId, raw: string, options: Record<string, string>): ToolResult {
    const value = ['ascii-converter', 'url-encoder', 'unicode-inspector', 'base32-base58', 'html-entities', 'escape-sequences'].includes(id) ? raw : raw.trim();
    if (!value) return { outputs: [] };
    switch (id) {
        case 'unicode-inspector': {
            if (!wellFormed(value)) return error('The text contains an unpaired UTF-16 surrogate.');
            const lines = [...value].map(char => {
                const point = char.codePointAt(0)!;
                const units = Array.from({ length: char.length }, (_, i) => char.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'));
                return `U+${point.toString(16).toUpperCase().padStart(4, '0')}  UTF-8: ${Array.from(utf8.encode(char), byteHex).join(' ')}  UTF-16: ${units.join(' ')}`;
            });
            return result({ label: 'Code points and encodings', value: lines.join('\n') });
        }
        case 'base32-base58': {
            if (!['encode', 'decode'].includes(options.mode) || !['base32', 'base58'].includes(options.alphabet)) return error('Choose a valid encoding and direction.');
            if (value.length > 2048) return error('Encoded input is limited to 2,048 characters.');
            if (options.mode === 'encode') {
                if (!wellFormed(value)) return error('The text contains an unpaired UTF-16 surrogate.');
                const bytes = utf8.encode(value);
                if (bytes.length > 1024) return error('Text is limited to 1,024 UTF-8 bytes.');
                return result({ label: 'Encoded text', value: options.alphabet === 'base32' ? encodeBase32(bytes) : encodeBase58(bytes) });
            }
            const bytes = options.alphabet === 'base32' ? decodeBase32(value) : decodeBase58(value);
            if (!bytes) return error('Enter valid canonical encoded text.');
            if (bytes.length > 1024) return error('Decoded text is limited to 1,024 UTF-8 bytes.');
            const decoded = decodeUtf8(bytes);
            if (decoded === null) return error('The decoded bytes are not valid UTF-8 text.');
            return result({ label: 'Decoded text', value: decoded });
        }
        case 'html-entities':
            if (options.mode !== 'encode' && options.mode !== 'decode') return error('Choose a valid direction.');
            return result({ label: options.mode === 'encode' ? 'Encoded text' : 'Decoded text', value: options.mode === 'encode' ? encodeEntities(value) : decodeEntities(value, { level: 'html5', scope: 'strict' }) });
        case 'escape-sequences': {
            if (!['encode', 'decode'].includes(options.mode) || !['utf8', 'utf16'].includes(options.format)) return error('Choose a valid direction and format.');
            if (options.mode === 'decode') {
                const decoded = decodeEscapes(value);
                return decoded === null ? error('Enter valid escapes and UTF-8 bytes; incomplete or unpaired Unicode escapes are not supported.') : result({ label: 'Decoded text', value: decoded });
            }
            if (!wellFormed(value)) return error('The text contains an unpaired UTF-16 surrogate.');
            const escaped = options.format === 'utf8'
                ? Array.from(utf8.encode(value), byte => '\\x' + byteHex(byte)).join('')
                : Array.from({ length: value.length }, (_, i) => '\\u' + value.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('');
            return result({ label: 'Escaped text', value: escaped });
        }
        case 'video-bandwidth': {
            const width = positiveNumber(value), height = positiveNumber(options.height);
            const refresh = positiveNumber(options.refresh), depth = positiveNumber(options.depth);
            if (width === null || height === null || refresh === null || depth === null || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || !Number.isSafeInteger(depth)) return error('Enter positive integer dimensions and bit depth, and a positive frame rate.');
            const bits = width * height * refresh * depth;
            const gbps = bits / 1e9, mbps = bits / 8e6, frame = width * height * depth / 8 / 1048576;
            if (!positiveFinite(bits, gbps, mbps, frame)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Active data rate (Gbit/s)', value: formatted(gbps) }, { label: 'Active data rate (MB/s)', value: formatted(mbps) }, { label: 'Per frame (MiB)', value: formatted(frame) });
        }
        case 'camera-storage': {
            const cameras = positiveNumber(value), bitrate = positiveNumber(options.bitrate), hours = positiveNumber(options.hours), days = positiveNumber(options.days), capacity = positiveNumber(options.capacity);
            if (cameras === null || !Number.isSafeInteger(cameras) || bitrate === null || hours === null || hours > 24 || days === null || capacity === null) return error('Enter a whole number of cameras, positive bitrate, days and capacity, and between 0 and 24 recording hours per day.');
            const dailyGB = cameras * bitrate * hours * 3600 / 8000;
            const requiredTB = dailyGB * days / 1000;
            const retention = capacity * 1000 / dailyGB;
            if (!positiveFinite(dailyGB, requiredTB, retention)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Storage per day (GB)', value: formatted(dailyGB) }, { label: 'Storage for desired retention (TB)', value: formatted(requiredTB) }, { label: 'Estimated retention (days)', value: formatted(retention) });
        }
        case 'octal-converter': {
            if (!/^-?[0-7]+$/.test(value)) return error('Enter an octal integer using digits 0–7.');
            const negative = value.startsWith('-');
            const number = BigInt('0o' + (negative ? value.slice(1) : value));
            const sign = negative && number !== 0n ? '-' : '';
            return result(
                { label: 'Binary', value: sign + number.toString(2) },
                { label: 'Hexadecimal', value: sign + number.toString(16).toUpperCase() },
                { label: 'Decimal', value: sign + number.toString() }
            );
        }
        case 'bcd-converter':
            return decimalCode(value, options.mode, bcd, 'BCD');
        case 'excess-3-aiken':
            if (options.code !== 'aiken' && options.code !== 'excess3') return error('Choose a valid code.');
            return decimalCode(value, options.mode, options.code === 'aiken' ? aiken : excess3, options.code === 'aiken' ? 'Aiken' : 'Excess-3');
        case 'gray-code': {
            if (!/^[01]+$/.test(value)) return error('Enter bits using only 0 and 1.');
            if (options.mode !== 'encode' && options.mode !== 'decode') return error('Choose a valid direction.');
            let converted = value[0];
            for (let i = 1; i < value.length; i++) {
                const previous = options.mode === 'encode' ? value[i - 1] : converted[i - 1];
                converted += value[i] === previous ? '0' : '1';
            }
            return result({ label: options.mode === 'encode' ? 'Gray code' : 'Binary', value: converted });
        }
        case 'ascii-converter': {
            const codes = [...value].map(char => char.codePointAt(0)!);
            if (codes.some(code => code > 127)) return error('ASCII supports only characters U+0000–U+007F.');
            return result(
                { label: 'Hexadecimal bytes', value: codes.map(byteHex).join(' ') },
                { label: 'Binary bytes', value: codes.map(code => code.toString(2).padStart(8, '0')).join(' ') }
            );
        }
        case 'url-encoder':
            if (options.mode !== 'encode' && options.mode !== 'decode') return error('Choose a valid direction.');
            try {
                return result({ label: options.mode === 'encode' ? 'Encoded component' : 'Decoded component', value: options.mode === 'encode' ? encodeURIComponent(value) : decodeURIComponent(value) });
            } catch (issue) {
                if (!(issue instanceof URIError)) throw issue;
                return error(options.mode === 'encode' ? 'The text contains an invalid Unicode character.' : 'Enter a valid percent-encoded UTF-8 component.');
            }
        case 'rgb565-converter': {
            const hex = value.replace(/^#/, '');
            if (options.mode !== 'encode' && options.mode !== 'decode') return error('Choose a valid direction.');
            if (!(options.mode === 'encode' ? /^[0-9a-f]{6}$/i : /^[0-9a-f]{4}$/i).test(hex)) return error(options.mode === 'encode' ? 'Enter six RGB888 hexadecimal digits.' : 'Enter four RGB565 hexadecimal digits.');
            const packed = options.mode === 'encode'
                ? ((parseInt(hex.slice(0, 2), 16) >> 3) << 11) | ((parseInt(hex.slice(2, 4), 16) >> 2) << 5) | (parseInt(hex.slice(4, 6), 16) >> 3)
                : parseInt(hex, 16);
            const red = (packed >> 11) & 31;
            const green = (packed >> 5) & 63;
            const blue = packed & 31;
            const expanded = '#' + byteHex((red << 3) | (red >> 2)) + byteHex((green << 2) | (green >> 4)) + byteHex((blue << 3) | (blue >> 2));
            return result(
                { label: 'RGB565 hex', value: packed.toString(16).toUpperCase().padStart(4, '0') },
                { label: 'RGB565 binary', value: packed.toString(2).padStart(16, '0') },
                { label: 'Expanded RGB888', value: expanded }
            );
        }
        case 'hex-dump': {
            const bytes = parseHexBytes(value);
            if (!bytes) return error('Enter complete hexadecimal byte pairs, optionally separated by spaces or commas.');
            const rows: string[] = [];
            for (let offset = 0; offset < bytes.length; offset += 16) {
                const row = bytes.slice(offset, offset + 16);
                const hex = row.map(byteHex).join(' ').padEnd(47, ' ');
                const ascii = row.map(byte => byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.').join('');
                rows.push(`${offset.toString(16).toUpperCase().padStart(8, '0')}  ${hex}  |${ascii}|`);
            }
            return result(
                { label: 'Hex dump', value: rows.join('\n') },
                { label: 'C array', value: `const uint8_t data[] = { ${bytes.map(byte => '0x' + byteHex(byte)).join(', ')} };` }
            );
        }
        case 'data-size':
            return unitConversion(value, options.from, options.to, sizeUnits);
        case 'data-rate':
            return unitConversion(value, options.from, options.to, rateUnits);
        case 'arbitrary-base': {
            const from = Number(options.from);
            const to = Number(options.to);
            if (!Number.isInteger(from) || from < 2 || from > 62 || !Number.isInteger(to) || to < 2 || to > 62) return error('Choose bases from 2 to 62.');
            const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
            const sign = value.startsWith('-') ? '-' : '';
            const digits = /^[+-]/.test(value) ? value.slice(1) : value;
            if (!/^[0-9A-Za-z]+$/.test(digits)) return error('Enter an integer using digits valid for the source base.');
            let number = 0n;
            for (const rawDigit of digits) {
                const digit = from <= 36 ? rawDigit.toUpperCase() : rawDigit;
                const index = alphabet.indexOf(digit);
                if (index < 0 || index >= from) return error(`Enter digits valid for base ${from}.`);
                number = number * BigInt(from) + BigInt(index);
            }
            let current = number;
            let converted = '';
            do {
                converted = alphabet[Number(current % BigInt(to))] + converted;
                current /= BigInt(to);
            } while (current);
            return result({ label: `Base ${to}`, value: (number ? sign : '') + converted });
        }
        case 'twos-complement': {
            const width = bitWidth(options.width);
            const first = signedInteger(value);
            const second = signedInteger(options.operand);
            if (!width) return error('Choose a supported bit width.');
            if (first === null || second === null) return error('Enter two signed decimal integers.');
            if (options.operation !== 'add' && options.operation !== 'subtract') return error('Choose addition or subtraction.');
            const limit = 1n << BigInt(width - 1);
            if (first < -limit || first >= limit || second < -limit || second >= limit) return error(`Each operand must be between ${-limit} and ${limit - 1n}.`);
            const exact = options.operation === 'add' ? first + second : first - second;
            const modulus = limit * 2n;
            const bits = ((exact % modulus) + modulus) % modulus;
            const wrapped = bits >= limit ? bits - modulus : bits;
            return result(
                { label: 'Signed result', value: wrapped.toString() },
                { label: `${width}-bit binary`, value: bits.toString(2).padStart(width, '0') },
                { label: 'Hexadecimal', value: bits.toString(16).toUpperCase().padStart(width / 4, '0') },
                { label: 'Signed overflow', value: exact < -limit || exact >= limit ? `Yes (exact result: ${exact})` : 'No' }
            );
        }
        case 'ones-complement': {
            const width = bitWidth(options.width);
            const number = signedInteger(value);
            if (!width) return error('Choose a supported bit width.');
            if (number === null) return error('Enter a signed decimal integer.');
            const limit = (1n << BigInt(width - 1)) - 1n;
            if (number < -limit || number > limit) return error(`The value must be between ${-limit} and ${limit}.`);
            const negative = value.startsWith('-');
            const magnitude = number < 0n ? -number : number;
            const mask = (1n << BigInt(width)) - 1n;
            const ones = negative ? mask ^ magnitude : magnitude;
            const signMagnitude = negative ? (1n << BigInt(width - 1)) | magnitude : magnitude;
            return result(
                { label: 'One’s complement', value: ones.toString(2).padStart(width, '0') },
                { label: 'Sign-magnitude', value: signMagnitude.toString(2).padStart(width, '0') }
            );
        }
        case 'parity-bit': {
            if (options.parity === 'lrc') {
                const bytes = parseHexBytes(value);
                if (!bytes) return error('Enter complete hexadecimal byte pairs.');
                const lrc = bytes.reduce((acc, byte) => acc ^ byte, 0);
                return result({ label: 'XOR LRC (hex)', value: byteHex(lrc) }, { label: 'LRC bits', value: lrc.toString(2).padStart(8, '0') });
            }
            if (options.parity !== 'even' && options.parity !== 'odd') return error('Choose a valid parity method.');
            const bits = value.replace(/\s/g, '');
            if (!/^[01]+$/.test(bits)) return error('Enter bits using only 0 and 1.');
            const ones = [...bits].filter(bit => bit === '1').length;
            const parity = (ones + (options.parity === 'odd' ? 1 : 0)) % 2;
            return result({ label: 'Parity bit', value: String(parity) }, { label: 'Data followed by parity', value: bits + parity }, { label: 'Data 1 bits', value: String(ones) });
        }
        case 'rgb888-converter': {
            const hex = value.replace(/^#/, '');
            if (!/^[0-9a-f]{6}$/i.test(hex)) return error('Enter six RGB888 hexadecimal digits.');
            const channels = [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16));
            const [r, g, b] = channels.map(channel => channel / 255);
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const delta = max - min;
            const lightness = (max + min) / 2;
            const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
            let hue = 0;
            if (delta) {
                hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
                hue = (hue * 60 + 360) % 360;
            }
            const black = 1 - max;
            const cmy = max ? [r, g, b].map(channel => (max - channel) / max * 100) : [0, 0, 0];
            return result(
                { label: 'RGB hex', value: '#' + hex.toUpperCase() },
                { label: 'RGB channels', value: `rgb(${channels.join(', ')})` },
                { label: 'HSL', value: `hsl(${formatted(hue)}deg, ${formatted(saturation * 100)}%, ${formatted(lightness * 100)}%)` },
                { label: 'CMYK', value: `${cmy.map(component => formatted(component) + '%').join(', ')}, ${formatted(black * 100)}%` }
            );
        }
        case 'capacitor-code': {
            if (!/^\d{2}[0-6]$/.test(value)) return error('Enter three digits with a multiplier from 0 to 6.');
            const pf = Number(value.slice(0, 2)) * 10 ** Number(value[2]);
            return result({ label: 'Picofarads (pF)', value: String(pf) }, { label: 'Nanofarads (nF)', value: formatted(pf / 1000) }, { label: 'Microfarads (µF)', value: formatted(pf / 1000000) });
        }
        case 'resistor-network':
        case 'capacitor-network': {
            const numbers = value.split(/[\s,]+/).map(positiveNumber);
            if (numbers.some(number => number === null)) return error('Enter positive values separated by commas or spaces.');
            const values = numbers.filter((number): number is number => number !== null);
            const sum = values.reduce((total, number) => total + number, 0);
            const reciprocal = 1 / values.reduce((total, number) => total + 1 / number, 0);
            if (!Number.isFinite(sum) || !Number.isFinite(reciprocal) || reciprocal === 0) return error('Values are outside the supported numeric range.');
            const isResistor = id === 'resistor-network';
            const unit = isResistor ? 'Ω' : 'nF';
            return result(
                { label: `Series (${unit})`, value: formatted(isResistor ? sum : reciprocal) },
                { label: `Parallel (${unit})`, value: formatted(isResistor ? reciprocal : sum) }
            );
        }
        case 'rc-filter': {
            const resistance = positiveNumber(value);
            const capacitance = positiveNumber(options.capacitance);
            if (resistance === null || capacitance === null) return error('Enter positive resistance and capacitance values.');
            const tau = resistance * capacitance * 1e-9;
            const frequency = 1 / (2 * Math.PI * tau);
            const microseconds = tau * 1e6;
            if (!Number.isFinite(frequency) || !Number.isFinite(microseconds) || frequency === 0 || tau === 0 || microseconds === 0) return error('Values are outside the supported numeric range.');
            return result({ label: 'Cutoff frequency (Hz)', value: formatted(frequency) }, { label: 'Time constant (µs)', value: formatted(microseconds) });
        }
        case 'led-resistor': {
            const supply = positiveNumber(value);
            const forward = positiveNumber(options.forward);
            const current = positiveNumber(options.current);
            if (supply === null || forward === null || current === null) return error('Enter positive voltage and current values.');
            if (supply <= forward) return error('The supply voltage must exceed the LED forward voltage.');
            const amps = current / 1000;
            const resistor = (supply - forward) / amps;
            const power = (supply - forward) * amps;
            if (!Number.isFinite(resistor) || !Number.isFinite(power) || resistor === 0 || power === 0) return error('Values are outside the supported numeric range.');
            return result({ label: 'Ideal resistance (Ω)', value: formatted(resistor) }, { label: 'Resistor dissipation (W)', value: formatted(power) });
        }
        case 'rl-filter': {
            const resistance = positiveNumber(value);
            const inductance = positiveNumber(options.inductance);
            if (resistance === null || inductance === null) return error('Enter positive resistance and inductance values.');
            const henries = inductance * 1e-3;
            const frequency = resistance / (2 * Math.PI * henries);
            const microseconds = (henries / resistance) * 1e6;
            if (!positiveFinite(henries, frequency, microseconds)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Cutoff frequency (Hz)', value: formatted(frequency) }, { label: 'Time constant (µs)', value: formatted(microseconds) });
        }
        case 'lc-resonance': {
            const inductance = positiveNumber(value);
            const capacitance = positiveNumber(options.capacitance);
            if (inductance === null || capacitance === null) return error('Enter positive inductance and capacitance values.');
            const henries = inductance * 1e-6;
            const farads = capacitance * 1e-9;
            const frequency = 1 / (2 * Math.PI * Math.sqrt(henries) * Math.sqrt(farads));
            if (!positiveFinite(henries, farads, frequency)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Resonant frequency (Hz)', value: formatted(frequency) });
        }
        case 'timer-astable': {
            const r1 = positiveNumber(value);
            const r2 = positiveNumber(options.r2);
            const capacitance = positiveNumber(options.capacitance);
            if (r1 === null || r2 === null || capacitance === null) return error('Enter positive R1, R2 and capacitance values.');
            const farads = capacitance * 1e-9;
            const high = Math.LN2 * (r1 + r2) * farads;
            const low = Math.LN2 * r2 * farads;
            const period = high + low;
            const frequency = 1 / period;
            const highMs = high * 1000;
            const lowMs = low * 1000;
            if (!positiveFinite(farads, high, low, period, frequency, highMs, lowMs)) return error('Values are outside the supported numeric range.');
            return result(
                { label: 'Frequency (Hz)', value: formatted(frequency) },
                { label: 'Duty cycle (%)', value: formatted(high / period * 100) },
                { label: 'High time (ms)', value: formatted(highMs) },
                { label: 'Low time (ms)', value: formatted(lowMs) }
            );
        }
        case 'timer-monostable': {
            const resistance = positiveNumber(value);
            const capacitance = positiveNumber(options.capacitance);
            if (resistance === null || capacitance === null) return error('Enter positive resistance and capacitance values.');
            const farads = capacitance * 1e-9;
            const durationMs = Math.log(3) * resistance * farads * 1000;
            if (!positiveFinite(farads, durationMs)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Pulse duration (ms)', value: formatted(durationMs) });
        }
        case 'opamp-gain': {
            const feedback = positiveNumber(value);
            const resistor = positiveNumber(options.resistor);
            if (feedback === null || resistor === null) return error('Enter positive resistor values.');
            if (options.topology !== 'inverting' && options.topology !== 'noninverting') return error('Choose a valid circuit.');
            const ratio = feedback / resistor;
            const gain = options.topology === 'inverting' ? -ratio : 1 + ratio;
            const decibels = 20 * Math.log10(Math.abs(gain));
            if (!positiveFinite(ratio, Math.abs(gain)) || !Number.isFinite(decibels)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Voltage gain (V/V)', value: formatted(gain) }, { label: 'Gain magnitude (dB)', value: formatted(decibels) });
        }
        case 'adc-resolution': {
            const span = positiveNumber(value);
            const bits = resolution(options.bits);
            if (span === null) return error('Enter a positive reference span.');
            if (bits === null) return error('Choose a resolution from 1 to 32 bits.');
            const levels = 2 ** bits;
            const lsb = span / levels;
            const millivolts = lsb * 1000;
            const halfLsb = millivolts / 2;
            if (!positiveFinite(lsb, millivolts, halfLsb)) return error('Values are outside the supported numeric range.');
            return result(
                { label: 'Number of codes', value: String(levels) },
                { label: 'Maximum code', value: String(levels - 1) },
                { label: 'LSB size (mV)', value: formatted(millivolts) },
                { label: 'Ideal quantization error (±mV)', value: formatted(halfLsb) }
            );
        }
        case 'dac-output': {
            const bits = resolution(options.bits);
            const reference = positiveNumber(options.reference);
            if (bits === null) return error('Choose a resolution from 1 to 32 bits.');
            if (reference === null) return error('Enter a positive reference voltage.');
            const levels = 2 ** bits;
            if (!/^\d+$/.test(value)) return error('Enter an unsigned decimal integer code.');
            const code = BigInt(value);
            if (code >= BigInt(levels)) return error(`The code must be between 0 and ${levels - 1}.`);
            const voltage = reference * (Number(code) / levels);
            const lsb = reference / levels;
            if (!positiveFinite(lsb) || !Number.isFinite(voltage) || (code !== 0n && voltage === 0)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Ideal output (V)', value: formatted(voltage) }, { label: 'LSB size (V)', value: formatted(lsb) }, { label: 'Maximum code', value: String(levels - 1) });
        }
        case 'nyquist-aliasing': {
            const signal = finiteNumber(value);
            const sampleRate = positiveNumber(options.sampleRate);
            if (signal === null || signal < 0 || sampleRate === null) return error('Enter a non-negative signal frequency and positive sample rate.');
            const nyquist = sampleRate / 2;
            if (!positiveFinite(nyquist) || !Number.isFinite(signal / sampleRate) || signal / sampleRate > 2 ** 52) return error('Frequencies are outside the supported numeric range.');
            const remainder = signal % sampleRate;
            const alias = Math.min(remainder, sampleRate - remainder);
            return result(
                { label: 'Nyquist frequency (Hz)', value: formatted(nyquist) },
                { label: 'Folded alias (Hz)', value: formatted(alias) },
                { label: 'Signal above Nyquist', value: signal > nyquist ? 'Yes' : 'No' }
            );
        }
        case 'dbm-converter': {
            const dbm = finiteNumber(value);
            const resistance = positiveNumber(options.impedance);
            if (dbm === null || resistance === null) return error('Enter a finite dBm value and positive resistive load.');
            const power = 10 ** ((dbm - 30) / 10);
            const milliwatts = power * 1000;
            const volts = Math.sqrt(power) * Math.sqrt(resistance);
            if (!positiveFinite(power, milliwatts, volts)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Power (W)', value: formatted(power) }, { label: 'Power (mW)', value: formatted(milliwatts) }, { label: 'Voltage (Vrms)', value: formatted(volts) });
        }
        case 'battery-life': {
            const capacity = positiveNumber(value);
            const current = positiveNumber(options.current);
            const usable = positiveNumber(options.usable);
            if (capacity === null || current === null || usable === null || usable > 100) return error('Enter positive capacity and current, and a usable percentage greater than 0 and at most 100.');
            const hours = (capacity / current) * (usable / 100);
            const days = hours / 24;
            if (!positiveFinite(hours, days)) return error('Values are outside the supported numeric range.');
            return result({ label: 'Estimated runtime (hours)', value: formatted(hours) }, { label: 'Estimated runtime (days)', value: formatted(days) });
        }
        case 'seven-segment':
        case 'alphanumeric-display':
        case 'dot-matrix':
        case 'monochrome-bitmap':
        case 'base64':
        case 'md5-hash':
        case 'sha1-hash':
        case 'sha256-hash':
        case 'sha512-hash':
        case 'sha3-hash':
        case 'blake2-hash':
        case 'ripemd160-hash':
        case 'file-checksum':
        case 'crc8':
        case 'crc16-modbus':
        case 'crc16-ccitt':
        case 'crc32':
        case 'crc-custom':
        case 'luhn':
        case 'hmac-generator':
        case 'jwt-decoder':
        case 'uuid-generator':
        case 'password-hash':
        case 'classical-ciphers':
        case 'password-entropy':
            return error('This tool uses its interactive editor.');
    }
}
