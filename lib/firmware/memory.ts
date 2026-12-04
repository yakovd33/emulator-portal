import { calculator, field, signed, unit } from '../calculator';
import { integer, hex } from './numbers';

const u32 = 0xffffffff;
const byteCount = (n: number) => n + ' bytes';
const types: Record<string, number> = {
    char: 1, int8_t: 1, uint8_t: 1, int16_t: 2, uint16_t: 2,
    int32_t: 4, uint32_t: 4, float: 4, int64_t: 8, uint64_t: 8, double: 8
};

function maskValue(text: string) {
    return text.split('|').reduce((value, part) => {
        const term = part.trim().replace(/^\(([^()]*)\)$/, '$1').trim();
        const match = /^1u?\s*<<\s*(\d+)$/i.exec(term);
        const mask = match ? 2 ** integer(match[1], 'bit index', 0, 31) : integer(term,'mask',0,u32);
        return (value | mask) >>> 0;
    }, 0);
}

function structLayout(text: string, alignment: string) {
    const cap = Number(alignment), alignUp = (n: number, multiple: number) => Math.ceil(n / multiple) * multiple;
    const declarations = text.split(';').map(s => s.trim()).filter(Boolean);
    if (!declarations.length) throw new Error('Enter at least one member declaration.');
    const lines: string[] = [], names = new Set<string>();
    let offset = 0, maxAlign = 1, payload = 0;
    for (const declaration of declarations) {
        const parts = /^(\w+)\s+([A-Za-z_]\w*)\s*(?:\[\s*(\d+)\s*\])?$/.exec(declaration);
        if (!parts || !Object.hasOwn(types,parts[1])) throw new Error('Use a supported scalar type and one named member per declaration, separated by semicolons.');
        const [,type,name,length] = parts;
        if (names.has(name)) throw new Error('Duplicate field name: ' + name);
        names.add(name);
        const size = types[type], natural = Math.min(size,cap);
        const start = alignUp(offset,natural), bytes = size * (length ? integer(length,'array length',1,u32) : 1);
        if (!Number.isSafeInteger(start + bytes)) throw new Error('Layout exceeds the supported address range.');
        if (start !== offset) lines.push(`+${offset}  padding (${start - offset} B)`);
        lines.push(`+${start}  ${declaration}  (${bytes} B)`);
        offset = start + bytes;
        payload += bytes;
        maxAlign = Math.max(maxAlign,natural);
    }
    const total = alignUp(offset,maxAlign);
    if (total !== offset) lines.push(`+${offset}  tail padding (${total - offset} B)`);
    return { 'Member layout': lines.join('\n'), 'Struct size': byteCount(total), 'Struct alignment': byteCount(maxAlign), 'Total padding': byteCount(total - payload) };
}

export const memoryPages = {
    'register-bitmask': calculator('32-Bit Hardware Register & Bitmask (1 << n) Decoder', 'Inspect set bits and preview a masked register read or update.',
        'Use decimal, 0x hexadecimal or 0b binary for the register. A mask can combine literals and single-bit shifts with |. Results use unsigned 32-bit arithmetic and number the least significant bit as zero.',
        'For register 0xA5, the mask (1u << 7) | (1u << 2) extracts 0x84.', [
            field('Register value', '0x000000A5'), field('Mask or bit expression', '(1u << 7) | (1u << 2)')
        ], ([raw, expression]) => {
            const value = integer(raw,'register value',0,u32), mask = maskValue(expression);
            const bits = Array.from({length:32}, (_,i) => i).filter(i => (value >>> i) & 1);
            return { 'Register binary (31 → 0)': value.toString(2).padStart(32,'0').match(/.{4}/g)!.join(' '), 'Set bit indices': bits.join(', ') || 'None', Mask: hex(mask,8), 'Masked read (AND)': hex((value & mask) >>> 0,8), 'Set bits (OR)': hex((value | mask) >>> 0,8), 'Clear bits (AND complement)': hex((value & ~mask) >>> 0,8), 'Toggle bits (XOR)': hex((value ^ mask) >>> 0,8) };
        }),
    'struct-layout': calculator('C Struct Padding & Memory Alignment Calculator', 'Inspect member offsets, internal padding and tail padding for a selected alignment model.',
        'Enter fixed-width integer members, char, float or double, optionally with fixed-size one-dimensional arrays. Natural alignment equals scalar size up to the chosen cap. Use 1 for packed data. Compiler ABI, attributes and bitfields can change a real layout.',
        'With a four-byte cap, uint8_t tag; uint32_t count; uint16_t flags; occupies 12 bytes, including five bytes of padding.', [
            { label: 'Members in declaration order', initial: 'uint8_t tag;\nuint32_t count;\nuint16_t flags;', rows: 5 }, field('Maximum alignment (bytes)', '4', ['1','2','4','8'])
        ], ([members, cap]) => structLayout(members,cap)),
    'endian-byte-swap': calculator('Endianness (Big vs. Little Endian) Byte-Swap Visualizer', 'See the same word in both address orders and reverse its bytes.',
        'Enter an unsigned decimal, hexadecimal or binary word. Bytes are listed from lowest to highest address, keeping leading zeros up to the selected width.',
        'For 0x12345678, little-endian memory holds 78 56 34 12 in ascending addresses.', [
            field('Unsigned word', '0x12345678'), field('Width (bits)', '32', ['16','32','64'])
        ], ([raw, width]) => {
            const text = raw.trim(), bits = Number(width);
            if (!/^(?:\d+|0x[\da-f]+|0b[01]+)$/i.test(text) || text.length > 130) throw new Error('Enter an unsigned decimal, hex or binary word.');
            const n = BigInt(text);
            if (n >= 1n << BigInt(bits)) throw new Error('The word exceeds the selected width.');
            const bytes = n.toString(16).toUpperCase().padStart(bits / 4,'0').match(/../g)!;
            const reversed = [...bytes].reverse();
            return { 'Big-endian bytes': bytes.join(' '), 'Little-endian bytes': reversed.join(' '), 'Byte-swapped word': '0x' + reversed.join('') };
        }),
    'ram-budget': calculator('Stack & Heap RAM Usage Estimator', 'Budget static data, simultaneous stacks and peak heap use against physical RAM.',
        'Enter each concurrently allocated stack in bytes, including interrupt and task stacks as appropriate. Reserve space for allocator overhead, buffers or guards separately. Estimates depend on the peak usage entered.',
        'With 32 KiB of RAM, 8192 static bytes, stacks of 2048 and 1024 bytes, a 4096-byte heap and 1024 reserved bytes, 16384 bytes remain.', [
            field('Total RAM (bytes)', '32768'), field('Static data and BSS (bytes)', '8192'), field('Stack budgets (bytes, comma-separated)', '2048, 1024'), field('Peak heap (bytes)', '4096'), field('Other reserved RAM (bytes)', '1024')
        ], ([total, data, list, heap, reserved]) => {
            const capacity = integer(total,'RAM size',1,u32 + 1);
            const stack = list.trim().split(/[\s,]+/).reduce((sum,s) => sum + integer(s,'stack size',0,u32 + 1),0);
            const used = stack + [data,heap,reserved].reduce((sum,s) => sum + integer(s,'byte count',0,u32 + 1),0);
            return { 'Combined stacks': byteCount(stack), 'Peak allocation': byteCount(used), Utilization: unit(100 * used / capacity,'%'), [used > capacity ? 'Over budget by' : 'Remaining RAM']: byteCount(Math.abs(capacity - used)) };
        }),
    'flash-address-map': calculator('Flash Memory Page/Sector Address Mapper', 'Map a byte address to its page, erase sector and offset.',
        'Enter a 32-bit base address and uniform geometry. Page and sector numbers start at zero relative to the flash base. Sizes are in bytes and range ends are inclusive.',
        'With base 0x08000000, 256-byte pages and 4096-byte sectors, 0x08001234 is page 18, sector 1, offset 0x34 in the page.', [
            field('Flash base address', '0x08000000'), field('Flash size (bytes)', '262144'), field('Page size (bytes)', '256'), field('Sector size (bytes)', '4096'), field('Address to map', '0x08001234')
        ], ([baseText, sizeText, pageText, sectorText, addrText]) => {
            const base = integer(baseText,'base address',0,u32), size = integer(sizeText,'flash size',1,u32 + 1);
            const page = integer(pageText,'page size',1,size), sector = integer(sectorText,'sector size',page,size);
            if (base + size > u32 + 1 || size % sector || sector % page) throw new Error('Use whole pages per sector and whole sectors within the 32-bit address space.');
            const address = integer(addrText,'address',base,base + size - 1), offset = address - base;
            const range = (stride: number) => {
                const start = address - offset % stride;
                return hex(start,8) + ' – ' + hex(start + stride - 1,8);
            };
            return { 'Flash offset': hex(offset), 'Page index': String(Math.floor(offset / page)), 'Page range': range(page), 'Offset in page': hex(offset % page), 'Sector index': String(Math.floor(offset / sector)), 'Sector range': range(sector), 'Offset in sector': hex(offset % sector) };
        }),
    'fixed-point': calculator('Fixed-Point (Q15 / Q31) to Float Converter', 'Convert signed fractional words to decimal or quantize a decimal value to fixed point.',
        'Q15 and Q31 use one sign bit with 15 or 31 fractional bits. Decode signed decimal integers or unsigned hex/binary bit patterns. Encoding rounds to nearest with ties toward positive infinity and clamps to the signed range.',
        'Q15 word 0xC000 represents −0.5. Positive 1.0 saturates to 0x7FFF.', [
            field('Format', 'Q15', ['Q15','Q31']), field('Direction', 'Decode word', ['Decode word','Encode decimal']), field('Value', '0xC000')
        ], ([format, direction, raw]) => {
            const bits = format === 'Q15' ? 16 : 32, scale = 2 ** (bits - 1);
            let word: number, status = '';
            if (direction === 'Encode decimal') {
                const x = signed(raw,'Decimal input');
                word = Math.max(-scale, Math.min(scale - 1, Math.round(x * scale)));
                status = x < -1 || x > (scale - 1) / scale ? 'Clamped to representable range' : 'Rounded to nearest';
            } else {
                const text = raw.trim();
                if (/^[-+]?\d+$/.test(text)) {
                    word = Number(text);
                    if (!Number.isInteger(word) || word < -scale || word >= scale) throw new Error('Decimal input must fit the signed word width. Enter an unsigned pattern in hex or binary.');
                } else {
                    const unsigned = integer(text,'raw bit pattern',0,2 * scale - 1);
                    word = unsigned >= scale ? unsigned - 2 * scale : unsigned;
                }
            }
            const unsigned = word < 0 ? word + 2 * scale : word;
            return { 'Raw word': hex(unsigned,bits / 4), 'Signed integer': String(word), 'Decimal value': String(word / scale), 'LSB step': String(1 / scale), ...(status ? { Quantization: status } : {}) } as Record<string,string>;
        })
};
