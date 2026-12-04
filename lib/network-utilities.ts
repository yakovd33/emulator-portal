import ipaddr from 'ipaddr.js';

function ipv4(text: string) {
    if (!ipaddr.IPv4.isValidFourPartDecimal(text)) throw new Error('Enter four decimal octets from 0 to 255.');
    return ipaddr.IPv4.parse(text).octets.reduce((value, byte) => value * 256 + byte, 0);
}

function dotted(value: number) {
    return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.');
}

function subnet(text: string) {
    const [address, mask, extra] = text.trim().split('/');
    const value = ipv4(address);
    if (extra !== undefined || !mask) throw new Error('Include a subnet mask or CIDR prefix after a slash.');
    let prefix = Number(mask);
    if (!/^\d{1,2}$/.test(mask)) {
        ipv4(mask);
        prefix = ipaddr.IPv4.parse(mask).prefixLengthFromSubnetMask() ?? -1;
    }
    if (prefix < 0 || prefix > 32) throw new Error('Use a contiguous mask or prefix from 0 to 32.');
    const size = 2 ** (32 - prefix);
    const start = Math.floor(value / size) * size;
    return { start, size, prefix, end: start + size - 1 };
}

export function ipv4Subnet(text: string) {
    const { start, end, size, prefix } = subnet(text);
    const reserved = prefix < 31 ? 1 : 0;
    return {
        Network: dotted(start) + '/' + prefix, 'Subnet mask': dotted(2 ** 32 - size),
        'Last address': dotted(end), 'Broadcast address': reserved ? dotted(end) : 'None',
        'Usable range': dotted(start + reserved) + ' – ' + dotted(end - reserved), 'Usable hosts': String(size - 2 * reserved)
    };
}

export function planVlsm(text: string, requests: string) {
    const parent = subnet(text);
    const counts = requests.trim().split(/[\s,]+/).map((value, i) => {
        if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 2 ** 32 - 2) throw new Error('Enter positive IPv4 host counts.');
        return { hosts: Number(value), label: 'Subnet ' + (i + 1) };
    }).sort((a, b) => b.hosts - a.hosts);
    let cursor = parent.start;
    const plan = counts.map(({ hosts, label }) => {
        const bits = Math.ceil(Math.log2(hosts + 2));
        const size = 2 ** bits;
        if (cursor + size > parent.end + 1) throw new Error('The requested subnets exceed the parent block.');
        const start = cursor;
        cursor += size;
        return `${label} · ${hosts} hosts · ${dotted(start)}/${32 - bits}\n  ${dotted(start + 1)} – ${dotted(cursor - 2)}`;
    });
    return { Allocations: plan.join('\n\n'), 'Unallocated addresses': String(parent.end + 1 - cursor) };
}

export function ipv6Subnet(text: string) {
    const [address, prefix = '128', extra] = text.trim().split('/');
    if (extra !== undefined || !/^\d{1,3}$/.test(prefix) || Number(prefix) > 128 || !ipaddr.IPv6.isValid(address)) throw new Error('Enter an IPv6 address with an optional /0 to /128 prefix.');
    const ip = ipaddr.IPv6.parse(address);
    const cidr = address + '/' + Number(prefix);
    return {
        Compressed: ip.toRFC5952String(), Expanded: ip.parts.map(part => part.toString(16).padStart(4, '0')).join(':') + (ip.zoneId ? '%' + ip.zoneId : ''),
        Network: ipaddr.IPv6.networkAddressFromCIDR(cidr).toRFC5952String() + '/' + Number(prefix),
        'Last address': ipaddr.IPv6.broadcastAddressFromCIDR(cidr).toRFC5952String(),
        Addresses: String(1n << BigInt(128 - Number(prefix)))
    };
}

export function convertIpv4(raw: string) {
    const text = raw.trim();
    const value = text.includes('.') ? ipv4(text) : Number(text);
    if ((!text.includes('.') && !/^(?:\d+|0x[\da-f]+|0b[01]+)$/i.test(text)) || value > 0xffffffff) throw new Error('Enter an IPv4 address or an unsigned 32-bit value.');
    return { 'Dotted decimal': dotted(value), Binary: '0b' + value.toString(2).padStart(32, '0'), Hexadecimal: '0x' + value.toString(16).toUpperCase().padStart(8, '0'), Integer: String(value) };
}

export async function inspectMac(raw: string) {
    const value = raw.trim().toUpperCase();
    if (!/^(?:[A-F\d]{12}|[A-F\d]{2}([:-])(?:[A-F\d]{2}\1){4}[A-F\d]{2}|[A-F\d]{4}(?:\.[A-F\d]{4}){2})$/.test(value)) throw new Error('Enter six hexadecimal octets using consistent separators.');
    const digits = value.replace(/[:.\-]/g, '');
    const bytes = digits.match(/../g)!;
    const first = parseInt(bytes[0], 16);
    let vendor = 'Locally administered address';
    if (!(first & 2)) {
        const response = await fetch('/data/ieee-ma-l.json', { cache: 'force-cache' });
        if (!response.ok) throw new Error('Could not load the IEEE MA-L registry.');
        const registry = await response.json();
        vendor = registry[digits.slice(0, 6)] ?? 'No matching MA-L assignment';
    }
    return {
        MAC: bytes.join(':'), '24-bit prefix': bytes.slice(0, 3).join(':'), Organization: vendor,
        Binary: bytes.map(byte => parseInt(byte, 16).toString(2).padStart(8, '0')).join(' '),
        'Address type': [first & 1 ? 'Group' : 'Individual', first & 2 ? 'locally administered' : 'universally administered'].join(', ')
    };
}
