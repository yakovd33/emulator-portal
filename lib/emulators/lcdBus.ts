export interface BusDiagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export type BusOpKind = 'CMD' | 'NIB' | 'DAT' | 'SEG' | 'SEG4' | 'NOP';

export interface BusInstruction {
    line: number;
    kind: BusOpKind;
    value: number;
    digit?: number;
    segDigits?: [number, number, number, number];
    raw: string;
}

export interface ParsedBusProgram {
    ok: boolean;
    instructions: BusInstruction[];
    diagnostics: BusDiagnostic[];
}

export interface BusLogEntry {
    step: number;
    rs: 0 | 1;
    rw: 0 | 1;
    busMode: 4 | 8;
    value: number;
    isNibble?: boolean;
    decoded: string;
    ac: number;
}

export interface LcdBusState {
    // HD44780 internal state
    ddram: Uint8Array;        // 128 bytes (Row 0: 0x00..0x27, Row 1: 0x40..0x67)
    cgram: Uint8Array;        // 64 bytes (8 custom 5x8 characters)
    ac: number;               // Address counter
    ramMode: 'ddram' | 'cgram';
    busMode: 8 | 4;
    nibbleHigh: number | null; // Buffered upper nibble in 4-bit mode
    displayOn: boolean;
    cursorOn: boolean;
    blinkOn: boolean;
    twoLines: boolean;
    font5x10: boolean;
    entryIncrement: boolean;
    entryShift: boolean;
    displayShift: number;     // 0..39 horizontal scroll offset

    // Pin-level bus state
    rs: 0 | 1;
    rw: 0 | 1;
    e: 0 | 1;
    dataBus: number;          // D7..D0

    // Multiplexed 4-digit 7-segment state (bits: 0=a,1=b,2=c,3=d,4=e,5=f,6=g,7=dp)
    segDigits: [number, number, number, number];
    activeDigit: 0 | 1 | 2 | 3;
    commonAnode: boolean;

    // Script execution state
    pc: number;
    halted: boolean;
    stepCount: number;
    log: BusLogEntry[];
}

// Standard 7-segment bit encoding: bit0=a, bit1=b, bit2=c, bit3=d, bit4=e, bit5=f, bit6=g, bit7=dp
export const SEG7_CHAR_MAP: Record<string, number> = {
    ' ': 0x00,
    '0': 0x3f,
    '1': 0x06,
    '2': 0x5b,
    '3': 0x4f,
    '4': 0x66,
    '5': 0x6d,
    '6': 0x7d,
    '7': 0x07,
    '8': 0x7f,
    '9': 0x6f,
    'A': 0x77,
    'B': 0x7c,
    'C': 0x39,
    'D': 0x5e,
    'E': 0x79,
    'F': 0x71,
    'G': 0x3d,
    'H': 0x76,
    'I': 0x06,
    'J': 0x1e,
    'L': 0x38,
    'N': 0x54,
    'O': 0x3f,
    'P': 0x73,
    'R': 0x50,
    'S': 0x6d,
    'T': 0x78,
    'U': 0x3e,
    'Y': 0x6e,
    '-': 0x40,
    '_': 0x08
};

// Authentic 5x8 HD44780 A00 Font ROM for ASCII 0x20..0x7E
// Each character is 8 bytes, bits 4..0 represent columns left-to-right.
export const HD44780_FONT: Record<number, readonly number[]> = {
    0x20: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], // ' '
    0x21: [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04, 0x00], // '!'
    0x22: [0x0a, 0x0a, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x00], // '"'
    0x23: [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a, 0x00], // '#'
    0x24: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04, 0x00], // '$'
    0x25: [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03, 0x00], // '%'
    0x26: [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d, 0x00], // '&'
    0x27: [0x0c, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00], // '''
    0x28: [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02, 0x00], // '('
    0x29: [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08, 0x00], // ')'
    0x2a: [0x00, 0x04, 0x15, 0x0e, 0x15, 0x04, 0x00, 0x00], // '*'
    0x2b: [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00, 0x00], // '+'
    0x2c: [0x00, 0x00, 0x00, 0x00, 0x0c, 0x04, 0x08, 0x00], // ','
    0x2d: [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00, 0x00], // '-'
    0x2e: [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c, 0x00], // '.'
    0x2f: [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x00, 0x00], // '/'
    0x30: [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e, 0x00], // '0'
    0x31: [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e, 0x00], // '1'
    0x32: [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f, 0x00], // '2'
    0x33: [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e, 0x00], // '3'
    0x34: [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02, 0x00], // '4'
    0x35: [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e, 0x00], // '5'
    0x36: [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e, 0x00], // '6'
    0x37: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08, 0x00], // '7'
    0x38: [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e, 0x00], // '8'
    0x39: [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c, 0x00], // '9'
    0x3a: [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00, 0x00], // ':'
    0x3b: [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x04, 0x08, 0x00], // ';'
    0x3c: [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02, 0x00], // '<'
    0x3d: [0x00, 0x00, 0x1f, 0x00, 0x1f, 0x00, 0x00, 0x00], // '='
    0x3e: [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08, 0x00], // '>'
    0x3f: [0x0e, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04, 0x00], // '?'
    0x40: [0x0e, 0x11, 0x01, 0x0d, 0x15, 0x15, 0x0e, 0x00], // '@'
    0x41: [0x0e, 0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x00], // 'A'
    0x42: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e, 0x00], // 'B'
    0x43: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e, 0x00], // 'C'
    0x44: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c, 0x00], // 'D'
    0x45: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f, 0x00], // 'E'
    0x46: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10, 0x00], // 'F'
    0x47: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f, 0x00], // 'G'
    0x48: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11, 0x00], // 'H'
    0x49: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e, 0x00], // 'I'
    0x4a: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c, 0x00], // 'J'
    0x4b: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11, 0x00], // 'K'
    0x4c: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f, 0x00], // 'L'
    0x4d: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11, 0x00], // 'M'
    0x4e: [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x00], // 'N'
    0x4f: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e, 0x00], // 'O'
    0x50: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10, 0x00], // 'P'
    0x51: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d, 0x00], // 'Q'
    0x52: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11, 0x00], // 'R'
    0x53: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e, 0x00], // 'S'
    0x54: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x00], // 'T'
    0x55: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e, 0x00], // 'U'
    0x56: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04, 0x00], // 'V'
    0x57: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11, 0x00], // 'W'
    0x58: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11, 0x00], // 'X'
    0x59: [0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x00], // 'Y'
    0x5a: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f, 0x00], // 'Z'
    0x5b: [0x0e, 0x08, 0x08, 0x08, 0x08, 0x08, 0x0e, 0x00], // '['
    0x5c: [0x00, 0x10, 0x08, 0x04, 0x02, 0x01, 0x00, 0x00], // '\'
    0x5d: [0x0e, 0x02, 0x02, 0x02, 0x02, 0x02, 0x0e, 0x00], // ']'
    0x5e: [0x04, 0x0a, 0x11, 0x00, 0x00, 0x00, 0x00, 0x00], // '^'
    0x5f: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1f, 0x00], // '_'
    0x60: [0x08, 0x04, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00], // '`'
    0x61: [0x00, 0x00, 0x0e, 0x01, 0x0f, 0x11, 0x0f, 0x00], // 'a'
    0x62: [0x10, 0x10, 0x16, 0x19, 0x11, 0x11, 0x1e, 0x00], // 'b'
    0x63: [0x00, 0x00, 0x0e, 0x10, 0x10, 0x11, 0x0e, 0x00], // 'c'
    0x64: [0x01, 0x01, 0x0d, 0x13, 0x11, 0x11, 0x0f, 0x00], // 'd'
    0x65: [0x00, 0x00, 0x0e, 0x11, 0x1f, 0x10, 0x0e, 0x00], // 'e'
    0x66: [0x06, 0x09, 0x08, 0x1c, 0x08, 0x08, 0x08, 0x00], // 'f'
    0x67: [0x00, 0x0f, 0x11, 0x11, 0x0f, 0x01, 0x0e, 0x00], // 'g'
    0x68: [0x10, 0x10, 0x16, 0x19, 0x11, 0x11, 0x11, 0x00], // 'h'
    0x69: [0x04, 0x00, 0x0c, 0x04, 0x04, 0x04, 0x0e, 0x00], // 'i'
    0x6a: [0x02, 0x00, 0x06, 0x02, 0x02, 0x12, 0x0c, 0x00], // 'j'
    0x6b: [0x10, 0x10, 0x12, 0x14, 0x18, 0x14, 0x12, 0x00], // 'k'
    0x6c: [0x0c, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e, 0x00], // 'l'
    0x6d: [0x00, 0x00, 0x1a, 0x15, 0x15, 0x11, 0x11, 0x00], // 'm'
    0x6e: [0x00, 0x00, 0x16, 0x19, 0x11, 0x11, 0x11, 0x00], // 'n'
    0x6f: [0x00, 0x00, 0x0e, 0x11, 0x11, 0x11, 0x0e, 0x00], // 'o'
    0x70: [0x00, 0x00, 0x1e, 0x11, 0x1e, 0x10, 0x10, 0x00], // 'p'
    0x71: [0x00, 0x00, 0x0d, 0x13, 0x0f, 0x01, 0x01, 0x00], // 'q'
    0x72: [0x00, 0x00, 0x16, 0x19, 0x10, 0x10, 0x10, 0x00], // 'r'
    0x73: [0x00, 0x00, 0x0e, 0x10, 0x0e, 0x01, 0x1e, 0x00], // 's'
    0x74: [0x08, 0x08, 0x1c, 0x08, 0x08, 0x09, 0x06, 0x00], // 't'
    0x75: [0x00, 0x00, 0x11, 0x11, 0x11, 0x13, 0x0d, 0x00], // 'u'
    0x76: [0x00, 0x00, 0x11, 0x11, 0x11, 0x0a, 0x04, 0x00], // 'v'
    0x77: [0x00, 0x00, 0x11, 0x11, 0x15, 0x15, 0x0a, 0x00], // 'w'
    0x78: [0x00, 0x00, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x00], // 'x'
    0x79: [0x00, 0x00, 0x11, 0x11, 0x0f, 0x01, 0x0e, 0x00], // 'y'
    0x7a: [0x00, 0x00, 0x1f, 0x02, 0x04, 0x08, 0x1f, 0x00], // 'z'
    0x7b: [0x02, 0x04, 0x04, 0x08, 0x04, 0x04, 0x02, 0x00], // '{'
    0x7c: [0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x00], // '|'
    0x7d: [0x08, 0x04, 0x04, 0x02, 0x04, 0x04, 0x08, 0x00], // '}'
    0x7e: [0x00, 0x08, 0x15, 0x02, 0x00, 0x00, 0x00, 0x00], // '~'
    0xdf: [0x06, 0x09, 0x09, 0x06, 0x00, 0x00, 0x00, 0x00], // degree symbol
    0xff: [0x1f, 0x1f, 0x1f, 0x1f, 0x1f, 0x1f, 0x1f, 0x1f]  // full block
};

export const HD44780_COMMANDS_REF = [
    { hex: '0x01', name: 'Clear Display', desc: 'Fills DDRAM with 0x20 (space), resets AC=0 and display shift=0.' },
    { hex: '0x02', name: 'Return Home', desc: 'Sets AC=0 and display shift=0 without changing DDRAM.' },
    { hex: '0x04–0x07', name: 'Entry Mode Set', desc: 'Bit 1 (I/D): 1=Increment AC, 0=Decrement. Bit 0 (S): 1=Shift display.' },
    { hex: '0x08–0x0F', name: 'Display ON/OFF', desc: 'Bit 2 (D): Display ON. Bit 1 (C): Underline cursor. Bit 0 (B): Blink.' },
    { hex: '0x10–0x1F', name: 'Cursor/Display Shift', desc: 'Bit 3 (S/C): 1=Display, 0=Cursor. Bit 2 (R/L): 1=Right, 0=Left.' },
    { hex: '0x20–0x3F', name: 'Function Set', desc: 'Bit 4 (DL): 1=8-bit, 0=4-bit. Bit 3 (N): 1=2-line. Bit 2 (F): 5x10/5x8.' },
    { hex: '0x40–0x7F', name: 'Set CGRAM Addr', desc: 'Selects CGRAM address (bits 5..0) for defining 8 custom 5×8 glyphs.' },
    { hex: '0x80–0xFF', name: 'Set DDRAM Addr', desc: 'Moves cursor to DDRAM address (Row 1: 0x00..0x27, Row 2: 0x40..0x67).' }
];

export const PRESETS_LCD: Record<string, { label: string; code: string }> = {
    hello_8bit: {
        label: '8-Bit Init & Hello World',
        code: [
            '; Standard HD44780 8-bit initialization',
            'CMD 0x38 ; Function Set: 8-bit, 2-line, 5x8',
            'CMD 0x0E ; Display ON, Cursor ON, Blink OFF',
            'CMD 0x06 ; Entry Mode: Increment, no shift',
            'CMD 0x01 ; Clear Display',
            'STR "SILICONBENCH LCD"',
            'CMD 0xC0 ; Move cursor to Line 2 (0x40)',
            'STR "HD44780 8-BIT!"',
            'SEG4 "8051" ; Drive 7-segment display bank'
        ].join('\n')
    },
    init_4bit: {
        label: '4-Bit Nibble Init Sequence',
        code: [
            '; Authentic HD44780 4-bit power-on handshake',
            'NIB 0x3  ; Wake-up nibble #1',
            'NIB 0x3  ; Wake-up nibble #2',
            'NIB 0x3  ; Wake-up nibble #3',
            'NIB 0x2  ; Switch bus to 4-bit interface!',
            'CMD 0x28 ; 4-bit, 2-line, 5x8 font (2 nibbles)',
            'CMD 0x0F ; Display ON, Cursor ON, Blink ON',
            'CMD 0x01 ; Clear Display',
            'STR "4-BIT BUS READY"',
            'CMD 0xC0 ; Line 2',
            'STR "HI+LO NIBBLES"',
            'SEG4 "4817"'
        ].join('\n')
    },
    custom_cgram: {
        label: 'Custom CGRAM Glyphs',
        code: [
            '; Define Heart (slot 0) & Bell (slot 1) in CGRAM',
            'CMD 0x38 ; 8-bit, 2-line',
            'CMD 0x0C ; Display ON, Cursor OFF',
            'CMD 0x01 ; Clear Display',
            'CMD 0x40 ; Set CGRAM addr 0x00 (Slot 0: Heart)',
            'DAT 0x00',
            'DAT 0x0A',
            'DAT 0x1F',
            'DAT 0x1F',
            'DAT 0x1F',
            'DAT 0x0E',
            'DAT 0x04',
            'DAT 0x00',
            'CMD 0x48 ; Set CGRAM addr 0x08 (Slot 1: Bell)',
            'DAT 0x04',
            'DAT 0x0E',
            'DAT 0x0E',
            'DAT 0x0E',
            'DAT 0x1F',
            'DAT 0x00',
            'DAT 0x04',
            'DAT 0x00',
            'CMD 0x80 ; Back to DDRAM Row 1 Col 0',
            'DAT 0x00 ; Draw Heart',
            'STR " CGRAM ICONS "',
            'DAT 0x01 ; Draw Bell',
            'CMD 0xC0 ; Row 2',
            'STR "EDIT PIXELS ->"',
            'SEG4 "CAFE"'
        ].join('\n')
    },
    scroll_banner: {
        label: 'Display Shift & Marquee',
        code: [
            '; Write past column 16 and shift display left',
            'CMD 0x38 ; 8-bit, 2-line',
            'CMD 0x0C ; Display ON',
            'CMD 0x01 ; Clear Display',
            'STR "BUS LAB: SHIFTING TEXT..."',
            'CMD 0xC0 ; Row 2',
            'STR "DDRAM 0x00..0x27 WINDOW"',
            'SEG4 "5C80"',
            'CMD 0x18 ; Shift Display Left',
            'CMD 0x18 ; Shift Display Left',
            'CMD 0x18 ; Shift Display Left',
            'CMD 0x18 ; Shift Display Left',
            'CMD 0x18 ; Shift Display Left',
            'CMD 0x02 ; Return Home'
        ].join('\n')
    },
    seg7_demo: {
        label: '7-Segment Multiplexed Counter',
        code: [
            '; Drive 4-digit 7-segment display + LCD status',
            'CMD 0x38',
            'CMD 0x0C',
            'CMD 0x01',
            'STR "7-SEG BUS DEMO"',
            'CMD 0xC0',
            'STR "COUNT: 0000->F"',
            'SEG4 "0001"',
            'SEG4 "0042"',
            'SEG4 "12.34"',
            'SEG4 "DEAD"',
            'SEG4 "BEEF"'
        ].join('\n')
    }
};

export function createInitialLcdBusState(): LcdBusState {
    const ddram = new Uint8Array(128);
    ddram.fill(0x20); // Fill with ASCII spaces
    const cgram = new Uint8Array(64);
    return {
        ddram,
        cgram,
        ac: 0,
        ramMode: 'ddram',
        busMode: 8,
        nibbleHigh: null,
        displayOn: false,
        cursorOn: false,
        blinkOn: false,
        twoLines: false,
        font5x10: false,
        entryIncrement: true,
        entryShift: false,
        displayShift: 0,
        rs: 0,
        rw: 0,
        e: 0,
        dataBus: 0x00,
        segDigits: [0x00, 0x00, 0x00, 0x00],
        activeDigit: 0,
        commonAnode: false,
        pc: 0,
        halted: false,
        stepCount: 0,
        log: []
    };
}

export function cloneLcdBusState(s: LcdBusState): LcdBusState {
    return {
        ...s,
        ddram: new Uint8Array(s.ddram),
        cgram: new Uint8Array(s.cgram),
        segDigits: [s.segDigits[0], s.segDigits[1], s.segDigits[2], s.segDigits[3]],
        log: s.log.slice()
    };
}

export function getGlyphRows(state: LcdBusState, charCode: number): readonly number[] {
    const code = charCode & 0xff;
    if (code < 0x10) {
        // CGRAM slots 0..7 (mirrored at 8..15 on real HD44780)
        const slot = code & 0x07;
        const base = slot * 8;
        return Array.from(state.cgram.slice(base, base + 8)).map(v => v & 0x1f);
    }
    return HD44780_FONT[code] ?? HD44780_FONT[0x3f];
}

export function decodeCommandName(byte: number): string {
    const b = byte & 0xff;
    if (b === 0x01) return 'Clear Display';
    if ((b & 0xfe) === 0x02) return 'Return Home';
    if ((b & 0xfc) === 0x04) {
        const id = (b & 0x02) ? 'Inc' : 'Dec';
        const sh = (b & 0x01) ? 'Shift' : 'NoShift';
        return `Entry Mode (${id}, ${sh})`;
    }
    if ((b & 0xf8) === 0x08) {
        const d = (b & 0x04) ? 'DispON' : 'DispOFF';
        const c = (b & 0x02) ? 'CurON' : 'CurOFF';
        const bl = (b & 0x01) ? 'BlkON' : 'BlkOFF';
        return `Display Ctrl (${d}, ${c}, ${bl})`;
    }
    if ((b & 0xf0) === 0x10) {
        const sc = (b & 0x08) ? 'Display' : 'Cursor';
        const rl = (b & 0x04) ? 'Right' : 'Left';
        return `Shift ${sc} ${rl}`;
    }
    if ((b & 0xe0) === 0x20) {
        const dl = (b & 0x10) ? '8-bit' : '4-bit';
        const n = (b & 0x08) ? '2-line' : '1-line';
        const f = (b & 0x04) ? '5x10' : '5x8';
        return `Function Set (${dl}, ${n}, ${f})`;
    }
    if ((b & 0xc0) === 0x40) {
        return `Set CGRAM Addr 0x${(b & 0x3f).toString(16).toUpperCase().padStart(2, '0')}`;
    }
    if ((b & 0x80) === 0x80) {
        return `Set DDRAM Addr 0x${(b & 0x7f).toString(16).toUpperCase().padStart(2, '0')}`;
    }
    return `NOP (0x${b.toString(16).toUpperCase().padStart(2, '0')})`;
}

function advanceAc(state: LcdBusState) {
    if (state.ramMode === 'cgram') {
        state.ac = (state.ac + (state.entryIncrement ? 1 : -1) + 64) & 0x3f;
        return;
    }
    // DDRAM addressing wraps within 0x00..0x27 and 0x40..0x67 in 2-line mode
    if (state.twoLines) {
        const inRow2 = state.ac >= 0x40;
        const base = inRow2 ? 0x40 : 0x00;
        let offset = (state.ac - base) + (state.entryIncrement ? 1 : -1);
        if (offset > 0x27) {
            state.ac = inRow2 ? 0x00 : 0x40;
        } else if (offset < 0) {
            state.ac = inRow2 ? 0x27 : 0x67;
        } else {
            state.ac = base + offset;
        }
    } else {
        state.ac = (state.ac + (state.entryIncrement ? 1 : -1) + 80) % 80;
    }

    if (state.entryShift) {
        state.displayShift = (state.displayShift + (state.entryIncrement ? 1 : 39)) % 40;
    }
}

export function executeHd44780Byte(state: LcdBusState, rs: 0 | 1, byte: number): LcdBusState {
    const next = cloneLcdBusState(state);
    const b = byte & 0xff;
    next.rs = rs;
    next.rw = 0;
    next.dataBus = b;
    next.stepCount += 1;

    let decoded = '';

    if (rs === 0) {
        decoded = decodeCommandName(b);
        if (b === 0x01) {
            next.ddram.fill(0x20);
            next.ac = 0;
            next.ramMode = 'ddram';
            next.displayShift = 0;
            next.entryIncrement = true;
        } else if ((b & 0xfe) === 0x02) {
            next.ac = 0;
            next.ramMode = 'ddram';
            next.displayShift = 0;
        } else if ((b & 0xfc) === 0x04) {
            next.entryIncrement = Boolean(b & 0x02);
            next.entryShift = Boolean(b & 0x01);
        } else if ((b & 0xf8) === 0x08) {
            next.displayOn = Boolean(b & 0x04);
            next.cursorOn = Boolean(b & 0x02);
            next.blinkOn = Boolean(b & 0x01);
        } else if ((b & 0xf0) === 0x10) {
            const shiftDisplay = Boolean(b & 0x08);
            const shiftRight = Boolean(b & 0x04);
            if (shiftDisplay) {
                next.displayShift = (next.displayShift + (shiftRight ? 39 : 1)) % 40;
            } else {
                const prevInc = next.entryIncrement;
                const prevSh = next.entryShift;
                next.entryIncrement = shiftRight;
                next.entryShift = false;
                advanceAc(next);
                next.entryIncrement = prevInc;
                next.entryShift = prevSh;
            }
        } else if ((b & 0xe0) === 0x20) {
            next.busMode = (b & 0x10) ? 8 : 4;
            next.twoLines = Boolean(b & 0x08);
            next.font5x10 = Boolean(b & 0x04);
            next.nibbleHigh = null;
        } else if ((b & 0xc0) === 0x40) {
            next.ramMode = 'cgram';
            next.ac = b & 0x3f;
        } else if ((b & 0x80) === 0x80) {
            next.ramMode = 'ddram';
            next.ac = b & 0x7f;
        }
    } else {
        // Data Write
        if (next.ramMode === 'cgram') {
            next.cgram[next.ac & 0x3f] = b & 0x1f;
            decoded = `CGRAM[0x${(next.ac & 0x3f).toString(16).toUpperCase().padStart(2, '0')}] = 0x${(b & 0x1f).toString(16).toUpperCase().padStart(2, '0')}`;
        } else {
            next.ddram[next.ac & 0x7f] = b;
            const ch = b >= 0x20 && b <= 0x7e ? `'${String.fromCharCode(b)}'` : `0x${b.toString(16).toUpperCase().padStart(2, '0')}`;
            decoded = `Write DDRAM ${ch}`;
        }
        advanceAc(next);
    }

    next.log = [
        ...next.log.slice(-199),
        {
            step: next.stepCount,
            rs,
            rw: 0,
            busMode: next.busMode,
            value: b,
            decoded,
            ac: next.ac
        }
    ];
    return next;
}

/**
 * Pulses Enable (E: 1 -> 0) using the current pin-level bus lines (rs, rw, dataBus).
 * Handles both 8-bit single-cycle transfers and 4-bit two-nibble transfers.
 */
export function pulseEnablePin(state: LcdBusState): LcdBusState {
    if (state.rw === 1) {
        // Read cycle: log status read without mutating RAM
        const next = cloneLcdBusState(state);
        next.stepCount += 1;
        next.log = [
            ...next.log.slice(-199),
            {
                step: next.stepCount,
                rs: next.rs,
                rw: 1,
                busMode: next.busMode,
                value: next.rs === 0 ? (next.ac & 0x7f) : next.ddram[next.ac & 0x7f],
                decoded: next.rs === 0 ? `Read BF=0, AC=0x${next.ac.toString(16).toUpperCase().padStart(2, '0')}` : 'Read RAM Data',
                ac: next.ac
            }
        ];
        return next;
    }

    if (state.busMode === 8) {
        return executeHd44780Byte(state, state.rs, state.dataBus);
    }

    // 4-bit mode: latch D7..D4
    const nibble = (state.dataBus >> 4) & 0x0f;
    if (state.nibbleHigh === null) {
        const next = cloneLcdBusState(state);
        next.nibbleHigh = nibble;
        next.stepCount += 1;
        next.log = [
            ...next.log.slice(-199),
            {
                step: next.stepCount,
                rs: next.rs,
                rw: 0,
                busMode: 4,
                value: nibble,
                isNibble: true,
                decoded: `Latched High Nibble 0x${nibble.toString(16).toUpperCase()} (waiting low nibble)`,
                ac: next.ac
            }
        ];
        return next;
    }

    const fullByte = ((state.nibbleHigh & 0x0f) << 4) | nibble;
    const cleared = cloneLcdBusState(state);
    cleared.nibbleHigh = null;
    return executeHd44780Byte(cleared, state.rs, fullByte);
}

/**
 * Sends a single 4-bit high nibble directly on D7..D4 with RS=0 (used for 4-bit power-on init).
 */
export function sendInitNibble(state: LcdBusState, nibble: number): LcdBusState {
    const next = cloneLcdBusState(state);
    const n = nibble & 0x0f;
    next.rs = 0;
    next.rw = 0;
    next.dataBus = (n << 4) & 0xf0;
    next.stepCount += 1;
    let decoded = `Init Nibble 0x${n.toString(16).toUpperCase()}`;
    if (n === 0x2) {
        next.busMode = 4;
        next.nibbleHigh = null;
        decoded = 'Init Nibble 0x2 → Switched to 4-Bit Bus Mode';
    } else if (n === 0x3) {
        next.busMode = 8;
        next.nibbleHigh = null;
        decoded = 'Init Nibble 0x3 (8-bit Wake-up)';
    }
    next.log = [
        ...next.log.slice(-199),
        {
            step: next.stepCount,
            rs: 0,
            rw: 0,
            busMode: next.busMode,
            value: n,
            isNibble: true,
            decoded,
            ac: next.ac
        }
    ];
    return next;
}

export function encodeSeg7String(text: string): [number, number, number, number] {
    const digits: number[] = [];
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '.' && digits.length > 0) {
            digits[digits.length - 1] |= 0x80; // Set DP bit on previous digit
            continue;
        }
        const upper = ch.toUpperCase();
        digits.push(SEG7_CHAR_MAP[upper] ?? 0x00);
    }
    while (digits.length < 4) digits.unshift(0x00);
    const last4 = digits.slice(-4);
    return [last4[0], last4[1], last4[2], last4[3]];
}

function parseByteLiteral(tok: string): number | null {
    const t = tok.trim();
    if (/^'(.)'$/.test(t)) {
        return t.charCodeAt(1) & 0xff;
    }
    if (/^0x[0-9a-f]+$/i.test(t)) {
        return parseInt(t.slice(2), 16) & 0xff;
    }
    if (/^0b[01]+$/i.test(t)) {
        return parseInt(t.slice(2), 2) & 0xff;
    }
    if (/^[0-9a-f]+h$/i.test(t)) {
        return parseInt(t.slice(0, -1), 16) & 0xff;
    }
    if (/^\d+$/.test(t)) {
        const n = parseInt(t, 10);
        if (n >= 0 && n <= 255) return n;
    }
    return null;
}

export function parseBusScript(source: string): ParsedBusProgram {
    const lines = source.split(/\r?\n/);
    const instructions: BusInstruction[] = [];
    const diagnostics: BusDiagnostic[] = [];

    for (let idx = 0; idx < lines.length; idx++) {
        const lineNum = idx + 1;
        const rawLine = lines[idx];

        // Strip comments outside quotes
        let inQuotes: '"' | "'" | null = null;
        let clean = '';
        for (let i = 0; i < rawLine.length; i++) {
            const c = rawLine[i];
            if (inQuotes) {
                if (c === inQuotes) inQuotes = null;
                clean += c;
            } else {
                if (c === '"' || c === "'") {
                    inQuotes = c;
                    clean += c;
                } else if (c === ';' || (c === '/' && rawLine[i + 1] === '/')) {
                    break;
                } else {
                    clean += c;
                }
            }
        }
        const trimmed = clean.trim();
        if (!trimmed) continue;

        const m = trimmed.match(/^([A-Za-z0-9_]+)(?:\s+(.*))?$/);
        if (!m) {
            diagnostics.push({ line: lineNum, message: `Cannot parse line: ${trimmed}`, severity: 'error' });
            continue;
        }

        const op = m[1].toUpperCase();
        const argStr = (m[2] ?? '').trim();

        if (op === 'NOP' || op === 'WAIT') {
            instructions.push({ line: lineNum, kind: 'NOP', value: 0, raw: trimmed });
        } else if (op === 'CMD') {
            const val = parseByteLiteral(argStr);
            if (val === null) {
                diagnostics.push({ line: lineNum, message: `CMD expects a byte literal (e.g. 0x38), got "${argStr}"`, severity: 'error' });
            } else {
                instructions.push({ line: lineNum, kind: 'CMD', value: val, raw: trimmed });
            }
        } else if (op === 'NIB') {
            const val = parseByteLiteral(argStr);
            if (val === null || val > 0x0f) {
                diagnostics.push({ line: lineNum, message: `NIB expects a 4-bit nibble (0x0..0xF), got "${argStr}"`, severity: 'error' });
            } else {
                instructions.push({ line: lineNum, kind: 'NIB', value: val, raw: trimmed });
            }
        } else if (op === 'DAT') {
            const val = parseByteLiteral(argStr);
            if (val === null) {
                diagnostics.push({ line: lineNum, message: `DAT expects a byte or char literal (e.g. 'H' or 0x48), got "${argStr}"`, severity: 'error' });
            } else {
                instructions.push({ line: lineNum, kind: 'DAT', value: val, raw: trimmed });
            }
        } else if (op === 'STR') {
            const sm = argStr.match(/^"([^"]*)"$/);
            if (!sm) {
                diagnostics.push({ line: lineNum, message: `STR expects a double-quoted string, e.g. STR "HELLO"`, severity: 'error' });
            } else {
                const text = sm[1];
                for (let ci = 0; ci < text.length; ci++) {
                    instructions.push({
                        line: lineNum,
                        kind: 'DAT',
                        value: text.charCodeAt(ci) & 0xff,
                        raw: `DAT '${text[ci]}'`
                    });
                }
            }
        } else if (op === 'SEG') {
            const parts = argStr.split(/[,\s]+/).filter(Boolean);
            if (parts.length !== 2) {
                diagnostics.push({ line: lineNum, message: `SEG expects <digit 0-3> <char|byte>, e.g. SEG 0 '8'`, severity: 'error' });
            } else {
                const digit = parseInt(parts[0], 10);
                if (Number.isNaN(digit) || digit < 0 || digit > 3) {
                    diagnostics.push({ line: lineNum, message: `SEG digit index must be 0..3, got "${parts[0]}"`, severity: 'error' });
                } else {
                    const charMatch = parts[1].match(/^'(.)'$/);
                    const mask = charMatch
                        ? (SEG7_CHAR_MAP[charMatch[1].toUpperCase()] ?? 0x00)
                        : parseByteLiteral(parts[1]);
                    if (mask === null) {
                        diagnostics.push({ line: lineNum, message: `Invalid 7-segment value "${parts[1]}"`, severity: 'error' });
                    } else {
                        instructions.push({ line: lineNum, kind: 'SEG', digit, value: mask, raw: trimmed });
                    }
                }
            }
        } else if (op === 'SEG4') {
            const sm = argStr.match(/^"([^"]*)"$/);
            if (!sm) {
                diagnostics.push({ line: lineNum, message: `SEG4 expects a quoted 4-character string, e.g. SEG4 "1234"`, severity: 'error' });
            } else {
                instructions.push({
                    line: lineNum,
                    kind: 'SEG4',
                    value: 0,
                    segDigits: encodeSeg7String(sm[1]),
                    raw: trimmed
                });
            }
        } else {
            diagnostics.push({ line: lineNum, message: `Unknown bus command "${op}". Use CMD, NIB, DAT, STR, SEG, SEG4, or NOP.`, severity: 'error' });
        }
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        diagnostics
    };
}

export function stepBusScript(state: LcdBusState, program: ParsedBusProgram): LcdBusState {
    if (state.halted || !program.ok || state.pc >= program.instructions.length) {
        const done = cloneLcdBusState(state);
        done.halted = true;
        return done;
    }

    const instr = program.instructions[state.pc];
    let next: LcdBusState;

    switch (instr.kind) {
        case 'CMD':
            next = executeHd44780Byte(state, 0, instr.value);
            break;
        case 'NIB':
            next = sendInitNibble(state, instr.value);
            break;
        case 'DAT':
            next = executeHd44780Byte(state, 1, instr.value);
            break;
        case 'SEG': {
            next = cloneLcdBusState(state);
            const d = (instr.digit ?? 0) & 3;
            next.segDigits[d] = instr.value & 0xff;
            next.activeDigit = d as 0 | 1 | 2 | 3;
            next.stepCount += 1;
            next.log = [
                ...next.log.slice(-199),
                {
                    step: next.stepCount,
                    rs: next.rs,
                    rw: 0,
                    busMode: next.busMode,
                    value: instr.value & 0xff,
                    decoded: `7-Seg DIG${d} = 0x${(instr.value & 0xff).toString(16).toUpperCase().padStart(2, '0')}`,
                    ac: next.ac
                }
            ];
            break;
        }
        case 'SEG4': {
            next = cloneLcdBusState(state);
            if (instr.segDigits) {
                next.segDigits = [...instr.segDigits] as [number, number, number, number];
            }
            next.stepCount += 1;
            next.log = [
                ...next.log.slice(-199),
                {
                    step: next.stepCount,
                    rs: next.rs,
                    rw: 0,
                    busMode: next.busMode,
                    value: next.segDigits[3],
                    decoded: `7-Seg Bank Updated (${next.segDigits.map(b => '0x' + b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`,
                    ac: next.ac
                }
            ];
            break;
        }
        case 'NOP':
        default:
            next = cloneLcdBusState(state);
            next.stepCount += 1;
            break;
    }

    next.pc = state.pc + 1;
    if (next.pc >= program.instructions.length) {
        next.halted = true;
    }
    return next;
}

/**
 * Returns the 2 rows × 16 columns of character codes currently visible on the LCD.
 */
export function getVisibleLcdGrid(state: LcdBusState): [number[], number[]] {
    const row0: number[] = [];
    const row1: number[] = [];
    const shift = state.displayShift % 40;
    for (let col = 0; col < 16; col++) {
        const idx0 = (col + shift) % 40;
        const idx1 = 0x40 + ((col + shift) % 40);
        row0.push(state.ddram[idx0]);
        row1.push(state.twoLines ? state.ddram[idx1] : 0x20);
    }
    return [row0, row1];
}
