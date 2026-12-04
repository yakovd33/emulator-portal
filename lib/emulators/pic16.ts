export interface Pic16Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Pic16Instruction {
    addr: number;
    line: number;
    op: string;
    f?: number;     // 7-bit file register address (0x00..0x7F)
    d?: 0 | 1;      // 0 = W, 1 = F
    b?: number;     // 3-bit bit index (0..7)
    k?: number;     // 8-bit literal or 11-bit target address
    raw: string;
}

export interface AssembledPic16 {
    ok: boolean;
    instructions: Pic16Instruction[];
    addrToInst: Record<number, Pic16Instruction>;
    addrToLine: Record<number, number>;
    diagnostics: Pic16Diagnostic[];
    labels: Record<string, number>;
}

export interface Pic16Flags {
    IRP: boolean;
    RP1: boolean;
    RP0: boolean;
    TO: boolean;
    PD: boolean;
    Z: boolean;
    DC: boolean;
    C: boolean;
}

export interface Pic16State {
    W: number;                  // 8-bit Working register
    PC: number;                 // 13-bit Program Counter (0x000..0x3FF)
    ram: Uint8Array;            // 256 bytes covering Bank 0 (0x00..0x7F) and Bank 1 (0x80..0xFF)
    eeprom: Uint8Array;         // 64 bytes data EEPROM
    stack: number[];            // 8-level hardware return stack
    portAIn: number;            // External input latch for PORTA (5-bit)
    portBIn: number;            // External input latch for PORTB (8-bit)
    cycles: number;
    halted: boolean;
    sleepMode: boolean;
    eeWriteSeq: number;         // Tracks 0x55 -> 0xAA unlock sequence
    lastChangedRegs: string[];
    lastChangedMem: number[];
    program: AssembledPic16;
}

// PIC16F84A SFR Addresses (7-bit offsets)
export const PIC_SFR = {
    INDF: 0x00,
    TMR0: 0x01,
    PCL: 0x02,
    STATUS: 0x03,
    FSR: 0x04,
    PORTA: 0x05,
    PORTB: 0x06,
    EEDATA: 0x08,
    EEADR: 0x09,
    PCLATH: 0x0a,
    INTCON: 0x0b,
    // Bank 1 aliases (same 7-bit offsets, accessed when STATUS.RP0 = 1)
    OPTION_REG: 0x01,
    TRISA: 0x05,
    TRISB: 0x06,
    EECON1: 0x08,
    EECON2: 0x09
} as const;

const BUILTIN_SYMBOLS: Record<string, number> = {
    INDF: 0x00,
    TMR0: 0x01,
    OPTION_REG: 0x01,
    OPTION: 0x01,
    PCL: 0x02,
    STATUS: 0x03,
    FSR: 0x04,
    PORTA: 0x05,
    TRISA: 0x05,
    PORTB: 0x06,
    TRISB: 0x06,
    EEDATA: 0x08,
    EECON1: 0x08,
    EEADR: 0x09,
    EECON2: 0x09,
    PCLATH: 0x0a,
    INTCON: 0x0b,
    // STATUS bits
    C: 0,
    DC: 1,
    Z: 2,
    PD: 3,
    TO: 4,
    RP0: 5,
    RP1: 6,
    IRP: 7,
    // EECON1 bits
    RD: 0,
    WR: 1,
    WREN: 2,
    WRERR: 3,
    EEIF: 4,
    // Destination constants
    W: 0,
    F: 1
};

export const ISA_PIC16 = [
    { mnemonic: 'MOVLW k', desc: 'Move 8-bit literal k into WREG.', flags: 'None' },
    { mnemonic: 'MOVWF f', desc: 'Move WREG into file register f.', flags: 'None' },
    { mnemonic: 'MOVF f, d', desc: 'Move file register f to W (d=0) or f (d=1). Sets Z.', flags: 'Z' },
    { mnemonic: 'CLRF f / CLRW', desc: 'Clear file register f or WREG to 0x00.', flags: 'Z' },
    { mnemonic: 'ADDLW k / ADDWF f, d', desc: 'Add WREG with literal k or file register f.', flags: 'C, DC, Z' },
    { mnemonic: 'SUBLW k / SUBWF f, d', desc: 'Subtract WREG from k or f (C=1 means no borrow).', flags: 'C, DC, Z' },
    { mnemonic: 'ANDLW / IORLW / XORLW', desc: 'Bitwise AND, OR, XOR of WREG with literal k.', flags: 'Z' },
    { mnemonic: 'ANDWF / IORWF / XORWF', desc: 'Bitwise AND, OR, XOR of WREG with file register f.', flags: 'Z' },
    { mnemonic: 'INCF / DECF f, d', desc: 'Increment or decrement file register f.', flags: 'Z' },
    { mnemonic: 'INCFSZ / DECFSZ f, d', desc: 'Increment/decrement f; skip next instruction if result is 0.', flags: 'None' },
    { mnemonic: 'COMF / SWAPF f, d', desc: 'Bitwise complement or swap upper/lower nibbles of f.', flags: 'Z (COMF)' },
    { mnemonic: 'RLF / RRF f, d', desc: 'Rotate file register f left or right through Carry flag.', flags: 'C' },
    { mnemonic: 'BCF / BSF f, b', desc: 'Clear or set bit b (0..7) of file register f.', flags: 'None' },
    { mnemonic: 'BTFSC / BTFSS f, b', desc: 'Bit test f, skip next instruction if bit b is Clear / Set.', flags: 'None' },
    { mnemonic: 'GOTO k / CALL k', desc: 'Unconditional jump or push PC+1 to 8-level stack and call.', flags: 'None' },
    { mnemonic: 'RETURN / RETLW k', desc: 'Pop 8-level stack into PC (RETLW also loads k into W).', flags: 'None' },
    { mnemonic: 'NOP / SLEEP / CLRWDT', desc: 'No operation, enter sleep halt, or clear watchdog timer.', flags: 'TO, PD' }
];

export const PRESETS_PIC16: Record<string, { label: string; code: string }> = {
    portb_counter: {
        label: 'PORTB Binary Counter',
        code: [
            '; Configure PORTB as outputs (Bank 1 -> TRISB = 0x00)',
            'ORG 0x000',
            'BSF   STATUS, RP0   ; Select Bank 1',
            'CLRF  TRISB         ; All PORTB pins output',
            'BCF   STATUS, RP0   ; Back to Bank 0',
            'CLRF  PORTB         ; Clear PORTB',
            'MOVLW 0x08          ; Loop 8 times',
            'MOVWF 0x0C          ; Counter in GPR 0x0C',
            'LOOP:',
            'INCF  PORTB, F      ; Increment PORTB LEDs',
            'DECFSZ 0x0C, F      ; Decrement counter, skip if 0',
            'GOTO  LOOP',
            'SLEEP               ; Halt simulation'
        ].join('\n')
    },
    lookup_table: {
        label: 'RETLW Lookup Table (7-Seg)',
        code: [
            '; Classic PIC16 computed GOTO + RETLW lookup table',
            'ORG 0x000',
            'BSF   STATUS, RP0',
            'CLRF  TRISB',
            'BCF   STATUS, RP0',
            'MOVLW 0x04          ; Lookup digit 4',
            'CALL  SEG_TABLE     ; W returns 0x66 (7-seg for "4")',
            'MOVWF PORTB         ; Display on PORTB',
            'MOVWF 0x0D          ; Save result in GPR 0x0D',
            'SLEEP',
            '',
            'SEG_TABLE:',
            'ADDWF PCL, F        ; Computed jump',
            'RETLW 0x3F          ; 0',
            'RETLW 0x06          ; 1',
            'RETLW 0x5B          ; 2',
            'RETLW 0x4F          ; 3',
            'RETLW 0x66          ; 4',
            'RETLW 0x6D          ; 5'
        ].join('\n')
    },
    indirect_fsr: {
        label: 'FSR/INDF Indirect RAM Fill',
        code: [
            '; Fill GPR 0x10..0x15 with 0xA0..0xA5 using FSR/INDF',
            'ORG 0x000',
            'MOVLW 0x10',
            'MOVWF FSR           ; Point FSR to 0x10',
            'MOVLW 0xA0',
            'MOVWF 0x0C          ; Value seed',
            'MOVLW 0x06',
            'MOVWF 0x0D          ; Count = 6',
            'FILL:',
            'MOVF  0x0C, W',
            'MOVWF INDF          ; Store at [FSR]',
            'INCF  FSR, F',
            'INCF  0x0C, F',
            'DECFSZ 0x0D, F',
            'GOTO  FILL',
            'SLEEP'
        ].join('\n')
    },
    eeprom_rw: {
        label: 'Data EEPROM Write & Read',
        code: [
            '; Write 0x5A to EEPROM[0x02] and read it back into W',
            'ORG 0x000',
            'MOVLW 0x02',
            'MOVWF EEADR         ; Target EEPROM address 0x02',
            'MOVLW 0x5A',
            'MOVWF EEDATA        ; Data byte 0x5A',
            'BSF   STATUS, RP0   ; Bank 1',
            'BSF   EECON1, WREN  ; Enable EEPROM write',
            'MOVLW 0x55',
            'MOVWF EECON2        ; Unlock step 1',
            'MOVLW 0xAA',
            'MOVWF EECON2        ; Unlock step 2',
            'BSF   EECON1, WR    ; Trigger write',
            'BCF   STATUS, RP0   ; Bank 0',
            'CLRF  EEDATA        ; Clear EEDATA to prove read',
            'BSF   STATUS, RP0   ; Bank 1',
            'BSF   EECON1, RD    ; Trigger read',
            'BCF   STATUS, RP0   ; Bank 0',
            'MOVF  EEDATA, W     ; W = 0x5A',
            'MOVWF PORTB         ; Show on PORTB',
            'SLEEP'
        ].join('\n')
    },
    rotate_chaser: {
        label: 'RLF Carry-Bit LED Chaser',
        code: [
            '; Rotate bit left through Carry across PORTB',
            'ORG 0x000',
            'BSF   STATUS, RP0',
            'CLRF  TRISB',
            'BCF   STATUS, RP0',
            'BCF   STATUS, C',
            'MOVLW 0x01',
            'MOVWF PORTB',
            'MOVLW 0x07',
            'MOVWF 0x0C',
            'SHIFT:',
            'RLF   PORTB, F',
            'DECFSZ 0x0C, F',
            'GOTO  SHIFT',
            'SLEEP'
        ].join('\n')
    }
};

function parsePicNumber(raw: string, symbols: Record<string, number>, currentPc: number): number | null {
    const s = raw.trim();
    if (!s) return null;

    // Support simple $ +/- N relative PC expressions (e.g. $-1, $+2)
    const relMatch = s.match(/^\$\s*([+-])\s*(.+)$/);
    if (relMatch) {
        const rhs = parsePicNumber(relMatch[2], symbols, currentPc);
        if (rhs === null) return null;
        return relMatch[1] === '+' ? currentPc + rhs : currentPc - rhs;
    }
    if (s === '$') return currentPc;

    const up = s.toUpperCase();
    if (up in symbols) return symbols[up];
    if (up in BUILTIN_SYMBOLS) return BUILTIN_SYMBOLS[up];

    // Binary B'0101' or 0b0101
    const bQuote = s.match(/^B'([01]+)'$/i);
    if (bQuote) return parseInt(bQuote[1], 2);
    if (/^0b[01]+$/i.test(s)) return parseInt(s.slice(2), 2);

    // Decimal D'123' or .123
    const dQuote = s.match(/^D'(\d+)'$/i);
    if (dQuote) return parseInt(dQuote[1], 10);
    if (/^\.\d+$/.test(s)) return parseInt(s.slice(1), 10);

    // Hex 0x1F, H'1F', 1FH
    const hQuote = s.match(/^H'([0-9a-f]+)'$/i);
    if (hQuote) return parseInt(hQuote[1], 16);
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
    if (/^[0-9][0-9a-f]*h$/i.test(s)) return parseInt(s.slice(0, -1), 16);

    // Character 'A'
    const cQuote = s.match(/^'(.)'$/);
    if (cQuote) return cQuote[1].charCodeAt(0);

    // Plain decimal
    if (/^\d+$/.test(s)) return parseInt(s, 10);

    return null;
}

const ZERO_ARG_OPS = new Set(['NOP', 'CLRW', 'RETURN', 'RETFIE', 'SLEEP', 'CLRWDT']);
const FILE_ONLY_OPS = new Set(['MOVWF', 'CLRF']);
const FILE_DEST_OPS = new Set([
    'ADDWF', 'ANDWF', 'COMF', 'DECF', 'DECFSZ', 'INCF', 'INCFSZ',
    'IORWF', 'MOVF', 'RLF', 'RRF', 'SUBWF', 'SWAPF', 'XORWF'
]);
const BIT_OPS = new Set(['BCF', 'BSF', 'BTFSC', 'BTFSS']);
const LITERAL_OPS = new Set(['ADDLW', 'ANDLW', 'IORLW', 'MOVLW', 'RETLW', 'SUBLW', 'XORLW']);
const BRANCH_OPS = new Set(['GOTO', 'CALL']);

export function assemblePic16(source: string): AssembledPic16 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Pic16Diagnostic[] = [];
    const symbols: Record<string, number> = {};
    const labels: Record<string, number> = {};

    interface RawItem {
        line: number;
        addr: number;
        op: string;
        args: string[];
        raw: string;
    }
    const items: RawItem[] = [];
    let pc = 0;

    // Pass 1: Collect labels, EQU symbols, and assign PC addresses
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].trim();
        if (!noComment) continue;

        // EQU directive: NAME EQU VALUE
        const equMatch = noComment.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+EQU\s+(.+)$/i);
        if (equMatch) {
            const val = parsePicNumber(equMatch[2], symbols, pc);
            if (val === null) {
                diagnostics.push({ line: lineNum, message: `Invalid EQU value "${equMatch[2]}"`, severity: 'error' });
            } else {
                symbols[equMatch[1].toUpperCase()] = val;
            }
            continue;
        }

        let rest = noComment;
        const lblMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
        if (lblMatch) {
            const name = lblMatch[1].toUpperCase();
            labels[name] = pc;
            symbols[name] = pc;
            rest = lblMatch[2].trim();
            if (!rest) continue;
        }

        const m = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/);
        if (!m) {
            diagnostics.push({ line: lineNum, message: `Syntax error: ${rest}`, severity: 'error' });
            continue;
        }

        const op = m[1].toUpperCase();
        const argText = (m[2] ?? '').trim();

        if (op === 'ORG') {
            const val = parsePicNumber(argText, symbols, pc);
            if (val === null || val < 0 || val > 0x3ff) {
                diagnostics.push({ line: lineNum, message: `Invalid ORG address "${argText}" (0x000..0x3FF)`, severity: 'error' });
            } else {
                pc = val;
            }
            continue;
        }
        if (op === 'END' || op === 'LIST' || op === 'PROCESSOR' || op === '#INCLUDE') {
            continue;
        }

        const args = argText ? argText.split(',').map(a => a.trim()).filter(Boolean) : [];
        items.push({ line: lineNum, addr: pc, op, args, raw: rest });
        pc = (pc + 1) & 0x3ff;
    }

    // Pass 2: Resolve operands and validate instructions
    const instructions: Pic16Instruction[] = [];
    const addrToInst: Record<number, Pic16Instruction> = {};
    const addrToLine: Record<number, number> = {};

    for (const item of items) {
        const { line, addr, op, args, raw } = item;
        let inst: Pic16Instruction | null = null;

        if (ZERO_ARG_OPS.has(op)) {
            if (args.length !== 0) {
                diagnostics.push({ line, message: `${op} takes no operands`, severity: 'error' });
            } else {
                inst = { addr, line, op, raw };
            }
        } else if (FILE_ONLY_OPS.has(op)) {
            if (args.length !== 1) {
                diagnostics.push({ line, message: `${op} expects 1 file register operand`, severity: 'error' });
            } else {
                const f = parsePicNumber(args[0], symbols, addr);
                if (f === null) {
                    diagnostics.push({ line, message: `Unknown file register "${args[0]}"`, severity: 'error' });
                } else {
                    inst = { addr, line, op, f: f & 0x7f, raw };
                }
            }
        } else if (FILE_DEST_OPS.has(op)) {
            if (args.length < 1 || args.length > 2) {
                diagnostics.push({ line, message: `${op} expects f, d (d = W/0 or F/1)`, severity: 'error' });
            } else {
                const f = parsePicNumber(args[0], symbols, addr);
                const d = args.length === 2 ? parsePicNumber(args[1], symbols, addr) : 1;
                if (f === null) {
                    diagnostics.push({ line, message: `Unknown file register "${args[0]}"`, severity: 'error' });
                } else if (d !== 0 && d !== 1) {
                    diagnostics.push({ line, message: `Destination must be W (0) or F (1), got "${args[1]}"`, severity: 'error' });
                } else {
                    inst = { addr, line, op, f: f & 0x7f, d: d as 0 | 1, raw };
                }
            }
        } else if (BIT_OPS.has(op)) {
            if (args.length !== 2) {
                diagnostics.push({ line, message: `${op} expects f, b (bit 0..7)`, severity: 'error' });
            } else {
                const f = parsePicNumber(args[0], symbols, addr);
                const b = parsePicNumber(args[1], symbols, addr);
                if (f === null) {
                    diagnostics.push({ line, message: `Unknown file register "${args[0]}"`, severity: 'error' });
                } else if (b === null || b < 0 || b > 7) {
                    diagnostics.push({ line, message: `Bit index must be 0..7, got "${args[1]}"`, severity: 'error' });
                } else {
                    inst = { addr, line, op, f: f & 0x7f, b, raw };
                }
            }
        } else if (LITERAL_OPS.has(op)) {
            if (args.length !== 1) {
                diagnostics.push({ line, message: `${op} expects 1 literal operand`, severity: 'error' });
            } else {
                const k = parsePicNumber(args[0], symbols, addr);
                if (k === null) {
                    diagnostics.push({ line, message: `Invalid literal "${args[0]}"`, severity: 'error' });
                } else {
                    inst = { addr, line, op, k: k & 0xff, raw };
                }
            }
        } else if (BRANCH_OPS.has(op)) {
            if (args.length !== 1) {
                diagnostics.push({ line, message: `${op} expects 1 target label or address`, severity: 'error' });
            } else {
                const k = parsePicNumber(args[0], symbols, addr);
                if (k === null) {
                    diagnostics.push({ line, message: `Undefined target "${args[0]}"`, severity: 'error' });
                } else {
                    inst = { addr, line, op, k: k & 0x3ff, raw };
                }
            }
        } else {
            diagnostics.push({ line, message: `Unknown PIC16F84A instruction "${op}"`, severity: 'error' });
        }

        if (inst) {
            instructions.push(inst);
            addrToInst[addr] = inst;
            addrToLine[addr] = line;
        }
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        addrToLine,
        diagnostics,
        labels
    };
}

export function unpackPic16Status(statusByte: number): Pic16Flags {
    return {
        IRP: Boolean(statusByte & 0x80),
        RP1: Boolean(statusByte & 0x40),
        RP0: Boolean(statusByte & 0x20),
        TO: Boolean(statusByte & 0x10),
        PD: Boolean(statusByte & 0x08),
        Z: Boolean(statusByte & 0x04),
        DC: Boolean(statusByte & 0x02),
        C: Boolean(statusByte & 0x01)
    };
}

export function createInitialPic16State(program: AssembledPic16): Pic16State {
    const ram = new Uint8Array(256);
    // Reset defaults on PIC16F84A
    ram[0x03] = 0x18; // STATUS: TO=1, PD=1
    ram[0x83] = 0x18;
    ram[0x81] = 0xff; // OPTION_REG
    ram[0x85] = 0x1f; // TRISA: all 5 pins inputs
    ram[0x86] = 0xff; // TRISB: all 8 pins inputs
    const eeprom = new Uint8Array(64);
    eeprom.fill(0xff);

    const startAddr = program.instructions[0]?.addr ?? 0;
    return {
        W: 0,
        PC: startAddr,
        ram,
        eeprom,
        stack: [],
        portAIn: 0,
        portBIn: 0,
        cycles: 0,
        halted: false,
        sleepMode: false,
        eeWriteSeq: 0,
        lastChangedRegs: [],
        lastChangedMem: [],
        program
    };
}

export function clonePic16State(s: Pic16State): Pic16State {
    return {
        ...s,
        ram: new Uint8Array(s.ram),
        eeprom: new Uint8Array(s.eeprom),
        stack: s.stack.slice(),
        lastChangedRegs: [],
        lastChangedMem: []
    };
}

// Shared/mirrored registers across Bank 0 and Bank 1 on PIC16F84A
function isMirroredReg(f7: number): boolean {
    return f7 === 0x00 || f7 === 0x02 || f7 === 0x03 || f7 === 0x04 || f7 === 0x0a || f7 === 0x0b || f7 >= 0x0c;
}

function resolveAddr(state: Pic16State, f7: number): number {
    const f = f7 & 0x7f;
    if (f === 0x00) {
        // INDF: indirect via FSR
        const fsr = state.ram[0x04] & 0x7f;
        if (fsr === 0x00) return 0x00;
        const bankBit = (state.ram[0x04] & 0x80) ? 0x80 : 0x00;
        return isMirroredReg(fsr) ? fsr : (bankBit | fsr);
    }
    const rp0 = (state.ram[0x03] & 0x20) ? 0x80 : 0x00;
    return isMirroredReg(f) ? f : (rp0 | f);
}

export function readPicFile(state: Pic16State, f7: number): number {
    const f = f7 & 0x7f;
    if (f === 0x00 && (state.ram[0x04] & 0x7f) === 0x00) return 0x00;
    const addr = resolveAddr(state, f);
    if (addr === 0x02) return state.PC & 0xff;
    if (addr === 0x05) {
        const trisa = state.ram[0x85] & 0x1f;
        return ((state.ram[0x05] & ~trisa) | (state.portAIn & trisa)) & 0x1f;
    }
    if (addr === 0x06) {
        const trisb = state.ram[0x86] & 0xff;
        return ((state.ram[0x06] & ~trisb) | (state.portBIn & trisb)) & 0xff;
    }
    return state.ram[addr] & 0xff;
}

export function writePicFile(state: Pic16State, f7: number, val: number) {
    const v = val & 0xff;
    const f = f7 & 0x7f;
    if (f === 0x00 && (state.ram[0x04] & 0x7f) === 0x00) return; // INDF when FSR=0 is no-op
    const addr = resolveAddr(state, f);

    // EECON2 unlock sequence (Bank 1, 0x89)
    if (addr === 0x89) {
        if (v === 0x55) state.eeWriteSeq = 1;
        else if (v === 0xaa && state.eeWriteSeq === 1) state.eeWriteSeq = 2;
        else state.eeWriteSeq = 0;
        return;
    }

    // EECON1 (Bank 1, 0x88) triggers EEPROM Read/Write
    if (addr === 0x88) {
        const eeAddr = state.ram[0x09] & 0x3f;
        let nextVal = v & 0x1f;
        if (nextVal & 0x01) {
            // RD bit set: read EEPROM into EEDATA and auto-clear RD
            state.ram[0x08] = state.eeprom[eeAddr];
            state.lastChangedMem.push(0x08);
            nextVal &= ~0x01;
        }
        if ((nextVal & 0x02) && (nextVal & 0x04) && state.eeWriteSeq === 2) {
            // WR + WREN + unlock sequence: write EEDATA to EEPROM
            state.eeprom[eeAddr] = state.ram[0x08];
            nextVal = (nextVal & ~0x02) | 0x10; // Clear WR, set EEIF
            state.eeWriteSeq = 0;
        }
        state.ram[0x88] = nextVal;
        state.lastChangedMem.push(0x88);
        return;
    }

    if (addr === 0x02) {
        // Writing PCL updates PC using PCLATH<4:0>
        const pclath = state.ram[0x0a] & 0x1f;
        state.PC = ((pclath << 8) | v) & 0x3ff;
        state.ram[0x02] = state.PC & 0xff;
        state.ram[0x82] = state.PC & 0xff;
        state.lastChangedRegs.push('PC');
        return;
    }

    if (addr === 0x05) {
        state.ram[0x05] = v & 0x1f;
        state.lastChangedRegs.push('PORTA');
        state.lastChangedMem.push(0x05);
        return;
    }
    if (addr === 0x06) {
        state.ram[0x06] = v;
        state.lastChangedRegs.push('PORTB');
        state.lastChangedMem.push(0x06);
        return;
    }

    state.ram[addr] = v;
    state.lastChangedMem.push(addr);
    if (isMirroredReg(addr & 0x7f)) {
        state.ram[(addr & 0x7f) | 0x80] = v;
        state.ram[addr & 0x7f] = v;
    }
    if ((addr & 0x7f) === 0x03) state.lastChangedRegs.push('STATUS');
    if ((addr & 0x7f) === 0x04) state.lastChangedRegs.push('FSR');
}

function setStatusBit(state: Pic16State, bitMask: number, set: boolean) {
    const cur = state.ram[0x03];
    const next = set ? (cur | bitMask) : (cur & ~bitMask);
    state.ram[0x03] = next;
    state.ram[0x83] = next;
}

export function stepPic16(prev: Pic16State): Pic16State {
    if (prev.halted) return prev;
    const s = clonePic16State(prev);
    const inst = s.program.addrToInst[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    const nextPc = (s.PC + 1) & 0x3ff;
    s.PC = nextPc;
    s.ram[0x02] = nextPc & 0xff;
    s.ram[0x82] = nextPc & 0xff;
    s.cycles += 1;

    // Increment TMR0 gently in timer mode
    s.ram[0x01] = (s.ram[0x01] + 1) & 0xff;

    const writeDest = (val: number) => {
        const res = val & 0xff;
        if (inst.d === 0) {
            s.W = res;
            s.lastChangedRegs.push('W');
        } else {
            writePicFile(s, inst.f ?? 0, res);
        }
    };

    const setZ = (val: number) => setStatusBit(s, 0x04, (val & 0xff) === 0);

    switch (inst.op) {
        case 'NOP':
            break;
        case 'CLRWDT':
            setStatusBit(s, 0x10, true); // TO=1
            setStatusBit(s, 0x08, true); // PD=1
            break;
        case 'SLEEP':
            setStatusBit(s, 0x10, true);
            setStatusBit(s, 0x08, false);
            s.sleepMode = true;
            s.halted = true;
            break;
        case 'MOVLW':
            s.W = (inst.k ?? 0) & 0xff;
            s.lastChangedRegs.push('W');
            break;
        case 'MOVWF':
            writePicFile(s, inst.f ?? 0, s.W);
            break;
        case 'MOVF': {
            const v = readPicFile(s, inst.f ?? 0);
            writeDest(v);
            setZ(v);
            break;
        }
        case 'CLRW':
            s.W = 0;
            s.lastChangedRegs.push('W');
            setZ(0);
            break;
        case 'CLRF':
            writePicFile(s, inst.f ?? 0, 0);
            setZ(0);
            break;
        case 'ADDLW': {
            const k = (inst.k ?? 0) & 0xff;
            const sum = s.W + k;
            setStatusBit(s, 0x01, sum > 0xff);
            setStatusBit(s, 0x02, ((s.W & 0x0f) + (k & 0x0f)) > 0x0f);
            s.W = sum & 0xff;
            setZ(s.W);
            s.lastChangedRegs.push('W', 'STATUS');
            break;
        }
        case 'ADDWF': {
            const fv = readPicFile(s, inst.f ?? 0);
            const sum = s.W + fv;
            setStatusBit(s, 0x01, sum > 0xff);
            setStatusBit(s, 0x02, ((s.W & 0x0f) + (fv & 0x0f)) > 0x0f);
            writeDest(sum);
            setZ(sum);
            s.lastChangedRegs.push('STATUS');
            break;
        }
        case 'SUBLW': {
            const k = (inst.k ?? 0) & 0xff;
            const diff = k - s.W;
            setStatusBit(s, 0x01, diff >= 0); // PIC carry = NOT borrow
            setStatusBit(s, 0x02, (k & 0x0f) - (s.W & 0x0f) >= 0);
            s.W = diff & 0xff;
            setZ(s.W);
            s.lastChangedRegs.push('W', 'STATUS');
            break;
        }
        case 'SUBWF': {
            const fv = readPicFile(s, inst.f ?? 0);
            const diff = fv - s.W;
            setStatusBit(s, 0x01, diff >= 0);
            setStatusBit(s, 0x02, (fv & 0x0f) - (s.W & 0x0f) >= 0);
            writeDest(diff);
            setZ(diff);
            s.lastChangedRegs.push('STATUS');
            break;
        }
        case 'ANDLW':
            s.W = (s.W & (inst.k ?? 0)) & 0xff;
            setZ(s.W);
            s.lastChangedRegs.push('W', 'STATUS');
            break;
        case 'ANDWF': {
            const r = (s.W & readPicFile(s, inst.f ?? 0)) & 0xff;
            writeDest(r);
            setZ(r);
            break;
        }
        case 'IORLW':
            s.W = (s.W | (inst.k ?? 0)) & 0xff;
            setZ(s.W);
            s.lastChangedRegs.push('W', 'STATUS');
            break;
        case 'IORWF': {
            const r = (s.W | readPicFile(s, inst.f ?? 0)) & 0xff;
            writeDest(r);
            setZ(r);
            break;
        }
        case 'XORLW':
            s.W = (s.W ^ (inst.k ?? 0)) & 0xff;
            setZ(s.W);
            s.lastChangedRegs.push('W', 'STATUS');
            break;
        case 'XORWF': {
            const r = (s.W ^ readPicFile(s, inst.f ?? 0)) & 0xff;
            writeDest(r);
            setZ(r);
            break;
        }
        case 'COMF': {
            const r = (~readPicFile(s, inst.f ?? 0)) & 0xff;
            writeDest(r);
            setZ(r);
            break;
        }
        case 'SWAPF': {
            const fv = readPicFile(s, inst.f ?? 0);
            const r = ((fv & 0x0f) << 4) | ((fv >> 4) & 0x0f);
            writeDest(r);
            break;
        }
        case 'INCF': {
            const r = (readPicFile(s, inst.f ?? 0) + 1) & 0xff;
            writeDest(r);
            setZ(r);
            break;
        }
        case 'DECF': {
            const r = (readPicFile(s, inst.f ?? 0) - 1) & 0xff;
            writeDest(r);
            setZ(r);
            break;
        }
        case 'INCFSZ': {
            const r = (readPicFile(s, inst.f ?? 0) + 1) & 0xff;
            writeDest(r);
            if (r === 0) {
                s.PC = (s.PC + 1) & 0x3ff;
                s.cycles += 1;
            }
            break;
        }
        case 'DECFSZ': {
            const r = (readPicFile(s, inst.f ?? 0) - 1) & 0xff;
            writeDest(r);
            if (r === 0) {
                s.PC = (s.PC + 1) & 0x3ff;
                s.cycles += 1;
            }
            break;
        }
        case 'RLF': {
            const fv = readPicFile(s, inst.f ?? 0);
            const oldC = s.ram[0x03] & 0x01;
            setStatusBit(s, 0x01, Boolean(fv & 0x80));
            writeDest(((fv << 1) | oldC) & 0xff);
            s.lastChangedRegs.push('STATUS');
            break;
        }
        case 'RRF': {
            const fv = readPicFile(s, inst.f ?? 0);
            const oldC = s.ram[0x03] & 0x01;
            setStatusBit(s, 0x01, Boolean(fv & 0x01));
            writeDest(((fv >> 1) | (oldC << 7)) & 0xff);
            s.lastChangedRegs.push('STATUS');
            break;
        }
        case 'BCF': {
            const fv = readPicFile(s, inst.f ?? 0);
            writePicFile(s, inst.f ?? 0, fv & ~(1 << (inst.b ?? 0)));
            break;
        }
        case 'BSF': {
            const fv = readPicFile(s, inst.f ?? 0);
            writePicFile(s, inst.f ?? 0, fv | (1 << (inst.b ?? 0)));
            break;
        }
        case 'BTFSC': {
            const fv = readPicFile(s, inst.f ?? 0);
            if (((fv >> (inst.b ?? 0)) & 1) === 0) {
                s.PC = (s.PC + 1) & 0x3ff;
                s.cycles += 1;
            }
            break;
        }
        case 'BTFSS': {
            const fv = readPicFile(s, inst.f ?? 0);
            if (((fv >> (inst.b ?? 0)) & 1) === 1) {
                s.PC = (s.PC + 1) & 0x3ff;
                s.cycles += 1;
            }
            break;
        }
        case 'GOTO':
            s.PC = (inst.k ?? 0) & 0x3ff;
            s.cycles += 1;
            s.lastChangedRegs.push('PC');
            break;
        case 'CALL':
            s.stack = [...s.stack.slice(-7), s.PC]; // 8-level circular hardware stack
            s.PC = (inst.k ?? 0) & 0x3ff;
            s.cycles += 1;
            s.lastChangedRegs.push('PC', 'STACK');
            break;
        case 'RETURN':
        case 'RETFIE':
            if (inst.op === 'RETFIE') {
                s.ram[0x0b] |= 0x80; // Set GIE
            }
            s.PC = s.stack.length > 0 ? (s.stack.pop()! & 0x3ff) : 0;
            s.cycles += 1;
            s.lastChangedRegs.push('PC', 'STACK');
            break;
        case 'RETLW':
            s.W = (inst.k ?? 0) & 0xff;
            s.PC = s.stack.length > 0 ? (s.stack.pop()! & 0x3ff) : 0;
            s.cycles += 1;
            s.lastChangedRegs.push('W', 'PC', 'STACK');
            break;
    }

    s.ram[0x02] = s.PC & 0xff;
    s.ram[0x82] = s.PC & 0xff;
    return s;
}
