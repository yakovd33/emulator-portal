export type WebField = {
    label: string;
    initial: string;
    choices?: string[];
    rows?: number;
};

function page(title: string, description: string, guide: string, example: string, fields: WebField[]) {
    return { title, description, guide, example, fields };
}

export const networkingPages = {
    'ipv4-subnet': page('IPv4 Subnet & CIDR Mask Calculator', 'Find the network, subnet mask and usable address range.', 'Enter a dotted IPv4 address followed by a prefix length or a contiguous dotted mask. A /31 is treated as a point-to-point link.', '192.0.2.140/26 belongs to 192.0.2.128/26 and has 62 usable hosts.', [
        { label: 'IPv4 address and mask', initial: '192.0.2.140/26' }
    ]),
    'vlsm-planner': page('VLSM (Variable Length Subnet Mask) Planner', 'Allocate subnets within a parent IPv4 block by host count.', 'Enter positive host counts separated by spaces or commas. The planner allocates the largest networks first and reserves a network and broadcast address in every allocation.', 'A 60-host LAN needs a /26, and a 30-host LAN needs a /27.', [
        { label: 'Parent IPv4 block', initial: '192.0.2.0/24' },
        { label: 'Hosts per subnet', initial: '60, 30, 12' }
    ]),
    'ipv6-subnet': page('IPv6 Address Compressor/Expander & Subnet Calculator', 'Inspect both IPv6 notations and the bounds of a subnet.', 'Add a prefix length from 0 to 128 to inspect the subnet. A bare address uses /128.', '2001:db8::42/64 starts at 2001:db8:: and contains 2⁶⁴ addresses.', [
        { label: 'IPv6 address with optional prefix', initial: '2001:db8::42/64' }
    ]),
    'ipv4-converter': page('IPv4 to Binary / Hex / Integer Converter', 'Convert between dotted decimal and unsigned 32-bit representations.', 'Use dotted decimal, an unsigned decimal integer, 0x-prefixed hexadecimal or 0b-prefixed binary.', '192.0.2.1 is 0xC0000201 in network byte order.', [
        { label: 'IPv4 address or number', initial: '192.0.2.1' }
    ]),
    'mac-address': page('MAC Address Vendor (OUI) & Bit-Format Converter', 'Look up an IEEE MA-L prefix and inspect address bits.', 'Enter six hexadecimal octets in colon, hyphen, dotted or compact notation. The local lookup uses a snapshot of the IEEE MA-L registry. Private and randomized addresses may have no vendor attribution.', '00:00:0C identifies a prefix assigned to Cisco Systems.', [
        { label: 'MAC address', initial: '00:00:0C:12:34:56' }
    ])
};

export const developerPages = {
    'json-formatter': page('JSON Formatter, Validator & Minifier', 'Validate JSON syntax and adjust whitespace.', 'Choose an output style and paste a JSON value. The formatter preserves numeric literals, key order and string escapes.', 'The object {"ok": true} minifies to {"ok":true}.', [
        { label: 'Output style', initial: 'Formatted', choices: ['Formatted', 'Minified'] },
        { label: 'JSON', initial: '{"ok":true,"ports":[80,443]}', rows: 6 }
    ]),
    'json-converter': page('JSON to CSV / YAML / TypeScript Interface Converter', 'Convert a JSON sample into a table, YAML document or TypeScript declaration.', 'CSV accepts objects or arrays of objects and includes all observed columns. TypeScript infers types from the sample. Numeric conversions use JavaScript number precision.', 'An object with a numeric port produces a TypeScript property of type number.', [
        { label: 'Output format', initial: 'CSV', choices: ['CSV', 'YAML', 'TypeScript'] },
        { label: 'JSON', initial: '[{"service":"http","port":80},{"service":"https","port":443}]', rows: 6 }
    ]),
    'regex-tester': page('Regular Expression (Regex) Live Tester & Explainer', 'Inspect JavaScript pattern matches, offsets and capture groups.', 'Enter the pattern without enclosing slashes. Use g for all matches and i to ignore case. Offsets count UTF-16 code units.', 'The pattern port=(\\d+) captures 443 in port=443.', [
        { label: 'Pattern', initial: 'port=(\\d+)' }, { label: 'Flags', initial: 'g' },
        { label: 'Test text', initial: 'port=80 port=443', rows: 5 }
    ]),
    'cron-parser': page('Cron Expression Parser & Next-Run Predictor', 'Preview the next five runs of a five-field UTC schedule.', 'The fields are minute, hour, day of month, month and day of week. Leave the starting instant blank to calculate from the current time.', '0 9 * * 1-5 runs at 09:00 UTC on weekdays.', [
        { label: 'Cron expression', initial: '0 9 * * 1-5' }, { label: 'Start time (ISO 8601 with time zone, optional)', initial: '' }
    ]),
    'epoch-converter': page('Unix Epoch Timestamp & ISO-8601 Converter', 'Convert seconds, milliseconds or an ISO timestamp to UTC.', 'Select the unit explicitly. For ISO input, include Z or a numeric UTC offset.', 'Unix time 0 is midnight UTC on January 1, 1970.', [
        { label: 'Input format', initial: 'Seconds', choices: ['Seconds', 'Milliseconds', 'ISO 8601'] },
        { label: 'Timestamp', initial: '1704067200' }
    ]),
    'text-diff': page('Diff / Text Comparison Checker', 'Compare two texts line by line.', 'Paste the original and revised text. The unified diff marks removals with a minus and additions with a plus.', 'Changing one line displays the original line followed by its replacement.', [
        { label: 'Original text', initial: 'host=localhost\nport=80\n', rows: 5 },
        { label: 'Revised text', initial: 'host=localhost\nport=443\n', rows: 5 }
    ])
};

export const webPages = { ...networkingPages, ...developerPages };
export type WebToolId = keyof typeof webPages;
export function isWebTool(id: string): id is WebToolId {
    return Object.hasOwn(webPages, id);
}
