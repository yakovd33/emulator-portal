export interface DiagnosticAVR {
    line: number;
    severity: 'error' | 'warning';
    message: string;
}

export interface DecodedInstAVR {
    address: number; // Flash word address
    line: number;
    source: string;
    mnemonic: string;
    operands: string[];
}

export interface ListingEntryAVR {
    address: number;
    line: number;
    source: string;
    kind: 'code' | 'data';
}

export interface AssembleResultAVR {
    ok: boolean;
    startPC: number;
    instructions: Record<number, DecodedInstAVR>;
    flashData: Uint8Array;
    totalWords: number;
    symbols: Record<string, number>;
    lineToAddr: Record<number, number>;
    addrToLine: Record<number, number>;
    listing: ListingEntryAVR[];
    diagnostics: DiagnosticAVR[];
}

export interface SregAVR {
    I: boolean; // Bit 7: Global Interrupt Enable
    T: boolean; // Bit 6: Bit Copy Storage
    H: boolean; // Bit 5: Half Carry
    S: boolean; // Bit 4: Sign (N ^ V)
    V: boolean; // Bit 3: Two's Complement Overflow
    N: boolean; // Bit 2: Negative
    Z: boolean; // Bit 1: Zero
    C: boolean; // Bit 0: Carry
}

export interface CpuStateAVR {
    regs: Uint8Array;   // R0..R31
    io: Uint8Array;     // I/O registers 0x00..0x3F (data space 0x20..0x5F)
    sram: Uint8Array;   // 2KB SRAM (0x0100..0x08FF -> index 0..2047)
    PC: number;         // Flash word address
    SP: number;         // 16-bit Stack Pointer (default 0x08FF)
    sreg: SregAVR;
    halted: boolean;
    cycles: number;
    instructionsExecuted: number;
    lastChangedRegs: number[];
    lastChangedIo: number[];
    lastChangedSram: number[];
}

export interface IsaEntryAVR {
    mnemonic: string;
    syntax: string;
    category: string;
    flags: string;
    cycles: string;
    summary: string;
    example: string;
}

// ATmega328P Standard I/O Addresses (0x00..0x3F for IN/OUT/SBI/CBI)
export const IO_REGS_AVR: Record<string, number> = {
    PINB: 0x03, DDRB: 0x04, PORTB: 0x05,
    PINC: 0x06, DDRC: 0x07, PORTC: 0x08,
    PIND: 0x09, DDRD: 0x0a, PORTD: 0x0b,
    TIFR0: 0x15, TIFR1: 0x16, TIFR2: 0x17,
    GPIOR0: 0x1e,
    TCCR0A: 0x24, TCCR0B: 0x25, TCNT0: 0x26, OCR0A: 0x27, OCR0B: 0x28,
    SPL: 0x3d, SPH: 0x3e, SREG: 0x3f,
    RAMEND: 0x08ff,
    SRAM_START: 0x0100
};

export const PRESETS_AVR: Record<string, { label: string; code: string }> = {
    arduino_blink: {
        label: '1) Arduino D13 Blink & Port Chaser (LDI, OUT, LSL)',
        code: [
            '; 1) Arduino Uno LED Blink (PB5 = D13) & PORTD Chaser (D0..D7)',
            '        .ORG 0x0000',
            '        LDI R16, 0xFF       ; Set all PORTD pins as outputs',
            '        OUT DDRD, R16',
            '        SBI DDRB, 5         ; Set PB5 (Arduino D13 LED) as output',
            '        SBI PORTB, 5        ; Turn D13 LED ON',
            '        LDI R17, 0x01       ; Starting LED bit pattern',
            '        LDI R18, 8          ; 8 shifts',
            'LOOP:   OUT PORTD, R17      ; Drive D0..D7 LEDs',
            '        LSL R17             ; Shift bit left',
            '        DEC R18',
            '        BRNE LOOP',
            '        CBI PORTB, 5        ; Turn D13 LED OFF',
            '        BREAK               ; Halt simulation'
        ].join('\n')
    },
    math_mul: {
        label: '2) 16-Bit Math & Hardware MUL (ADIW, MUL, STS)',
        code: [
            '; 2) Hardware 8x8->16 MUL & 16-bit ADIW with SRAM store',
            '; Computes 15 * 12 = 180 (0x00B4) in R1:R0, then adds 50 to X',
            '        .ORG 0x0000',
            '        LDI R16, 15',
            '        LDI R17, 12',
            '        MUL R16, R17        ; R1:R0 = 180 (0x00B4)',
            '        MOVW R26, R0        ; Copy R1:R0 -> X (R27:R26)',
            '        ADIW R26, 50        ; X = 180 + 50 = 230 (0x00E6)',
            '        STS 0x0100, R26     ; Store low byte (E6) to SRAM 0x0100',
            '        STS 0x0101, R27     ; Store high byte (00) to SRAM 0x0101',
            '        OUT DDRD, R26',
            '        OUT PORTD, R26      ; Show 0xE6 on PORTD LEDs',
            '        BREAK'
        ].join('\n')
    },
    sram_sum: {
        label: '3) SRAM Array Sum via Z Pointer (ST Z+, LD Z+)',
        code: [
            '; 3) Write [10, 20, 30, 40] into SRAM 0x0100..0x0103 and sum them',
            '; Sum = 100 (0x64) stored at SRAM 0x0110',
            '        .ORG 0x0000',
            '        LDI R30, 0x00       ; ZL = 0x00',
            '        LDI R31, 0x01       ; ZH = 0x01 -> Z = 0x0100',
            '        LDI R16, 10',
            '        ST Z+, R16          ; [0x0100] = 10',
            '        LDI R16, 20',
            '        ST Z+, R16          ; [0x0101] = 20',
            '        LDI R16, 30',
            '        ST Z+, R16          ; [0x0102] = 30',
            '        LDI R16, 40',
            '        ST Z+, R16          ; [0x0103] = 40',
            '',
            '        LDI R30, 0x00       ; Reset Z = 0x0100',
            '        LDI R31, 0x01',
            '        LDI R18, 4          ; Count = 4',
            '        CLR R19             ; Sum = 0',
            'SUM_LP: LD R16, Z+          ; Load [Z++]',
            '        ADD R19, R16        ; Sum += R16',
            '        DEC R18',
            '        BRNE SUM_LP',
            '        STS 0x0110, R19     ; Store 0x64 (100) at SRAM 0x0110',
            '        OUT PORTD, R19',
            '        BREAK'
        ].join('\n')
    },
    factorial: {
        label: '4) Factorial via RCALL & Stack (PUSH, POP, MUL)',
        code: [
            '; 4) Compute 5! = 120 (0x78) using RCALL subroutine & Stack',
            '        .ORG 0x0000',
            '        LDI R16, 5          ; N = 5',
            '        RCALL FACT          ; Returns result in R17',
            '        STS 0x0100, R17     ; Save 0x78 (120) in SRAM',
            '        LDI R18, 0xFF',
            '        OUT DDRD, R18',
            '        OUT PORTD, R17      ; Display 0x78 on PORTD',
            '        BREAK',
            '',
            'FACT:   LDI R17, 1          ; Product = 1',
            'F_LOOP: CPI R16, 2',
            '        BRLO F_DONE         ; If N < 2, done',
            '        PUSH R16',
            '        MUL R17, R16        ; R1:R0 = R17 * R16',
            '        MOV R17, R0',
            '        POP R16',
            '        DEC R16',
            '        RJMP F_LOOP',
            'F_DONE: RET'
        ].join('\n')
    },
    timer0: {
        label: '5) Timer0 Counter & Bit Masking (TCCR0B, TCNT0)',
        code: [
            '; 5) Enable Timer0 (clk/1) and watch TCNT0 count up on PORTD',
            '        .ORG 0x0000',
            '        LDI R16, 0xFF',
            '        OUT DDRD, R16       ; PORTD output',
            '        LDI R16, 0x01       ; CS00 = 1 -> Timer0 prescaler = 1',
            '        OUT TCCR0B, R16     ; Start Timer0',
            '        LDI R18, 6          ; Sample 6 times',
            'POLL:   IN R17, TCNT0       ; Read live Timer0 counter',
            '        OUT PORTD, R17      ; Mirror TCNT0 to PORTD LEDs',
            '        DEC R18',
            '        BRNE POLL',
            '        STS 0x0100, R17     ; Save final TCNT0 sample',
            '        BREAK'
        ].join('\n')
    }
};

export const ISA_AVR: IsaEntryAVR[] = [
    { mnemonic: 'LDI', syntax: 'LDI Rd, K', category: 'Data Transfer', flags: 'None', cycles: '1', summary: 'Load 8-bit immediate K into upper working register R16–R31.', example: 'LDI R16, 0x20' },
    { mnemonic: 'MOV / MOVW', syntax: 'MOV Rd, Rr / MOVW Rd, Rr', category: 'Data Transfer', flags: 'None', cycles: '1', summary: 'Copy 8-bit register or 16-bit register pair (even Rd, Rr).', example: 'MOVW R26, R0' },
    { mnemonic: 'IN / OUT', syntax: 'IN Rd, A / OUT A, Rr', category: 'I/O & Ports', flags: 'None', cycles: '1', summary: 'Read/write standard I/O register (DDRB, PORTB, PORTD, TCNT0, etc.).', example: 'OUT PORTB, R16' },
    { mnemonic: 'SBI / CBI', syntax: 'SBI A, b / CBI A, b', category: 'I/O & Ports', flags: 'None', cycles: '2', summary: 'Set or clear a single bit (0–7) in lower I/O register (0x00–0x1F).', example: 'SBI PORTB, 5' },
    { mnemonic: 'LD / ST', syntax: 'LD Rd, X|Y|Z[+/-] / ST X|Y|Z, Rr', category: 'Memory', flags: 'None', cycles: '2', summary: 'Indirect load/store using 16-bit pointer X(R27:R26), Y(R29:R28), or Z(R31:R30).', example: 'LD R16, Z+' },
    { mnemonic: 'LDS / STS', syntax: 'LDS Rd, k / STS k, Rr', category: 'Memory', flags: 'None', cycles: '2', summary: 'Direct load/store from/to 16-bit SRAM address (0x0100–0x08FF).', example: 'STS 0x0100, R16' },
    { mnemonic: 'PUSH / POP', syntax: 'PUSH Rr / POP Rd', category: 'Stack', flags: 'None', cycles: '2', summary: 'Push or pop an 8-bit register onto/from SRAM stack at SP.', example: 'PUSH R16' },
    { mnemonic: 'ADD / ADC', syntax: 'ADD Rd, Rr / ADC Rd, Rr', category: 'Arithmetic', flags: 'H S V N Z C', cycles: '1', summary: 'Add Rr (plus Carry for ADC) to Rd.', example: 'ADD R19, R16' },
    { mnemonic: 'SUB / SUBI', syntax: 'SUB Rd, Rr / SUBI Rd, K', category: 'Arithmetic', flags: 'H S V N Z C', cycles: '1', summary: 'Subtract register or immediate from Rd.', example: 'SUBI R16, 10' },
    { mnemonic: 'ADIW / SBIW', syntax: 'ADIW Rdl, K / SBIW Rdl, K', category: 'Arithmetic', flags: 'S V N Z C', cycles: '2', summary: 'Add/subtract 0..63 to 16-bit pair R24, R26(X), R28(Y), or R30(Z).', example: 'ADIW R26, 50' },
    { mnemonic: 'INC / DEC', syntax: 'INC Rd / DEC Rd', category: 'Arithmetic', flags: 'S V N Z (no C)', cycles: '1', summary: 'Increment or decrement register by 1.', example: 'DEC R18' },
    { mnemonic: 'MUL', syntax: 'MUL Rd, Rr', category: 'Arithmetic', flags: 'C Z', cycles: '2', summary: 'Unsigned 8x8 hardware multiply: R1:R0 = Rd * Rr.', example: 'MUL R16, R17' },
    { mnemonic: 'CP / CPI', syntax: 'CP Rd, Rr / CPI Rd, K', category: 'Arithmetic', flags: 'H S V N Z C', cycles: '1', summary: 'Compare register with register or immediate (computes Rd - op, flags only).', example: 'CPI R16, 2' },
    { mnemonic: 'AND / OR / EOR', syntax: 'AND|OR|EOR Rd, Rr', category: 'Logical', flags: 'S V=0 N Z', cycles: '1', summary: 'Bitwise AND, OR, or XOR into Rd (ANDI/ORI for immediates).', example: 'ANDI R16, 0x0F' },
    { mnemonic: 'LSL / LSR / ROL / ROR', syntax: 'LSL|LSR|ROL|ROR|ASR Rd', category: 'Shift & Rotate', flags: 'S V N Z C', cycles: '1', summary: 'Logical/arithmetic shift or rotate through Carry.', example: 'LSL R17' },
    { mnemonic: 'RJMP / JMP', syntax: 'RJMP label / JMP label', category: 'Branch', flags: 'None', cycles: '2 / 3', summary: 'Unconditional jump to label.', example: 'RJMP LOOP' },
    { mnemonic: 'BRcc', syntax: 'BREQ|BRNE|BRLO|BRSH|BRLT|BRGE label', category: 'Branch', flags: 'None', cycles: '1 / 2', summary: 'Conditional branch based on SREG flags.', example: 'BRNE LOOP' },
    { mnemonic: 'RCALL / RET', syntax: 'RCALL label / RET', category: 'Branch', flags: 'None', cycles: '3 / 4', summary: 'Push PC onto stack and call subroutine / return from subroutine.', example: 'RCALL FACT' },
    { mnemonic: 'NOP / BREAK', syntax: 'NOP / BREAK', category: 'Control', flags: 'None', cycles: '1', summary: 'No operation / halt simulator execution.', example: 'BREAK' }
];

export function packSregAVR(f: SregAVR): number {
    return (
        (f.I ? 0x80 : 0) |
        (f.T ? 0x40 : 0) |
        (f.H ? 0x20 : 0) |
        (f.S ? 0x10 : 0) |
        (f.V ? 0x08 : 0) |
        (f.N ? 0x04 : 0) |
        (f.Z ? 0x02 : 0) |
        (f.C ? 0x01 : 0)
    );
}

export function unpackSregAVR(val: number): SregAVR {
    return {
        I: (val & 0x80) !== 0,
        T: (val & 0x40) !== 0,
        H: (val & 0x20) !== 0,
        S: (val & 0x10) !== 0,
        V: (val & 0x08) !== 0,
        N: (val & 0x04) !== 0,
        Z: (val & 0x02) !== 0,
        C: (val & 0x01) !== 0
    };
}

export function createInitialStateAVR(assembled?: AssembleResultAVR): CpuStateAVR {
    const io = new Uint8Array(64);
    io[0x3d] = 0xff; // SPL
    io[0x3e] = 0x08; // SPH (RAMEND = 0x08FF)
    return {
        regs: new Uint8Array(32),
        io,
        sram: new Uint8Array(2048),
        PC: assembled ? assembled.startPC : 0,
        SP: 0x08ff,
        sreg: { I: false, T: false, H: false, S: false, V: false, N: false, Z: false, C: false },
        halted: false,
        cycles: 0,
        instructionsExecuted: 0,
        lastChangedRegs: [],
        lastChangedIo: [],
        lastChangedSram: []
    };
}

export function cloneStateAVR(s: CpuStateAVR): CpuStateAVR {
    return {
        ...s,
        regs: new Uint8Array(s.regs),
        io: new Uint8Array(s.io),
        sram: new Uint8Array(s.sram),
        sreg: { ...s.sreg },
        lastChangedRegs: [...s.lastChangedRegs],
        lastChangedIo: [...s.lastChangedIo],
        lastChangedSram: [...s.lastChangedSram]
    };
}

const VALID_MNEMONICS_AVR = new Set([
    'LDI', 'MOV', 'MOVW', 'LD', 'LDD', 'ST', 'STD', 'LDS', 'STS', 'LPM', 'IN', 'OUT', 'PUSH', 'POP', 'SWAP',
    'ADD', 'ADC', 'ADIW', 'SUB', 'SUBI', 'SBC', 'SBCI', 'SBIW', 'INC', 'DEC', 'NEG', 'MUL', 'MULS', 'CP', 'CPC', 'CPI', 'TST', 'CLR', 'SER',
    'AND', 'ANDI', 'OR', 'ORI', 'EOR', 'COM', 'LSL', 'LSR', 'ROL', 'ROR', 'ASR',
    'SBI', 'CBI', 'SBR', 'CBR', 'BST', 'BLD', 'SEC', 'CLC', 'SEN', 'CLN', 'SEZ', 'CLZ', 'SEI', 'CLI', 'SES', 'CLS', 'SEV', 'CLV', 'SET', 'CLT', 'SEH', 'CLH',
    'RJMP', 'JMP', 'IJMP', 'RCALL', 'CALL', 'RET', 'RETI',
    'BREQ', 'BRNE', 'BRCS', 'BRLO', 'BRCC', 'BRSH', 'BRMI', 'BRPL', 'BRGE', 'BRLT', 'BRVS', 'BRVC', 'BRHS', 'BRHC', 'BRTS', 'BRTC', 'BRIE', 'BRID',
    'CPSE', 'SBRC', 'SBRS', 'SBIC', 'SBIS',
    'NOP', 'BREAK', 'SLEEP', 'WDR'
]);

function stripComment(line: string): string {
    const idx = line.indexOf(';');
    return idx === -1 ? line : line.slice(0, idx);
}

function parseRegNum(tok: string, regAliases: Record<string, number>): number | null {
    const u = tok.trim().toUpperCase();
    if (u in regAliases) return regAliases[u];
    if (u === 'XL') return 26;
    if (u === 'XH') return 27;
    if (u === 'YL') return 28;
    if (u === 'YH') return 29;
    if (u === 'ZL') return 30;
    if (u === 'ZH') return 31;
    const m = u.match(/^R(\d+)$/);
    if (m) {
        const n = parseInt(m[1], 10);
        if (n >= 0 && n <= 31) return n;
    }
    return null;
}

function parseExprAVR(tok: string, symbols: Record<string, number>, currentPc: number): number | null {
    const raw = tok.trim();
    if (!raw) return null;
    const upper = raw.toUpperCase();

    if (upper === 'PC' || upper === '$') return currentPc;

    const fnMatch = raw.match(/^(LOW|HIGH)\s*\((.+)\)$/i);
    if (fnMatch) {
        const inner = parseExprAVR(fnMatch[2], symbols, currentPc);
        if (inner === null) return null;
        return fnMatch[1].toUpperCase() === 'LOW' ? (inner & 0xff) : ((inner >> 8) & 0xff);
    }

    // Binary + / -
    const addSub = raw.match(/^(.+?)\s*([+-])\s*([^+-]+)$/);
    if (addSub && !/^[+-]/.test(raw)) {
        const l = parseExprAVR(addSub[1], symbols, currentPc);
        const r = parseExprAVR(addSub[3], symbols, currentPc);
        if (l !== null && r !== null) return addSub[2] === '+' ? l + r : l - r;
    }

    if (raw.length === 3 && raw[0] === "'" && raw[2] === "'") return raw.charCodeAt(1);
    if (upper in symbols) return symbols[upper];
    if (upper in IO_REGS_AVR) return IO_REGS_AVR[upper];
    if (/^[+-]?0X[0-9A-F]+$/.test(upper)) return parseInt(upper, 16);
    if (/^[+-]?\$[0-9A-F]+$/.test(upper)) return parseInt(upper.replace('$', ''), 16);
    if (/^[+-]?0B[01]+$/.test(upper)) return parseInt(upper.replace(/^([+-]?)0B/, '$1'), 2);
    if (/^[+-]?[0-9][0-9A-F]*H$/.test(upper)) return parseInt(upper.slice(0, -1), 16);
    if (/^[+-]?\d+$/.test(upper)) return parseInt(upper, 10);
    return null;
}

interface ParsedLineAVR {
    lineNum: number;
    raw: string;
    label: string | null;
    mnemonic: string | null;
    operands: string[];
}

function parseSourceAVR(source: string): ParsedLineAVR[] {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const out: ParsedLineAVR[] = [];
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const clean = stripComment(lines[i]).trim();
        if (!clean) continue;

        let rest = clean;
        let label: string | null = null;
        const colon = rest.indexOf(':');
        if (colon !== -1) {
            const cand = rest.slice(0, colon).trim();
            if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(cand)) {
                label = cand.toUpperCase();
                rest = rest.slice(colon + 1).trim();
            }
        }
        if (!rest) {
            out.push({ lineNum, raw: lines[i], label, mnemonic: null, operands: [] });
            continue;
        }
        const sp = rest.search(/\s/);
        const mn = (sp === -1 ? rest : rest.slice(0, sp)).toUpperCase();
        const opStr = sp === -1 ? '' : rest.slice(sp + 1).trim();
        const operands = opStr ? opStr.split(',').map(s => s.trim()).filter(Boolean) : [];
        out.push({ lineNum, raw: lines[i], label, mnemonic: mn, operands });
    }
    return out;
}

export function assembleAVR(source: string): AssembleResultAVR {
    const parsed = parseSourceAVR(source);
    const diagnostics: DiagnosticAVR[] = [];
    const symbols: Record<string, number> = { ...IO_REGS_AVR };
    const regAliases: Record<string, number> = {};
    const instructions: Record<number, DecodedInstAVR> = {};
    const flashData = new Uint8Array(4096);
    const lineToAddr: Record<number, number> = {};
    const addrToLine: Record<number, number> = {};
    const listing: ListingEntryAVR[] = [];

    // Pass 1: symbols, .EQU, .DEF, and PCs
    let pc = 0;
    let startPC: number | null = null;

    for (const item of parsed) {
        if (item.mnemonic === '.ORG' || item.mnemonic === 'ORG') {
            const v = parseExprAVR(item.operands[0] ?? '', symbols, pc);
            if (v === null || v < 0) diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid .ORG address "${item.operands[0] ?? ''}".` });
            else pc = v;
            continue;
        }
        if (item.mnemonic === '.EQU' || item.mnemonic === 'EQU') {
            const m = (item.operands[0] ?? '').match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
            if (!m) diagnostics.push({ line: item.lineNum, severity: 'error', message: 'Use .EQU NAME = VALUE syntax.' });
            else {
                const v = parseExprAVR(m[2], symbols, pc);
                if (v === null) diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid .EQU value "${m[2]}".` });
                else symbols[m[1].toUpperCase()] = v;
            }
            continue;
        }
        if (item.mnemonic === '.DEF') {
            const m = (item.operands[0] ?? '').match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(R\d+)$/i);
            if (!m) diagnostics.push({ line: item.lineNum, severity: 'error', message: 'Use .DEF alias = R16 syntax.' });
            else {
                const r = parseRegNum(m[2], regAliases);
                if (r === null) diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid register "${m[2]}".` });
                else regAliases[m[1].toUpperCase()] = r;
            }
            continue;
        }
        if (item.mnemonic === '.CSEG' || item.mnemonic === '.DSEG' || item.mnemonic === '.INCLUDE') continue;

        if (item.label) {
            symbols[item.label] = pc;
        }
        if (!item.mnemonic) continue;

        if (item.mnemonic === '.DB' || item.mnemonic === 'DB') {
            pc += Math.ceil(item.operands.length / 2);
            continue;
        }
        if (item.mnemonic === '.DW' || item.mnemonic === 'DW') {
            pc += item.operands.length;
            continue;
        }

        if (!VALID_MNEMONICS_AVR.has(item.mnemonic)) {
            diagnostics.push({ line: item.lineNum, severity: 'error', message: `Unknown AVR instruction "${item.mnemonic}".` });
            continue;
        }
        if (startPC === null) startPC = pc;
        pc += (item.mnemonic === 'JMP' || item.mnemonic === 'CALL' || item.mnemonic === 'LDS' || item.mnemonic === 'STS') ? 2 : 1;
    }

    // Pass 2: build instruction table
    pc = 0;
    let totalWords = 0;
    for (const item of parsed) {
        if (item.mnemonic === '.ORG' || item.mnemonic === 'ORG') {
            const v = parseExprAVR(item.operands[0] ?? '', symbols, pc);
            if (v !== null && v >= 0) pc = v;
            continue;
        }
        if (item.mnemonic === '.EQU' || item.mnemonic === 'EQU' || item.mnemonic === '.DEF' ||
            item.mnemonic === '.CSEG' || item.mnemonic === '.DSEG' || item.mnemonic === '.INCLUDE') continue;
        if (!item.mnemonic) continue;

        if (item.mnemonic === '.DB' || item.mnemonic === 'DB') {
            let byteAddr = pc * 2;
            for (const op of item.operands) {
                const v = parseExprAVR(op, symbols, pc);
                if (v !== null && byteAddr < flashData.length) flashData[byteAddr++] = v & 0xff;
            }
            const words = Math.ceil(item.operands.length / 2);
            listing.push({ address: pc, line: item.lineNum, source: item.raw.trim(), kind: 'data' });
            pc += words;
            totalWords += words;
            continue;
        }
        if (item.mnemonic === '.DW' || item.mnemonic === 'DW') {
            let byteAddr = pc * 2;
            for (const op of item.operands) {
                const v = parseExprAVR(op, symbols, pc);
                if (v !== null && byteAddr + 1 < flashData.length) {
                    flashData[byteAddr++] = v & 0xff;
                    flashData[byteAddr++] = (v >> 8) & 0xff;
                }
            }
            listing.push({ address: pc, line: item.lineNum, source: item.raw.trim(), kind: 'data' });
            pc += item.operands.length;
            totalWords += item.operands.length;
            continue;
        }

        if (!VALID_MNEMONICS_AVR.has(item.mnemonic)) continue;

        // Substitute register aliases in operands
        const resolvedOps = item.operands.map(op => {
            const u = op.trim().toUpperCase();
            return u in regAliases ? `R${regAliases[u]}` : op;
        });

        const words = (item.mnemonic === 'JMP' || item.mnemonic === 'CALL' || item.mnemonic === 'LDS' || item.mnemonic === 'STS') ? 2 : 1;
        instructions[pc] = {
            address: pc,
            line: item.lineNum,
            source: item.raw.trim(),
            mnemonic: item.mnemonic,
            operands: resolvedOps
        };
        lineToAddr[item.lineNum] = pc;
        addrToLine[pc] = item.lineNum;
        listing.push({ address: pc, line: item.lineNum, source: item.raw.trim(), kind: 'code' });
        pc += words;
        totalWords += words;
    }

    return {
        ok: diagnostics.every(d => d.severity !== 'error'),
        startPC: startPC ?? 0,
        instructions,
        flashData,
        totalWords,
        symbols,
        lineToAddr,
        addrToLine,
        listing,
        diagnostics
    };
}

export function stepAVR(state: CpuStateAVR, prog: AssembleResultAVR): CpuStateAVR {
    const s = cloneStateAVR(state);
    s.lastChangedRegs = [];
    s.lastChangedIo = [];
    s.lastChangedSram = [];

    if (s.halted) return s;

    const inst = prog.instructions[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    const instWords = (inst.mnemonic === 'JMP' || inst.mnemonic === 'CALL' || inst.mnemonic === 'LDS' || inst.mnemonic === 'STS') ? 2 : 1;
    const nextPC = s.PC + instWords;
    s.PC = nextPC;

    const markReg = (r: number) => {
        if (!s.lastChangedRegs.includes(r)) s.lastChangedRegs.push(r);
    };
    const setReg = (r: number, v: number) => {
        s.regs[r & 31] = v & 0xff;
        markReg(r & 31);
    };

    const readData = (addr: number): number => {
        const a = addr & 0xffff;
        if (a < 0x20) return s.regs[a];
        if (a < 0x60) {
            const ioAddr = a - 0x20;
            if (ioAddr === 0x3f) return packSregAVR(s.sreg);
            if (ioAddr === 0x3d) return s.SP & 0xff;
            if (ioAddr === 0x3e) return (s.SP >> 8) & 0xff;
            return s.io[ioAddr];
        }
        if (a >= 0x0100 && a < 0x0900) return s.sram[a - 0x0100];
        return 0;
    };

    const writeData = (addr: number, val: number) => {
        const a = addr & 0xffff;
        const v = val & 0xff;
        if (a < 0x20) {
            setReg(a, v);
        } else if (a < 0x60) {
            const ioAddr = a - 0x20;
            if (ioAddr === 0x3f) s.sreg = unpackSregAVR(v);
            else if (ioAddr === 0x3d) s.SP = (s.SP & 0xff00) | v;
            else if (ioAddr === 0x3e) s.SP = (s.SP & 0x00ff) | (v << 8);
            s.io[ioAddr] = v;
            // Mirror output bits to PINx when DDRx bits are set
            if (ioAddr === 0x05) s.io[0x03] = (s.io[0x03] & ~s.io[0x04]) | (v & s.io[0x04]);
            if (ioAddr === 0x08) s.io[0x06] = (s.io[0x06] & ~s.io[0x07]) | (v & s.io[0x07]);
            if (ioAddr === 0x0b) s.io[0x09] = (s.io[0x09] & ~s.io[0x0a]) | (v & s.io[0x0a]);
            if (!s.lastChangedIo.includes(ioAddr)) s.lastChangedIo.push(ioAddr);
        } else if (a >= 0x0100 && a < 0x0900) {
            const idx = a - 0x0100;
            s.sram[idx] = v;
            if (!s.lastChangedSram.includes(idx)) s.lastChangedSram.push(idx);
        }
    };

    const push8 = (val: number) => {
        writeData(s.SP, val & 0xff);
        s.SP = (s.SP - 1) & 0xffff;
        s.io[0x3d] = s.SP & 0xff;
        s.io[0x3e] = (s.SP >> 8) & 0xff;
    };

    const pop8 = () => {
        s.SP = (s.SP + 1) & 0xffff;
        s.io[0x3d] = s.SP & 0xff;
        s.io[0x3e] = (s.SP >> 8) & 0xff;
        return readData(s.SP);
    };

    const getPtr = (p: 'X' | 'Y' | 'Z') => {
        const lo = p === 'X' ? 26 : p === 'Y' ? 28 : 30;
        return (s.regs[lo + 1] << 8) | s.regs[lo];
    };
    const setPtr = (p: 'X' | 'Y' | 'Z', val: number) => {
        const lo = p === 'X' ? 26 : p === 'Y' ? 28 : 30;
        setReg(lo, val & 0xff);
        setReg(lo + 1, (val >> 8) & 0xff);
    };

    const resolvePtrOp = (expr: string): { addr: number; postInc?: 'X' | 'Y' | 'Z' } | null => {
        const u = expr.trim().toUpperCase();
        if (u === 'X' || u === 'Y' || u === 'Z') return { addr: getPtr(u) };
        if (u === 'X+' || u === 'Y+' || u === 'Z+') {
            const p = u[0] as 'X' | 'Y' | 'Z';
            return { addr: getPtr(p), postInc: p };
        }
        if (u === '-X' || u === '-Y' || u === '-Z') {
            const p = u[1] as 'X' | 'Y' | 'Z';
            const next = (getPtr(p) - 1) & 0xffff;
            setPtr(p, next);
            return { addr: next };
        }
        const disp = u.match(/^([YZ])\s*\+\s*(\d+|0X[0-9A-F]+)$/);
        if (disp) {
            const p = disp[1] as 'Y' | 'Z';
            const q = parseExprAVR(disp[2], prog.symbols, inst.address) ?? 0;
            return { addr: (getPtr(p) + q) & 0xffff };
        }
        return null;
    };

    const updateZN = (res: number) => {
        const b = res & 0xff;
        s.sreg.Z = b === 0;
        s.sreg.N = (b & 0x80) !== 0;
        s.sreg.S = s.sreg.N !== s.sreg.V;
    };

    const add8 = (rd: number, rr: number, carry: number) => {
        const full = rd + rr + carry;
        const r = full & 0xff;
        s.sreg.H = (((rd & 0x0f) + (rr & 0x0f) + carry) & 0x10) !== 0;
        s.sreg.C = full > 0xff;
        s.sreg.V = (((rd & rr & ~r) | (~rd & ~rr & r)) & 0x80) !== 0;
        updateZN(r);
        return r;
    };

    const sub8 = (rd: number, rr: number, borrow: number, keepZ = false) => {
        const full = rd - rr - borrow;
        const r = full & 0xff;
        s.sreg.H = ((rd & 0x0f) - (rr & 0x0f) - borrow) < 0;
        s.sreg.C = full < 0;
        s.sreg.V = (((rd & ~rr & ~r) | (~rd & rr & r)) & 0x80) !== 0;
        s.sreg.N = (r & 0x80) !== 0;
        s.sreg.Z = keepZ ? (r === 0 && s.sreg.Z) : (r === 0);
        s.sreg.S = s.sreg.N !== s.sreg.V;
        return r;
    };

    const mn = inst.mnemonic;
    const ops = inst.operands;
    const reg = (idx: number) => parseRegNum(ops[idx] ?? '', {}) ?? 0;
    const imm = (idx: number) => parseExprAVR(ops[idx] ?? '', prog.symbols, inst.address) ?? 0;
    let cycles = 1;

    switch (mn) {
        case 'NOP': break;
        case 'BREAK':
        case 'SLEEP':
            s.halted = true;
            break;
        case 'WDR': break;
        case 'LDI': setReg(reg(0), imm(1)); break;
        case 'MOV': setReg(reg(0), s.regs[reg(1)]); break;
        case 'MOVW': {
            const d = reg(0) & 30;
            const r = reg(1) & 30;
            setReg(d, s.regs[r]);
            setReg(d + 1, s.regs[r + 1]);
            break;
        }
        case 'IN': setReg(reg(0), readData(0x20 + (imm(1) & 0x3f))); break;
        case 'OUT': writeData(0x20 + (imm(0) & 0x3f), s.regs[reg(1)]); break;
        case 'SBI': {
            const a = 0x20 + (imm(0) & 0x1f);
            const b = imm(1) & 7;
            writeData(a, readData(a) | (1 << b));
            cycles = 2;
            break;
        }
        case 'CBI': {
            const a = 0x20 + (imm(0) & 0x1f);
            const b = imm(1) & 7;
            writeData(a, readData(a) & ~(1 << b));
            cycles = 2;
            break;
        }
        case 'LD':
        case 'LDD': {
            const ptr = resolvePtrOp(ops[1] ?? '');
            if (ptr) {
                setReg(reg(0), readData(ptr.addr));
                if (ptr.postInc) setPtr(ptr.postInc, (ptr.addr + 1) & 0xffff);
            }
            cycles = 2;
            break;
        }
        case 'ST':
        case 'STD': {
            const ptr = resolvePtrOp(ops[0] ?? '');
            if (ptr) {
                writeData(ptr.addr, s.regs[reg(1)]);
                if (ptr.postInc) setPtr(ptr.postInc, (ptr.addr + 1) & 0xffff);
            }
            cycles = 2;
            break;
        }
        case 'LDS': setReg(reg(0), readData(imm(1))); cycles = 2; break;
        case 'STS': writeData(imm(0), s.regs[reg(1)]); cycles = 2; break;
        case 'LPM': {
            const z = getPtr('Z');
            const dst = ops.length > 0 ? reg(0) : 0;
            setReg(dst, prog.flashData[z % prog.flashData.length]);
            if ((ops[1] ?? '').toUpperCase() === 'Z+') setPtr('Z', (z + 1) & 0xffff);
            cycles = 3;
            break;
        }
        case 'PUSH': push8(s.regs[reg(0)]); cycles = 2; break;
        case 'POP': setReg(reg(0), pop8()); cycles = 2; break;
        case 'SWAP': {
            const r = reg(0);
            const v = s.regs[r];
            setReg(r, ((v & 0x0f) << 4) | ((v & 0xf0) >> 4));
            break;
        }
        case 'ADD': { const d = reg(0); setReg(d, add8(s.regs[d], s.regs[reg(1)], 0)); break; }
        case 'ADC': { const d = reg(0); setReg(d, add8(s.regs[d], s.regs[reg(1)], s.sreg.C ? 1 : 0)); break; }
        case 'SUB': { const d = reg(0); setReg(d, sub8(s.regs[d], s.regs[reg(1)], 0)); break; }
        case 'SUBI': { const d = reg(0); setReg(d, sub8(s.regs[d], imm(1) & 0xff, 0)); break; }
        case 'SBC': { const d = reg(0); setReg(d, sub8(s.regs[d], s.regs[reg(1)], s.sreg.C ? 1 : 0, true)); break; }
        case 'SBCI': { const d = reg(0); setReg(d, sub8(s.regs[d], imm(1) & 0xff, s.sreg.C ? 1 : 0, true)); break; }
        case 'ADIW': {
            const d = reg(0) & 30;
            const k = imm(1) & 0x3f;
            const old = (s.regs[d + 1] << 8) | s.regs[d];
            const res = (old + k) & 0xffff;
            s.sreg.C = (old + k) > 0xffff;
            s.sreg.V = ((~old & res) & 0x8000) !== 0;
            s.sreg.N = (res & 0x8000) !== 0;
            s.sreg.Z = res === 0;
            s.sreg.S = s.sreg.N !== s.sreg.V;
            setReg(d, res & 0xff);
            setReg(d + 1, (res >> 8) & 0xff);
            cycles = 2;
            break;
        }
        case 'SBIW': {
            const d = reg(0) & 30;
            const k = imm(1) & 0x3f;
            const old = (s.regs[d + 1] << 8) | s.regs[d];
            const res = (old - k) & 0xffff;
            s.sreg.C = (old - k) < 0;
            s.sreg.V = ((old & ~res) & 0x8000) !== 0;
            s.sreg.N = (res & 0x8000) !== 0;
            s.sreg.Z = res === 0;
            s.sreg.S = s.sreg.N !== s.sreg.V;
            setReg(d, res & 0xff);
            setReg(d + 1, (res >> 8) & 0xff);
            cycles = 2;
            break;
        }
        case 'INC': {
            const d = reg(0);
            const old = s.regs[d];
            const r = (old + 1) & 0xff;
            s.sreg.V = old === 0x7f;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'DEC': {
            const d = reg(0);
            const old = s.regs[d];
            const r = (old - 1) & 0xff;
            s.sreg.V = old === 0x80;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'NEG': { const d = reg(0); setReg(d, sub8(0, s.regs[d], 0)); break; }
        case 'MUL': {
            const prod = s.regs[reg(0)] * s.regs[reg(1)];
            setReg(0, prod & 0xff);
            setReg(1, (prod >> 8) & 0xff);
            s.sreg.C = (prod & 0x8000) !== 0;
            s.sreg.Z = prod === 0;
            cycles = 2;
            break;
        }
        case 'MULS': {
            const a = (s.regs[reg(0)] << 24) >> 24;
            const b = (s.regs[reg(1)] << 24) >> 24;
            const prod = (a * b) & 0xffff;
            setReg(0, prod & 0xff);
            setReg(1, (prod >> 8) & 0xff);
            s.sreg.C = (prod & 0x8000) !== 0;
            s.sreg.Z = prod === 0;
            cycles = 2;
            break;
        }
        case 'CP': sub8(s.regs[reg(0)], s.regs[reg(1)], 0); break;
        case 'CPC': sub8(s.regs[reg(0)], s.regs[reg(1)], s.sreg.C ? 1 : 0, true); break;
        case 'CPI': sub8(s.regs[reg(0)], imm(1) & 0xff, 0); break;
        case 'TST': { const v = s.regs[reg(0)]; s.sreg.V = false; updateZN(v); break; }
        case 'CLR': { const d = reg(0); setReg(d, 0); s.sreg.V = false; updateZN(0); break; }
        case 'SER': { setReg(reg(0), 0xff); break; }
        case 'AND': { const d = reg(0); const r = s.regs[d] & s.regs[reg(1)]; s.sreg.V = false; updateZN(r); setReg(d, r); break; }
        case 'ANDI':
        case 'CBR': {
            const d = reg(0);
            const mask = mn === 'CBR' ? (~imm(1) & 0xff) : (imm(1) & 0xff);
            const r = s.regs[d] & mask;
            s.sreg.V = false;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'OR': { const d = reg(0); const r = s.regs[d] | s.regs[reg(1)]; s.sreg.V = false; updateZN(r); setReg(d, r); break; }
        case 'ORI':
        case 'SBR': {
            const d = reg(0);
            const r = s.regs[d] | (imm(1) & 0xff);
            s.sreg.V = false;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'EOR': { const d = reg(0); const r = s.regs[d] ^ s.regs[reg(1)]; s.sreg.V = false; updateZN(r); setReg(d, r); break; }
        case 'COM': {
            const d = reg(0);
            const r = (~s.regs[d]) & 0xff;
            s.sreg.C = true;
            s.sreg.V = false;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'LSL': {
            const d = reg(0);
            const v = s.regs[d];
            s.sreg.C = (v & 0x80) !== 0;
            const r = (v << 1) & 0xff;
            s.sreg.N = (r & 0x80) !== 0;
            s.sreg.V = s.sreg.N !== s.sreg.C;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'LSR': {
            const d = reg(0);
            const v = s.regs[d];
            s.sreg.C = (v & 1) !== 0;
            const r = v >>> 1;
            s.sreg.N = false;
            s.sreg.V = s.sreg.C;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'ASR': {
            const d = reg(0);
            const v = s.regs[d];
            s.sreg.C = (v & 1) !== 0;
            const r = (v >>> 1) | (v & 0x80);
            s.sreg.N = (r & 0x80) !== 0;
            s.sreg.V = s.sreg.N !== s.sreg.C;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'ROL': {
            const d = reg(0);
            const v = s.regs[d];
            const oldC = s.sreg.C ? 1 : 0;
            s.sreg.C = (v & 0x80) !== 0;
            const r = ((v << 1) | oldC) & 0xff;
            s.sreg.N = (r & 0x80) !== 0;
            s.sreg.V = s.sreg.N !== s.sreg.C;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'ROR': {
            const d = reg(0);
            const v = s.regs[d];
            const oldC = s.sreg.C ? 0x80 : 0;
            s.sreg.C = (v & 1) !== 0;
            const r = (v >>> 1) | oldC;
            s.sreg.N = (r & 0x80) !== 0;
            s.sreg.V = s.sreg.N !== s.sreg.C;
            updateZN(r);
            setReg(d, r);
            break;
        }
        case 'BST': s.sreg.T = ((s.regs[reg(0)] >> (imm(1) & 7)) & 1) !== 0; break;
        case 'BLD': {
            const d = reg(0);
            const b = imm(1) & 7;
            setReg(d, s.sreg.T ? (s.regs[d] | (1 << b)) : (s.regs[d] & ~(1 << b)));
            break;
        }
        case 'SEC': s.sreg.C = true; break;
        case 'CLC': s.sreg.C = false; break;
        case 'SEN': s.sreg.N = true; break;
        case 'CLN': s.sreg.N = false; break;
        case 'SEZ': s.sreg.Z = true; break;
        case 'CLZ': s.sreg.Z = false; break;
        case 'SEI': s.sreg.I = true; break;
        case 'CLI': s.sreg.I = false; break;
        case 'SES': s.sreg.S = true; break;
        case 'CLS': s.sreg.S = false; break;
        case 'SEV': s.sreg.V = true; break;
        case 'CLV': s.sreg.V = false; break;
        case 'SET': s.sreg.T = true; break;
        case 'CLT': s.sreg.T = false; break;
        case 'SEH': s.sreg.H = true; break;
        case 'CLH': s.sreg.H = false; break;
        case 'RJMP':
        case 'JMP':
            s.PC = imm(0);
            cycles = mn === 'JMP' ? 3 : 2;
            break;
        case 'IJMP':
            s.PC = getPtr('Z');
            cycles = 2;
            break;
        case 'RCALL':
        case 'CALL':
            push8(s.PC & 0xff);
            push8((s.PC >> 8) & 0xff);
            s.PC = imm(0);
            cycles = mn === 'CALL' ? 4 : 3;
            break;
        case 'RET':
        case 'RETI': {
            const hi = pop8();
            const lo = pop8();
            s.PC = (hi << 8) | lo;
            if (mn === 'RETI') s.sreg.I = true;
            cycles = 4;
            break;
        }
        case 'CPSE': {
            if (s.regs[reg(0)] === s.regs[reg(1)]) {
                const skipInst = prog.instructions[s.PC];
                const skipW = skipInst && ['JMP', 'CALL', 'LDS', 'STS'].includes(skipInst.mnemonic) ? 2 : 1;
                s.PC += skipW;
                cycles = 2;
            }
            break;
        }
        case 'SBRC':
        case 'SBRS': {
            const bit = (s.regs[reg(0)] >> (imm(1) & 7)) & 1;
            if ((mn === 'SBRC' && bit === 0) || (mn === 'SBRS' && bit === 1)) {
                const skipInst = prog.instructions[s.PC];
                const skipW = skipInst && ['JMP', 'CALL', 'LDS', 'STS'].includes(skipInst.mnemonic) ? 2 : 1;
                s.PC += skipW;
                cycles = 2;
            }
            break;
        }
        case 'SBIC':
        case 'SBIS': {
            const bit = (readData(0x20 + (imm(0) & 0x1f)) >> (imm(1) & 7)) & 1;
            if ((mn === 'SBIC' && bit === 0) || (mn === 'SBIS' && bit === 1)) {
                const skipInst = prog.instructions[s.PC];
                const skipW = skipInst && ['JMP', 'CALL', 'LDS', 'STS'].includes(skipInst.mnemonic) ? 2 : 1;
                s.PC += skipW;
                cycles = 2;
            }
            break;
        }
        default: {
            // Conditional branches
            const f = s.sreg;
            let take = false;
            if (mn === 'BREQ') take = f.Z;
            else if (mn === 'BRNE') take = !f.Z;
            else if (mn === 'BRCS' || mn === 'BRLO') take = f.C;
            else if (mn === 'BRCC' || mn === 'BRSH') take = !f.C;
            else if (mn === 'BRMI') take = f.N;
            else if (mn === 'BRPL') take = !f.N;
            else if (mn === 'BRGE') take = !f.S;
            else if (mn === 'BRLT') take = f.S;
            else if (mn === 'BRVS') take = f.V;
            else if (mn === 'BRVC') take = !f.V;
            else if (mn === 'BRHS') take = f.H;
            else if (mn === 'BRHC') take = !f.H;
            else if (mn === 'BRTS') take = f.T;
            else if (mn === 'BRTC') take = !f.T;
            else if (mn === 'BRIE') take = f.I;
            else if (mn === 'BRID') take = !f.I;
            if (take) {
                s.PC = imm(0);
                cycles = 2;
            }
            break;
        }
    }

    // Advance Timer0 if prescaler (TCCR0B bits 2..0) is non-zero
    const cs0 = s.io[0x25] & 0x07;
    if (cs0 !== 0) {
        const div = cs0 === 1 ? 1 : cs0 === 2 ? 8 : cs0 === 3 ? 64 : cs0 === 4 ? 256 : 1024;
        const prevTick = Math.floor(s.cycles / div);
        const nextTick = Math.floor((s.cycles + cycles) / div);
        const delta = nextTick - prevTick;
        if (delta > 0) {
            const sum = s.io[0x26] + delta;
            if (sum > 0xff) s.io[0x15] |= 0x01; // TOV0 overflow flag
            s.io[0x26] = sum & 0xff;
            if (!s.lastChangedIo.includes(0x26)) s.lastChangedIo.push(0x26);
        }
    }

    s.cycles += cycles;
    s.instructionsExecuted += 1;
    return s;
}
