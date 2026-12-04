type Option = { value: string; label: string };
type Field = { name: string; label: string; initial: string; options: Option[] };
type InputField = { name: string; label: string; initial: string; help?: string };
export type ToolPage = {
    title: string;
    description: string;
    inputLabel: string;
    initial: string;
    inputHelp: string;
    fields?: Field[];
    inputs?: InputField[];
    rounded?: boolean;
    guide: string;
    example: string;
};

const direction = (encode: string, decode: string): Field => ({
    name: 'mode', label: 'Direction', initial: 'encode',
    options: [{ value: 'encode', label: encode }, { value: 'decode', label: decode }]
});
const choices = (values: string[]) => values.map(value => ({ value, label: value }));

export const toolPages = {
    'hmac-generator': {
        title: 'HMAC SHA-256 and SHA-512 Generator',
        description: 'Calculate an HMAC for a message and secret key using SHA-256 or SHA-512.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'HMAC combines a secret key with a cryptographic hash to authenticate a message. The receiver must independently verify the tag with the same key and exact message bytes.',
        example: 'HMAC-SHA-256 of “The quick brown fox jumps over the lazy dog” with key “key” is f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8.'
    },
    'jwt-decoder': {
        title: 'JWT Header and Payload Decoder',
        description: 'Inspect the decoded header and payload of a three-part JSON Web Token.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'A signed JWT contains Base64URL-encoded header and payload segments followed by a signature. Decoding reveals their contents but does not check the signature or validate claims.',
        example: 'The header segment eyJhbGciOiJub25lIn0 decodes to {"alg":"none"}.'
    },
    'uuid-generator': {
        title: 'UUID v1, v4, v7 and ULID Generator and Inspector',
        description: 'Generate or inspect UUID v1, v4, v7 and ULID identifiers locally.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'UUID v4 is random; v1 and v7 include timestamps. ULID combines a 48-bit millisecond timestamp with 80 random bits in Crockford Base32.',
        example: 'In a UUID, the version appears in the first hexadecimal digit of the third group; a v4 UUID has a 4 there.'
    },
    'password-hash': {
        title: 'Bcrypt and PBKDF2 Hash Tester',
        description: 'Generate and verify bcrypt hashes or derive and compare PBKDF2 keys in your browser.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Bcrypt and PBKDF2 make password guessing more expensive through a configurable work factor. A unique random salt and appropriate cost are essential.',
        example: 'PBKDF2-HMAC-SHA-256 with password “password”, salt “salt” and one iteration produces a 32-byte key beginning 120fb6cf.'
    },
    'classical-ciphers': {
        title: 'Caesar, ROT13, Vigenère and XOR Cipher Visualizer',
        description: 'Explore classical letter shifts and repeating-key XOR with reversible local conversions.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Caesar shifts letters by a fixed amount; ROT13 uses a shift of 13. Vigenère changes the shift according to a repeating alphabetic key. Repeating-key XOR operates on bytes.',
        example: 'Caesar shift 3 changes HELLO to KHOOR; applying ROT13 twice restores the original letters.'
    },
    'password-entropy': {
        title: 'Password Entropy and Crack-Time Estimator',
        description: 'Estimate the search space for a uniformly random password and an assumed guessing rate.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'For independently and uniformly chosen characters, the search space is pool size raised to password length. Estimated entropy is length × log₂(pool size).',
        example: 'Eight independent characters chosen uniformly from 26 lowercase letters have about 37.6 bits of modeled entropy.'
    },
    'crc8': {
        title: 'CRC-8 Maxim and AUTOSAR Calculator',
        description: 'Calculate CRC-8/MAXIM-DOW or CRC-8/AUTOSAR for text and hexadecimal bytes.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'CRC-8 variants use an 8-bit register but differ in their polynomial, initialization, reflection and final XOR. Selecting the correct variant is essential for matching a device or protocol.',
        example: 'For ASCII 123456789, CRC-8/MAXIM-DOW is A1 and CRC-8/AUTOSAR is DF.'
    },
    'crc16-modbus': {
        title: 'CRC-16 Modbus RTU Calculator',
        description: 'Calculate the Modbus RTU CRC-16 and view its low-byte-first wire order.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Modbus RTU uses CRC-16/MODBUS with polynomial 8005, initial value FFFF, reflected input and output, and no final XOR. The checksum is transmitted low byte first.',
        example: 'For ASCII 123456789 the CRC is 4B37; Modbus transmits the bytes 37 4B.'
    },
    'crc16-ccitt': {
        title: 'CRC-16 CCITT and XMODEM Calculator',
        description: 'Calculate CRC-16/XMODEM or CRC-16/CCITT-FALSE for text and hexadecimal bytes.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'These variants share polynomial 1021 and use no bit reflection, but XMODEM starts at 0000 while CCITT-FALSE starts at FFFF.',
        example: 'For ASCII 123456789, XMODEM yields 31C3 and CCITT-FALSE yields 29B1.'
    },
    'crc32': {
        title: 'CRC-32 IEEE and ZIP Calculator',
        description: 'Calculate CRC-32/ISO-HDLC, the IEEE CRC-32 variant commonly used by ZIP.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'CRC-32/ISO-HDLC uses polynomial 04C11DB7, initial value FFFFFFFF, reflected input and output, and final XOR FFFFFFFF.',
        example: 'The CRC-32 of ASCII 123456789 is CBF43926.'
    },
    'crc-custom': {
        title: 'Custom Polynomial CRC Calculator',
        description: 'Calculate a parameterized CRC from 1 to 64 bits with adjustable polynomial, initial value, reflection and final XOR.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'A CRC is defined by its width, polynomial, initial register, input and output reflection, and final XOR. This calculator uses the direct, non-augmented model.',
        example: 'Set width 16, polynomial 1021, initial FFFF, reflection off and final XOR 0000 to obtain CRC-16/CCITT-FALSE: 29B1 for 123456789.'
    },
    'luhn': {
        title: 'Luhn Check Digit Calculator and Validator',
        description: 'Generate or check a Luhn check digit for a number such as a test account or IMEI.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'The Luhn algorithm doubles alternating digits from the right, subtracts nine from doubled values above nine, and checks whether the sum is divisible by ten.',
        example: 'For body 7992739871, the check digit is 3; 79927398713 has a valid Luhn checksum.'
    },
    'md5-hash': {
        title: 'MD5 Hash Generator',
        description: 'Calculate the MD5 digest of UTF-8 text or a local file and compare it with a known value.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'MD5 produces a 128-bit digest, commonly written as 32 hexadecimal characters. It remains useful for compatibility with older checksum lists.',
        example: 'The UTF-8 text abc has MD5 digest 900150983cd24fb0d6963f7d28e17f72.'
    },
    'sha1-hash': {
        title: 'SHA-1 Hash Generator',
        description: 'Calculate the SHA-1 digest of UTF-8 text or a local file and compare it with a known value.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'SHA-1 produces a 160-bit digest displayed as 40 hexadecimal characters. The same bytes always produce the same digest.',
        example: 'The UTF-8 text abc has SHA-1 digest a9993e364706816aba3e25717850c26c9cd0d89d.'
    },
    'sha256-hash': {
        title: 'SHA-256 Hash Generator',
        description: 'Calculate and compare SHA-256 digests for UTF-8 text or a local file.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'SHA-256 is a member of the SHA-2 family and produces a 256-bit digest, conventionally represented by 64 hexadecimal characters.',
        example: 'The UTF-8 text abc hashes to ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad.'
    },
    'sha512-hash': {
        title: 'SHA-384 and SHA-512 Hash Generator',
        description: 'Generate SHA-384 or SHA-512 digests for UTF-8 text and local files.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'SHA-384 and SHA-512 are SHA-2 algorithms with 384-bit and 512-bit digests. SHA-384 is not simply the first 384 bits of a SHA-512 digest.',
        example: 'SHA-512 of abc starts with ddaf35a193617aba; the full digest is 128 hexadecimal characters.'
    },
    'sha3-hash': {
        title: 'SHA-3 and Keccak Hash Generator',
        description: 'Calculate SHA-3 or Keccak digests in 224, 256, 384 or 512 bits.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'SHA-3 and Keccak use the same underlying permutation but different padding. Consequently SHA3-256 and Keccak-256 produce different digests for the same input.',
        example: 'For abc, SHA3-256 starts 3a985da74fe225b2; Keccak-256 starts 4e03657aea45a94f.'
    },
    'blake2-hash': {
        title: 'BLAKE2b and BLAKE2s Hash Generator',
        description: 'Calculate standard unkeyed BLAKE2b-512 or BLAKE2s-256 digests for text and local files.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'BLAKE2b and BLAKE2s are distinct algorithms optimized for different word sizes. This tool uses their standard full-length, unkeyed digest settings.',
        example: 'BLAKE2s-256 of abc starts 508c5e8c327c14e2; its complete digest contains 64 hexadecimal characters.'
    },
    'ripemd160-hash': {
        title: 'RIPEMD-160 Hash Generator',
        description: 'Calculate a RIPEMD-160 digest for UTF-8 text or a local file.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'RIPEMD-160 produces a 160-bit digest represented by 40 hexadecimal characters. Some established cryptocurrency constructions combine it with other operations.',
        example: 'RIPEMD-160 of abc is 8eb208f7e05d987a9b044a8e98c6b087f15a0bfc.'
    },
    'file-checksum': {
        title: 'File Checksum Verifier',
        description: 'Hash a local file with SHA-256 or MD5 and compare it with a trusted published checksum.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'A checksum lets you compare the bytes you received with a published digest. Select the same algorithm as the publisher and enter the full expected hexadecimal digest.',
        example: 'A file containing the three bytes abc has SHA-256 digest ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad.'
    },
    'octal-converter': {
        title: 'Octal to Binary and Hexadecimal Converter',
        description: 'Convert octal integers to binary, hexadecimal and decimal with exact integer arithmetic.',
        inputLabel: 'Octal integer', initial: '755',
        inputHelp: 'Use digits 0–7, with an optional leading minus sign.',
        guide: 'Octal is base 8. Each octal digit corresponds to three binary bits. Hexadecimal is base 16 and uses four bits per digit. Leading zeros are omitted from the numeric results.',
        example: '755₈ = 111101101₂ = 1ED₁₆ = 493₁₀.'
    },
    'bcd-converter': {
        title: 'BCD (Binary-Coded Decimal) Converter',
        description: 'Encode decimal digits as 8421 BCD or decode BCD groups back to decimal digits.',
        inputLabel: 'Input', initial: '1959',
        inputHelp: 'Enter decimal digits to encode, or 4-bit groups to decode. Leading decimal zeros are preserved.',
        fields: [direction('Decimal to BCD', 'BCD to decimal')],
        guide: 'In 8421 BCD, each decimal digit is encoded independently using four bits. The six remaining bit patterns, 1010 through 1111, are not valid BCD digits.',
        example: '1959 → 0001 1001 0101 1001.'
    },
    'excess-3-aiken': {
        title: 'Excess-3 and Aiken Code Converter',
        description: 'Encode and decode decimal digits using Excess-3 or 2421 Aiken code.',
        inputLabel: 'Input', initial: '1959',
        inputHelp: 'Enter decimal digits to encode, or 4-bit groups to decode. Leading decimal zeros are preserved.',
        fields: [direction('Decimal to code', 'Code to decimal'), { name: 'code', label: 'Code', initial: 'excess3', options: [{ value: 'excess3', label: 'Excess-3' }, { value: 'aiken', label: 'Aiken (2421)' }] }],
        guide: 'Excess-3 represents each decimal digit by adding three and encoding the result in four bits. Aiken is a self-complementing 2421 code with a defined four-bit pattern for each decimal digit.',
        example: 'Decimal 9 is 1100 in Excess-3 and 1111 in Aiken code.'
    },
    'gray-code': {
        title: 'Gray Code to Binary Visualizer',
        description: 'Convert binary and reflected Gray code while preserving leading bits.',
        inputLabel: 'Bits', initial: '1101',
        inputHelp: 'Enter bits using 0 and 1. Leading zeros are preserved.',
        fields: [direction('Binary to Gray', 'Gray to binary')],
        guide: 'Adjacent values in binary-reflected Gray code differ by one bit. To encode, keep the first binary bit and XOR each following bit with the preceding binary bit. Decode by XORing each Gray bit with the previous decoded binary bit.',
        example: 'Binary 1101 becomes Gray code 1011.'
    },
    'ascii-converter': {
        title: 'ASCII Table and Text to Hex/Binary Converter',
        description: 'Convert ASCII text to hexadecimal and binary bytes and browse the complete ASCII table.',
        inputLabel: 'ASCII text', initial: 'Hello!',
        inputHelp: 'Only ASCII characters U+0000–U+007F are supported; non-ASCII text is reported.',
        guide: 'ASCII assigns numeric codes from 0 to 127 to control characters, letters, digits and punctuation. Each code can be represented as a two-digit hexadecimal byte or an eight-bit binary byte.',
        example: 'A is decimal 65, hexadecimal 41 and binary 01000001.'
    },
    'url-encoder': {
        title: 'URL Percent Encoder and Decoder',
        description: 'Encode or decode a URL component using UTF-8 percent encoding.',
        inputLabel: 'Text or encoded component', initial: 'hello world & more',
        inputHelp: 'For individual URL components, not complete URLs. A plus sign is treated as a literal plus, not a space.',
        fields: [direction('Encode component', 'Decode component')],
        guide: 'Percent encoding represents a UTF-8 byte as a percent sign followed by two hexadecimal digits. Encode each path segment or query value separately so separators such as &, = and / retain their intended meaning.',
        example: 'The component “hello world” becomes hello%20world.'
    },
    'rgb565-converter': {
        title: 'RGB565 Color Picker and Hex Converter',
        description: 'Convert RGB888 colors to 16-bit RGB565 and expand RGB565 back to RGB888.',
        inputLabel: 'Color hexadecimal value', initial: '#FF8040',
        inputHelp: 'Enter six RGB888 hex digits or four RGB565 hex digits, depending on direction. A leading # is optional.',
        fields: [direction('RGB888 to RGB565', 'RGB565 to RGB888')],
        guide: 'RGB565 packs red into five bits, green into six bits and blue into five bits. Encoding discards low bits; expanding back to 8-bit channels cannot restore the lost precision.',
        example: '#FF0000 becomes RGB565 F800; F800 expands back to #FF0000.'
    },
    'hex-dump': {
        title: 'Hex Dump and C Array Formatter',
        description: 'Format hexadecimal bytes as an offset hex dump and a C uint8_t array.',
        inputLabel: 'Hexadecimal bytes', initial: '48 65 6C 6C 6F 21',
        inputHelp: 'Enter pairs of hex digits, separated by spaces or commas, or as a continuous string. Optional 0x prefixes are accepted.',
        guide: 'A hex dump shows byte offsets, hexadecimal byte values and a printable ASCII column. The C array uses the same byte order, suitable for embedding data in firmware. Include <stdint.h> to define uint8_t.',
        example: '48 69 represents the ASCII text Hi and becomes { 0x48, 0x69 }.'
    },
    'data-size': {
        title: 'Bits and Bytes Unit Converter',
        description: 'Convert bits, bytes and decimal or binary storage units including KB, KiB, MB and MiB.',
        inputLabel: 'Amount', initial: '1',
        inputHelp: 'Enter a non-negative decimal amount. Results are truncated if more than 40 fractional digits are needed.',
        fields: [
            { name: 'from', label: 'From', initial: 'MiB', options: choices(['bit', 'byte', 'KB', 'KiB', 'MB', 'MiB', 'GB', 'GiB', 'TB', 'TiB']) },
            { name: 'to', label: 'To', initial: 'MB', options: choices(['bit', 'byte', 'KB', 'KiB', 'MB', 'MiB', 'GB', 'GiB', 'TB', 'TiB']) }
        ],
        guide: 'A byte contains 8 bits. Decimal prefixes use powers of 1,000, while binary prefixes use powers of 1,024. For example, 1 MB is 1,000,000 bytes and 1 MiB is 1,048,576 bytes.',
        example: '1 MiB = 1.048576 MB.'
    },
    'data-rate': {
        title: 'Data Transfer Rate Converter',
        description: 'Convert data transfer rates between bits and bytes per second, including Mbps and MB/s.',
        inputLabel: 'Rate', initial: '100',
        inputHelp: 'Enter a non-negative decimal rate. Protocol overhead is not included. Long results are truncated after 40 fractional digits.',
        fields: [
            { name: 'from', label: 'From', initial: 'Mbps', options: choices(['bps', 'Kbps', 'Mbps', 'Gbps', 'B/s', 'KB/s', 'MB/s', 'GB/s', 'KiB/s', 'MiB/s']) },
            { name: 'to', label: 'To', initial: 'MB/s', options: choices(['bps', 'Kbps', 'Mbps', 'Gbps', 'B/s', 'KB/s', 'MB/s', 'GB/s', 'KiB/s', 'MiB/s']) }
        ],
        guide: 'Transfer rates in bits per second and bytes per second differ by a factor of eight. Network Mbps uses decimal millions of bits per second; MiB/s uses binary mebibytes per second.',
        example: '100 Mbps = 12.5 MB/s before protocol overhead.'
    },
    'arbitrary-base': {
        title: 'Arbitrary Base 2 to 62 Converter',
        description: 'Convert signed integers between any two bases from 2 to 62 without losing precision.',
        inputLabel: 'Integer', initial: '255',
        inputHelp: 'Digits are 0–9, A–Z, then a–z. Bases up to 36 accept lowercase as uppercase; above 36, case matters.',
        fields: [
            { name: 'from', label: 'From base', initial: '10', options: choices(Array.from({ length: 61 }, (_, i) => String(i + 2))) },
            { name: 'to', label: 'To base', initial: '16', options: choices(Array.from({ length: 61 }, (_, i) => String(i + 2))) }
        ],
        guide: 'A positional base determines how much each digit contributes. This converter reads the input as an integer using the selected source base, then repeatedly divides by the target base.',
        example: '255₁₀ = FF₁₆ = 11111111₂.'
    },
    'twos-complement': {
        title: 'Two’s Complement Calculator and Overflow Detector',
        description: 'Add or subtract signed integers at a fixed width and inspect the wrapped result and signed overflow.',
        inputLabel: 'First signed integer', initial: '120',
        inputHelp: 'Enter signed decimal operands that fit the selected width.',
        fields: [
            { name: 'width', label: 'Bit width', initial: '8', options: choices(['8', '16', '32', '64']) },
            { name: 'operation', label: 'Operation', initial: 'add', options: [{ value: 'add', label: 'Add' }, { value: 'subtract', label: 'Subtract' }] }
        ],
        inputs: [{ name: 'operand', label: 'Second signed integer', initial: '20' }],
        guide: 'Two’s complement represents signed integers using a fixed number of bits. Arithmetic wraps modulo 2ⁿ; signed overflow occurs when the mathematical result is outside the signed range.',
        example: 'In 8 bits, 120 + 20 = 140 exceeds 127, so the bit pattern 10001100 represents −116 and signed overflow occurs.'
    },
    'ones-complement': {
        title: 'One’s Complement and Sign-Magnitude Calculator',
        description: 'Compare fixed-width one’s complement and sign-magnitude representations of a signed integer.',
        inputLabel: 'Signed integer', initial: '-5',
        inputHelp: 'Enter a signed decimal integer. Enter -0 to inspect negative zero.',
        fields: [{ name: 'width', label: 'Bit width', initial: '8', options: choices(['8', '16', '32', '64']) }],
        guide: 'In one’s complement, a negative number is formed by inverting the bits of its positive representation. Sign-magnitude uses the high bit for the sign and the remaining bits for magnitude.',
        example: 'For 8 bits, −5 is 11111010 in one’s complement and 10000101 in sign-magnitude.'
    },
    'parity-bit': {
        title: 'Parity Bit and LRC Calculator',
        description: 'Calculate an even or odd parity bit, or an XOR longitudinal redundancy check for bytes.',
        inputLabel: 'Bits or hexadecimal bytes', initial: '1011001',
        inputHelp: 'For even/odd parity enter bits. For LRC enter hexadecimal byte pairs separated by spaces or commas.',
        fields: [{ name: 'parity', label: 'Method', initial: 'even', options: [{ value: 'even', label: 'Even parity' }, { value: 'odd', label: 'Odd parity' }, { value: 'lrc', label: 'XOR LRC (even)' }] }],
        guide: 'A parity bit makes the total number of 1 bits even or odd. An XOR LRC combines corresponding bit positions across bytes; XORing the data and its LRC yields zero.',
        example: '1011001 contains four 1 bits. Its even parity bit is 0; its odd parity bit is 1.'
    },
    'rgb888-converter': {
        rounded: true,
        title: 'RGB888 to Hex, HSL and CMYK Converter',
        description: 'Inspect an RGB888 color as hexadecimal, HSL and CMYK using a color picker.',
        inputLabel: 'RGB888 hexadecimal color', initial: '#FF8040',
        inputHelp: 'Enter exactly six hexadecimal digits, with an optional leading #, or use the color picker.',
        guide: 'RGB888 stores red, green and blue as eight-bit channels. HSL describes hue, saturation and lightness. CMYK here is a simple mathematical conversion and is not color-profiled for a particular printer.',
        example: '#FF0000 is RGB(255, 0, 0), HSL(0°, 100%, 50%) and CMYK(0%, 100%, 100%, 0%).'
    },
    'capacitor-code': {
        title: 'Three-Digit Ceramic Capacitor Code Decoder',
        description: 'Decode a three-digit ceramic capacitor marking into pF, nF and µF.',
        inputLabel: 'Three-digit code', initial: '104',
        inputHelp: 'Enter three digits with a multiplier digit from 0 to 6. Other marking conventions are not supported.',
        guide: 'For the three-digit notation supported here, the first two digits are significant figures and the third is a power-of-ten multiplier from 0 to 6 in picofarads.',
        example: '104 means 10 × 10⁴ pF = 100,000 pF = 100 nF = 0.1 µF.'
    },
    'resistor-network': {
        rounded: true,
        title: 'Series and Parallel Resistor Calculator',
        description: 'Find the equivalent resistance of positive resistors connected in series or parallel.',
        inputLabel: 'Resistances in ohms', initial: '1000, 2200',
        inputHelp: 'Enter positive resistance values in ohms separated by commas or spaces. Results are rounded to 8 significant digits.',
        guide: 'Series resistances add directly. For parallel branches, conductances add: 1/Rₑq = 1/R₁ + 1/R₂ + … . The calculation assumes ideal resistors.',
        example: '1,000 Ω and 2,200 Ω give 3,200 Ω in series and 687.5 Ω in parallel.'
    },
    'capacitor-network': {
        rounded: true,
        title: 'Series and Parallel Capacitor Calculator',
        description: 'Find the equivalent capacitance of positive capacitors connected in series or parallel.',
        inputLabel: 'Capacitances in nF', initial: '10, 20',
        inputHelp: 'Enter positive capacitance values in nanofarads separated by commas or spaces. Results are rounded to 8 significant digits.',
        guide: 'Parallel capacitances add directly. For series capacitors, reciprocals add: 1/Cₑq = 1/C₁ + 1/C₂ + … . The calculation assumes ideal capacitors.',
        example: '10 nF and 20 nF give 30 nF in parallel and approximately 6.6666667 nF in series.'
    },
    'rc-filter': {
        rounded: true,
        title: 'RC Low-Pass and High-Pass Filter Cutoff Calculator',
        description: 'Calculate the cutoff frequency and time constant of a first-order RC filter.',
        inputLabel: 'Resistance (Ω)', initial: '10000',
        inputHelp: 'Enter a positive resistance in ohms.',
        inputs: [{ name: 'capacitance', label: 'Capacitance (nF)', initial: '10', help: 'Enter a positive capacitance in nanofarads.' }],
        guide: 'An ideal first-order RC low-pass or high-pass filter has cutoff frequency f꜀ = 1 / (2πRC). At cutoff, the magnitude is 1/√2 of the passband value, or about −3 dB.',
        example: '10,000 Ω and 10 nF give a time constant of 100 µs and a cutoff of approximately 1,591.55 Hz.'
    },
    'led-resistor': {
        rounded: true,
        title: 'LED Current-Limiting Resistor Calculator',
        description: 'Calculate the ideal series resistor and resistor dissipation for a single LED.',
        inputLabel: 'Supply voltage (V)', initial: '9',
        inputHelp: 'Enter a positive supply voltage greater than the LED forward voltage.',
        inputs: [
            { name: 'forward', label: 'LED forward voltage (V)', initial: '2' },
            { name: 'current', label: 'Target LED current (mA)', initial: '20' }
        ],
        guide: 'For a single LED and resistor in series, Ohm’s law gives R = (supply voltage − LED forward voltage) / current. Resistor dissipation is P = (supply − forward voltage) × current.',
        example: 'With 9 V supply, 2 V forward voltage and 20 mA, R = 350 Ω and resistor dissipation is 0.14 W.'
    },
    'rl-filter': {
        rounded: true,
        title: 'RL Filter Cutoff Frequency Calculator',
        description: 'Calculate the cutoff frequency and time constant of an ideal first-order RL filter.',
        inputLabel: 'Resistance (Ω)', initial: '1000',
        inputHelp: 'Enter a positive resistance in ohms.',
        inputs: [{ name: 'inductance', label: 'Inductance (mH)', initial: '10' }],
        guide: 'For an ideal first-order RL circuit, the cutoff frequency is f꜀ = R / (2πL) and the time constant is τ = L / R. The output node determines whether the circuit is low-pass or high-pass.',
        example: '1,000 Ω and 10 mH give approximately 15,915.5 Hz and a 10 µs time constant.'
    },
    'lc-resonance': {
        rounded: true,
        title: 'LC Resonant Frequency Calculator',
        description: 'Calculate the ideal resonant frequency of an inductor and capacitor.',
        inputLabel: 'Inductance (µH)', initial: '10',
        inputHelp: 'Enter a positive inductance in microhenries.',
        inputs: [{ name: 'capacitance', label: 'Capacitance (nF)', initial: '100' }],
        guide: 'The ideal resonance frequency is f₀ = 1 / (2π√LC), with inductance in henries and capacitance in farads. This relationship applies to ideal series and parallel LC circuits.',
        example: '10 µH and 100 nF resonate at approximately 159,155 Hz.'
    },
    'timer-astable': {
        rounded: true,
        title: '555 Timer Astable Frequency and Duty Cycle Calculator',
        description: 'Estimate frequency, duty cycle and high/low times for a standard 555 astable circuit.',
        inputLabel: 'R1 (Ω)', initial: '1000',
        inputHelp: 'Enter positive resistance and capacitance values for the standard two-resistor astable circuit.',
        inputs: [{ name: 'r2', label: 'R2 (Ω)', initial: '10000' }, { name: 'capacitance', label: 'Capacitance (nF)', initial: '100' }],
        guide: 'In the standard 555 astable circuit, tHIGH = ln(2)(R1 + R2)C and tLOW = ln(2)R2C. The frequency is 1 / (tHIGH + tLOW); duty cycle is tHIGH divided by the period.',
        example: 'R1 = 1 kΩ, R2 = 10 kΩ and C = 100 nF produce approximately 687 Hz at 52.38% duty cycle.'
    },
    'timer-monostable': {
        rounded: true,
        title: '555 Timer Monostable Pulse Calculator',
        description: 'Estimate the output pulse duration of a standard 555 monostable circuit.',
        inputLabel: 'Resistance (Ω)', initial: '100000',
        inputHelp: 'Enter a positive resistance in ohms.',
        inputs: [{ name: 'capacitance', label: 'Capacitance (nF)', initial: '10' }],
        guide: 'For an ideal 555 monostable, the pulse duration is ln(3)RC, commonly approximated as 1.1RC, with R in ohms and C in farads.',
        example: '100 kΩ and 10 nF give a pulse of approximately 1.10 ms.'
    },
    'opamp-gain': {
        rounded: true,
        title: 'Inverting and Non-Inverting Op-Amp Gain Calculator',
        description: 'Calculate ideal closed-loop voltage gain for common inverting and non-inverting op-amp circuits.',
        inputLabel: 'Feedback resistor Rf (Ω)', initial: '10000',
        inputHelp: 'Enter positive feedback and input/ground resistor values in ohms.',
        fields: [{ name: 'topology', label: 'Circuit', initial: 'noninverting', options: [{ value: 'noninverting', label: 'Non-inverting' }, { value: 'inverting', label: 'Inverting' }] }],
        inputs: [{ name: 'resistor', label: 'Input/ground resistor R (Ω)', initial: '1000' }],
        guide: 'For an ideal op-amp, inverting gain is −Rf / R and non-inverting gain is 1 + Rf / R. Negative gain indicates a polarity inversion.',
        example: 'Rf = 10 kΩ and R = 1 kΩ give +11 non-inverting gain or −10 inverting gain.'
    },
    'adc-resolution': {
        rounded: true,
        title: 'ADC Resolution and Quantization Error Calculator',
        description: 'Calculate ideal ADC code count, LSB size and quantization error from resolution and reference span.',
        inputLabel: 'Reference span (V)', initial: '5',
        inputHelp: 'Enter the positive full-scale input span in volts.',
        fields: [{ name: 'bits', label: 'Resolution (bits)', initial: '10', options: choices(Array.from({ length: 32 }, (_, i) => String(i + 1))) }],
        guide: 'An ideal N-bit ADC has 2ᴺ codes and an LSB width of the reference span divided by 2ᴺ. Under ideal rounding, quantization error is at most half an LSB away from saturation.',
        example: 'A 10-bit ADC over 5 V has 1,024 codes, a 4.8828125 mV LSB and an ideal ±2.44140625 mV quantization error.'
    },
    'dac-output': {
        rounded: true,
        title: 'Ideal R-2R DAC Output Voltage Calculator',
        description: 'Estimate the unipolar ideal output voltage of an N-bit R-2R DAC for a digital code and reference voltage.',
        inputLabel: 'Unsigned decimal input code', initial: '128',
        inputHelp: 'Enter an integer from 0 to 2ᴺ − 1.',
        fields: [{ name: 'bits', label: 'Resolution (bits)', initial: '8', options: choices(Array.from({ length: 32 }, (_, i) => String(i + 1))) }],
        inputs: [{ name: 'reference', label: 'Reference voltage (V)', initial: '3.3' }],
        guide: 'For the ideal unipolar scaling used here, Vout = Vref × code / 2ᴺ. The maximum code is one LSB below Vref; practical circuits may use different scaling or polarity.',
        example: 'An 8-bit DAC with a 3.3 V reference and code 128 ideally outputs 1.65 V.'
    },
    'nyquist-aliasing': {
        rounded: true,
        title: 'Nyquist Sampling and Aliasing Calculator',
        description: 'Find the Nyquist frequency and the folded alias of a sinusoidal input.',
        inputLabel: 'Signal frequency (Hz)', initial: '1200',
        inputHelp: 'Enter a non-negative signal frequency in hertz.',
        inputs: [{ name: 'sampleRate', label: 'Sample rate (Hz)', initial: '1000' }],
        guide: 'The Nyquist frequency is half the sample rate. A sampled sinusoid folds into the range 0 to fs/2: reduce the signal frequency modulo fs, then reflect values above fs/2.',
        example: 'A 1,200 Hz sinusoid sampled at 1,000 Hz has a folded alias at 200 Hz.'
    },
    'dbm-converter': {
        rounded: true,
        title: 'dBm to Watts and RMS Voltage Converter',
        description: 'Convert dBm to power and ideal RMS voltage for a specified resistive load.',
        inputLabel: 'Power (dBm)', initial: '0',
        inputHelp: 'Enter a signed power level in dBm.',
        inputs: [{ name: 'impedance', label: 'Resistive load (Ω)', initial: '50' }],
        guide: 'dBm is power referenced to one milliwatt: P(W) = 0.001 × 10^(dBm/10). For a resistive load, Vrms = √(P × R).',
        example: '0 dBm is 1 mW (0.001 W) and approximately 0.2236 Vrms across 50 Ω.'
    },
    'seven-segment': {
        title: '7-Segment Display Hex and Binary Array Generator',
        description: 'Build hexadecimal digit patterns for a seven-segment display and export a C array.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Seven-segment displays combine segments a–g to draw digits. This generator maps a to bit 0 through g to bit 6 and the decimal point to bit 7.',
        example: 'The digit 0 lights a, b, c, d, e and f: 0x3F with active-high outputs.'
    },
    'alphanumeric-display': {
        title: '14 and 16-Segment Alphanumeric Display Generator',
        description: 'Design custom alphanumeric segment patterns and export their bit masks.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Additional diagonal and center segments allow letters and symbols that cannot be represented clearly on a seven-segment display. Select segments to construct each glyph.',
        example: 'Select the two top halves and both upper side segments to begin designing an uppercase A on a 16-segment display.'
    },
    'dot-matrix': {
        title: '5×7 and 8×8 LED Dot-Matrix C Array Generator',
        description: 'Draw a pixel glyph and export row or column bytes for an LED matrix.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Each byte represents a row or column of pixels. Bit order, scan direction and active polarity depend on the display and the driving firmware.',
        example: 'In row mode with the leftmost pixel at bit 0, the first two lit pixels produce 0x03.'
    },
    'monochrome-bitmap': {
        title: 'OLED and LCD Monochrome Bitmap Converter',
        description: 'Convert a local image into a monochrome XBM or display-ready C byte array.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'The image is fitted on a white canvas and converted to monochrome with a luminance threshold. XBM stores horizontal pixels least-significant-bit first; SSD1306 page format stores vertical groups of eight pixels.',
        example: 'A dark pixel at the top-left sets bit 0 of the first byte in either export format.'
    },
    'unicode-inspector': {
        title: 'UTF-8, UTF-16 and Unicode Codepoint Inspector',
        description: 'Inspect Unicode code points, UTF-8 bytes and UTF-16 code units for text.',
        inputLabel: 'Text', initial: 'Aé😀', inputHelp: 'Enter Unicode text. Unpaired UTF-16 surrogates are not valid Unicode scalar values.',
        guide: 'Unicode assigns scalar values to characters; UTF-8 represents them in one to four bytes. UTF-16 uses one code unit for a basic-plane character and a surrogate pair for supplementary characters.',
        example: '😀 is U+1F600, UTF-8 F0 9F 98 80 and UTF-16 D83D DE00.'
    },
    'base64': {
        title: 'Base64 Encoder and Decoder for Text and Files',
        description: 'Encode UTF-8 text or a local file to Base64, and decode Base64 to text or a downloadable file.',
        inputLabel: '', initial: '', inputHelp: '',
        guide: 'Base64 maps groups of three bytes to four ASCII characters. Padding with = completes the last group. Base64 is an encoding, not encryption.',
        example: 'UTF-8 text Hi is encoded as SGk=.'
    },
    'base32-base58': {
        title: 'Base32 and Base58 Encoder and Decoder',
        description: 'Encode UTF-8 text with RFC 4648 Base32 or Bitcoin-alphabet Base58 and decode it back.',
        inputLabel: 'Text or encoded value', initial: 'Hello',
        inputHelp: 'Decoding requires canonical padded Base32 or Bitcoin-alphabet Base58 representing valid UTF-8. Text is limited to 1,024 UTF-8 bytes.',
        fields: [direction('Encode text', 'Decode to text'), { name: 'alphabet', label: 'Encoding', initial: 'base32', options: [{ value: 'base32', label: 'Base32 (RFC 4648)' }, { value: 'base58', label: 'Base58 (Bitcoin alphabet)' }] }],
        guide: 'Base32 encodes five bits per character with optional block padding in the general standard. This tool emits and requires canonical padding. Base58 avoids visually ambiguous characters and preserves leading zero bytes.',
        example: 'Hello becomes JBSWY3DP in Base32 and 9Ajdvzr in Bitcoin Base58.'
    },
    'html-entities': {
        title: 'HTML Entity Encoder and Decoder',
        description: 'Encode text for HTML or decode named and numeric HTML character references.',
        inputLabel: 'Text or HTML entities', initial: '<p>Tea & coffee</p>', inputHelp: 'Encoding escapes HTML-sensitive characters. Decoding recognizes HTML5 named and numeric references.',
        fields: [direction('Encode text', 'Decode entities')],
        guide: 'HTML character references represent characters using names or numeric values. Escaping ampersands and markup delimiters is useful when displaying text as HTML; escaping alone does not sanitize untrusted HTML.',
        example: 'A & B becomes A &amp; B when encoded.'
    },
    'escape-sequences': {
        title: 'Hex and Unicode Escape Sequence Converter',
        description: 'Encode text as UTF-8 byte or UTF-16 Unicode escapes and decode escape sequences safely.',
        inputLabel: 'Text or escapes', initial: 'Hi 😀',
        inputHelp: 'Decode supports \\xNN UTF-8 bytes, \\uNNNN UTF-16 units, \\u{...}, \\\\, \\n, \\r and \\t.',
        fields: [direction('Encode text', 'Decode escapes'), { name: 'format', label: 'Encoding format', initial: 'utf8', options: [{ value: 'utf8', label: 'UTF-8 bytes (\\xNN)' }, { value: 'utf16', label: 'UTF-16 units (\\uNNNN)' }] }],
        guide: 'A hex byte escape refers to a byte, not necessarily a whole character. Unicode escapes represent UTF-16 code units; characters outside the basic plane need two units.',
        example: 'é encodes as \\xC3\\xA9 in UTF-8 or \\u00E9 in UTF-16.'
    },
    'video-bandwidth': {
        rounded: true,
        title: 'Raw Video and Display Bandwidth Calculator',
        description: 'Estimate uncompressed active-pixel bandwidth from resolution, refresh rate and color depth.',
        inputLabel: 'Width (pixels)', initial: '1920', inputHelp: 'Enter positive whole-number pixel dimensions; depth is bits per pixel.',
        inputs: [{ name: 'height', label: 'Height (pixels)', initial: '1080' }, { name: 'refresh', label: 'Refresh rate (frames/s)', initial: '60' }, { name: 'depth', label: 'Color depth (bits/pixel)', initial: '24' }],
        guide: 'Multiply width × height × frames per second × bits per pixel. Divide by eight to obtain bytes per second. This is active image data only.',
        example: '1920 × 1080 × 60 × 24 = 2.985984 Gbit/s, or 373.248 MB/s.'
    },
    'camera-storage': {
        rounded: true,
        title: 'IP Camera and NVR Storage Retention Calculator',
        description: 'Estimate recording storage and retention from camera count, bitrate and daily recording schedule.',
        inputLabel: 'Number of cameras', initial: '4', inputHelp: 'Assumes every camera uses the same average bitrate and recording schedule.',
        inputs: [{ name: 'bitrate', label: 'Average bitrate per camera (Mbps)', initial: '4' }, { name: 'hours', label: 'Recording hours per day', initial: '24' }, { name: 'days', label: 'Desired retention (days)', initial: '30' }, { name: 'capacity', label: 'Usable storage (TB, decimal)', initial: '8' }],
        guide: 'Storage = cameras × average Mbps × 1,000,000 / 8 × recorded seconds. Retention divides usable capacity by the daily recording requirement.',
        example: 'Four cameras at 4 Mbps recording 24 hours daily use 172.8 GB per day, or 5.184 TB for 30 days.'
    },
    'battery-life': {
        rounded: true,
        title: 'Battery Capacity and Runtime Estimator',
        description: 'Estimate battery runtime from capacity, load current and an assumed usable-capacity percentage.',
        inputLabel: 'Battery capacity (mAh)', initial: '2000',
        inputHelp: 'Enter the nominal battery capacity in milliamp-hours.',
        inputs: [{ name: 'current', label: 'Average load current (mA)', initial: '100' }, { name: 'usable', label: 'Usable capacity (%)', initial: '80' }],
        guide: 'For a constant load, estimated runtime is capacity / current × usable fraction. The usable percentage is an assumption, not a measured battery characteristic.',
        example: '2,000 mAh at an average 100 mA load and 80% assumed usable capacity gives an estimate of 16 hours.'
    }
} satisfies Record<string, ToolPage>;

export type ToolId = keyof typeof toolPages;
