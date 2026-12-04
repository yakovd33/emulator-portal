export interface Diagnostic8085 {
    line: number;
    severity: 'error' | 'warning';
    message: string;
}

export interface ListingEntry8085 {
    address: number;
    bytes: number[];
    line: number;
    source: string;
}

export interface AssembleResult8085 {
    ok: boolean;
    memory: Uint8Array;
    startAddress: number;
    totalBytes: number;
    symbols: Record<string, number>;
    lineToAddr: Record<number, number>;
    addrToLine: Record<number, number>;
    listing: ListingEntry8085[];
    diagnostics: Diagnostic8085[];
}

export interface Flags8085 {
    S: boolean;  // Bit 7: Sign
    Z: boolean;  // Bit 6: Zero
    AC: boolean; // Bit 4: Auxiliary Carry
    P: boolean;  // Bit 2: Parity (1 = even)
    CY: boolean; // Bit 0: Carry
}

export interface CpuState8085 {
    A: number;
    B: number;
    C: number;
    D: number;
    E: number;
    H: number;
    L: number;
    SP: number;
    PC: number;
    flags: Flags8085;
    memory: Uint8Array;
    ports: Uint8Array;
    inte: boolean;
    imask: number;
    halted: boolean;
    cycles: number;
    instructions: number;
    lastChangedRegs: string[];
    lastChangedMem: number[];
    lastChangedPorts: number[];
}

export interface IsaEntry {
    mnemonic: string;
    syntax: string;
    category: string;
    flags: string;
    cycles: string;
    summary: string;
    example: string;
}

export const PRESETS_8085: Record<string, { label: string; code: string }> = {
    add16: {
        label: '1) 16-Bit Addition (LXI, DAD, SHLD)',
        code: [
            '; 1) 16-Bit Addition using DAD & SHLD',
            '; Computes 1234H + 0F88H = 21BCH and stores at 2050H',
            '        ORG 0000H',
            '        LXI H, 1234H      ; HL = 1234H',
            '        LXI D, 0F88H      ; DE = 0F88H',
            '        DAD D             ; HL = HL + DE (21BCH)',
            '        SHLD 2050H        ; [2050H]=BCH, [2051H]=21H',
            '        MOV A, L          ; Output low byte to Port 00H',
            '        OUT 00H',
            '        MOV A, H          ; Output high byte to Port 01H',
            '        OUT 01H',
            '        HLT',
            '        END'
        ].join('\n')
    },
    array_sum: {
        label: '2) Sum Array in Memory (LXI, MOV, INX, DCR)',
        code: [
            '; 2) Sum of 5 Bytes in Memory (2000H..2004H)',
            '; Sums [10H, 20H, 15H, 05H, 30H] = 7AH -> stored at 2010H',
            '        ORG 0000H',
            '        LXI H, 2000H      ; Point HL to array start',
            '        MVI C, 05H        ; Counter = 5 elements',
            '        XRA A             ; Clear Accumulator (A = 00H)',
            'LOOP:   ADD M             ; A = A + Memory[HL]',
            '        INX H             ; Next byte',
            '        DCR C             ; Decrement counter',
            '        JNZ LOOP          ; Repeat while C != 0',
            '        STA 2010H         ; Store sum (7AH) at 2010H',
            '        OUT 00H           ; Show sum on Port 00H LEDs',
            '        HLT',
            '',
            '        ORG 2000H',
            '        DB 10H, 20H, 15H, 05H, 30H',
            '        END'
        ].join('\n')
    },
    bubble_sort: {
        label: '3) Bubble Sort in RAM (CMP, JC, MOV, JNZ)',
        code: [
            '; 3) Ascending Bubble Sort at 2000H..2003H',
            '; Sorts [42H, 15H, 38H, 09H] -> [09H, 15H, 38H, 42H]',
            '        ORG 0000H',
            '        MVI B, 03H        ; Outer pass count = N - 1',
            'OUTER:  LXI H, 2000H      ; Start of array',
            '        MVI C, 03H        ; Inner comparisons = N - 1',
            'INNER:  MOV A, M          ; A = arr[i]',
            '        INX H             ; Point to arr[i+1]',
            '        CMP M             ; Compare A with arr[i+1]',
            '        JC NOSWAP         ; If A < arr[i+1], already sorted',
            '        JZ NOSWAP         ; If equal, no swap',
            '        MOV D, M          ; D = arr[i+1]',
            '        MOV M, A          ; arr[i+1] = A',
            '        DCX H             ; Back to arr[i]',
            '        MOV M, D          ; arr[i] = D',
            '        INX H             ; Restore pointer to arr[i+1]',
            'NOSWAP: DCR C',
            '        JNZ INNER',
            '        DCR B',
            '        JNZ OUTER',
            '        LDA 2000H         ; Smallest byte -> Port 00H',
            '        OUT 00H',
            '        HLT',
            '',
            '        ORG 2000H',
            '        DB 42H, 15H, 38H, 09H',
            '        END'
        ].join('\n')
    },
    factorial: {
        label: '4) Factorial via Subroutine & Stack (CALL, PUSH, POP)',
        code: [
            '; 4) Compute 5! = 120 (78H) using a MUL subroutine',
            '        ORG 0000H',
            '        LXI SP, 20FFH     ; Initialize stack at 20FFH',
            '        MVI B, 05H        ; N = 5',
            '        MVI A, 01H        ; Running product = 1',
            'FLOOP:  MOV C, B          ; Multiplier = B',
            '        CALL MUL8         ; A = A * C',
            '        DCR B             ; B = B - 1',
            '        JNZ FLOOP         ; Loop while B > 0',
            '        STA 2050H         ; Save 78H (120) at 2050H',
            '        OUT 00H           ; Display on Port 00H',
            '        HLT',
            '',
            '; Subroutine MUL8: Computes A = A * C (preserves B, D)',
            'MUL8:   PUSH B',
            '        PUSH D',
            '        MOV D, A          ; Multiplicand',
            '        XRA A             ; Result = 0',
            'MLOOP:  ADD D             ; Result += D',
            '        DCR C',
            '        JNZ MLOOP',
            '        POP D',
            '        POP B',
            '        RET',
            '        END'
        ].join('\n')
    },
    led_chaser: {
        label: '5) Port LED Bit Chaser (MVI, RLC, OUT)',
        code: [
            '; 5) LED Bit Chaser on Port 00H & Complement on Port 01H',
            '        ORG 0000H',
            '        MVI A, 01H        ; Start with bit 0 HIGH',
            '        MVI B, 08H        ; Rotate 8 steps',
            'CHASE:  OUT 00H           ; Write pattern to Port 00H',
            '        CMA               ; Invert bits',
            '        OUT 01H           ; Write inverted to Port 01H',
            '        CMA               ; Restore original bits',
            '        RLC               ; Rotate Left',
            '        DCR B',
            '        JNZ CHASE',
            '        HLT',
            '        END'
        ].join('\n')
    }
};

export const ISA_8085: IsaEntry[] = [
    { mnemonic: 'MOV', syntax: 'MOV dst, src', category: 'Data Transfer', flags: 'None', cycles: '4–7 T', summary: 'Copy 8-bit value between registers A,B,C,D,E,H,L or memory M ([HL]).', example: 'MOV A, B ; MOV M, A' },
    { mnemonic: 'MVI', syntax: 'MVI dst, d8', category: 'Data Transfer', flags: 'None', cycles: '7–10 T', summary: 'Move immediate 8-bit data into register or memory M.', example: 'MVI A, 42H' },
    { mnemonic: 'LXI', syntax: 'LXI rp, d16', category: 'Data Transfer', flags: 'None', cycles: '10 T', summary: 'Load 16-bit immediate into register pair B(BC), D(DE), H(HL), or SP.', example: 'LXI H, 2000H' },
    { mnemonic: 'LDA / STA', syntax: 'LDA addr / STA addr', category: 'Data Transfer', flags: 'None', cycles: '13 T', summary: 'Load A from direct 16-bit memory address, or store A to address.', example: 'LDA 2050H' },
    { mnemonic: 'LHLD / SHLD', syntax: 'LHLD addr / SHLD addr', category: 'Data Transfer', flags: 'None', cycles: '16 T', summary: 'Load/store HL directly from/to [addr] (L) and [addr+1] (H).', example: 'SHLD 2050H' },
    { mnemonic: 'LDAX / STAX', syntax: 'LDAX B|D / STAX B|D', category: 'Data Transfer', flags: 'None', cycles: '7 T', summary: 'Load/store A indirectly using BC or DE as memory pointer.', example: 'LDAX B' },
    { mnemonic: 'XCHG', syntax: 'XCHG', category: 'Data Transfer', flags: 'None', cycles: '4 T', summary: 'Exchange contents of HL and DE register pairs.', example: 'XCHG' },
    { mnemonic: 'ADD / ADI', syntax: 'ADD r|M / ADI d8', category: 'Arithmetic', flags: 'S Z AC P CY', cycles: '4–7 T', summary: 'Add register, memory M, or immediate byte to A.', example: 'ADD B ; ADI 05H' },
    { mnemonic: 'ADC / ACI', syntax: 'ADC r|M / ACI d8', category: 'Arithmetic', flags: 'S Z AC P CY', cycles: '4–7 T', summary: 'Add operand plus Carry flag (CY) to A.', example: 'ADC C' },
    { mnemonic: 'SUB / SUI', syntax: 'SUB r|M / SUI d8', category: 'Arithmetic', flags: 'S Z AC P CY', cycles: '4–7 T', summary: 'Subtract operand from A.', example: 'SUB B ; SUI 01H' },
    { mnemonic: 'SBB / SBI', syntax: 'SBB r|M / SBI d8', category: 'Arithmetic', flags: 'S Z AC P CY', cycles: '4–7 T', summary: 'Subtract operand and borrow (CY) from A.', example: 'SBB D' },
    { mnemonic: 'INR / DCR', syntax: 'INR r|M / DCR r|M', category: 'Arithmetic', flags: 'S Z AC P (no CY)', cycles: '4–10 T', summary: 'Increment or decrement 8-bit register or memory M by 1.', example: 'DCR C' },
    { mnemonic: 'INX / DCX', syntax: 'INX rp / DCX rp', category: 'Arithmetic', flags: 'None', cycles: '6 T', summary: 'Increment or decrement 16-bit register pair (B, D, H, SP).', example: 'INX H' },
    { mnemonic: 'DAD', syntax: 'DAD rp', category: 'Arithmetic', flags: 'CY', cycles: '10 T', summary: 'Double Add: HL = HL + rp (B, D, H, or SP).', example: 'DAD D' },
    { mnemonic: 'DAA', syntax: 'DAA', category: 'Arithmetic', flags: 'S Z AC P CY', cycles: '4 T', summary: 'Decimal Adjust Accumulator for BCD addition.', example: 'DAA' },
    { mnemonic: 'ANA / ANI', syntax: 'ANA r|M / ANI d8', category: 'Logical', flags: 'S Z AC P CY=0', cycles: '4–7 T', summary: 'Bitwise AND with A.', example: 'ANI 0FH' },
    { mnemonic: 'ORA / ORI', syntax: 'ORA r|M / ORI d8', category: 'Logical', flags: 'S Z AC=0 P CY=0', cycles: '4–7 T', summary: 'Bitwise OR with A.', example: 'ORA B' },
    { mnemonic: 'XRA / XRI', syntax: 'XRA r|M / XRI d8', category: 'Logical', flags: 'S Z AC=0 P CY=0', cycles: '4–7 T', summary: 'Bitwise XOR with A (XRA A clears A and CY).', example: 'XRA A' },
    { mnemonic: 'CMP / CPI', syntax: 'CMP r|M / CPI d8', category: 'Logical', flags: 'S Z AC P CY', cycles: '4–7 T', summary: 'Compare operand with A (computes A - op without modifying A).', example: 'CMP M' },
    { mnemonic: 'RLC / RRC', syntax: 'RLC / RRC', category: 'Rotate & Carry', flags: 'CY', cycles: '4 T', summary: 'Rotate A left or right by 1 bit; shifted bit copied to CY.', example: 'RLC' },
    { mnemonic: 'RAL / RAR', syntax: 'RAL / RAR', category: 'Rotate & Carry', flags: 'CY', cycles: '4 T', summary: 'Rotate A left or right through Carry flag (9-bit rotate).', example: 'RAL' },
    { mnemonic: 'CMA / CMC / STC', syntax: 'CMA / CMC / STC', category: 'Rotate & Carry', flags: 'CY (CMC/STC)', cycles: '4 T', summary: 'Complement A, complement CY, or set CY = 1.', example: 'CMA' },
    { mnemonic: 'JMP / Jcc', syntax: 'JMP|JZ|JNZ|JC|JNC|JP|JM|JPE|JPO addr', category: 'Branch', flags: 'None', cycles: '7–10 T', summary: 'Unconditional or conditional jump to 16-bit address.', example: 'JNZ LOOP' },
    { mnemonic: 'CALL / Ccc', syntax: 'CALL|CZ|CNZ|CC|CNC|CP|CM|CPE|CPO addr', category: 'Branch', flags: 'None', cycles: '9–18 T', summary: 'Push PC onto stack and jump to subroutine.', example: 'CALL MUL8' },
    { mnemonic: 'RET / Rcc', syntax: 'RET|RZ|RNZ|RC|RNC|RP|RM|RPE|RPO', category: 'Branch', flags: 'None', cycles: '6–12 T', summary: 'Pop return address from stack into PC.', example: 'RET' },
    { mnemonic: 'PUSH / POP', syntax: 'PUSH|POP B|D|H|PSW', category: 'Stack', flags: 'POP PSW sets all', cycles: '10–12 T', summary: 'Push or pop 16-bit register pair onto/from stack.', example: 'PUSH B' },
    { mnemonic: 'IN / OUT', syntax: 'IN port / OUT port', category: 'I/O & Control', flags: 'None', cycles: '10 T', summary: 'Read/write 8-bit I/O port (00H–FFH) via Accumulator A.', example: 'OUT 00H' },
    { mnemonic: 'NOP / HLT', syntax: 'NOP / HLT', category: 'I/O & Control', flags: 'None', cycles: '4–5 T', summary: 'No operation / Halt processor execution.', example: 'HLT' }
];

const REG8_INDEX: Record<string, number> = { B: 0, C: 1, D: 2, E: 3, H: 4, L: 5, M: 6, A: 7 };
const REG8_NAMES = ['B', 'C', 'D', 'E', 'H', 'L', 'M', 'A'] as const;

const RP_INDEX: Record<string, number> = {
    B: 0, BC: 0,
    D: 1, DE: 1,
    H: 2, HL: 2,
    SP: 3
};

const RP_PUSH_INDEX: Record<string, number> = {
    B: 0, BC: 0,
    D: 1, DE: 1,
    H: 2, HL: 2,
    PSW: 3, AF: 3
};

export function packFlags8085(f: Flags8085): number {
    return (
        (f.S ? 0x80 : 0) |
        (f.Z ? 0x40 : 0) |
        (f.AC ? 0x10 : 0) |
        (f.P ? 0x04 : 0) |
        0x02 |
        (f.CY ? 0x01 : 0)
    );
}

export function unpackFlags8085(val: number): Flags8085 {
    return {
        S: (val & 0x80) !== 0,
        Z: (val & 0x40) !== 0,
        AC: (val & 0x10) !== 0,
        P: (val & 0x04) !== 0,
        CY: (val & 0x01) !== 0
    };
}

function evenParity(byte: number): boolean {
    let v = byte & 0xff;
    let ones = 0;
    while (v) {
        ones += v & 1;
        v >>= 1;
    }
    return ones % 2 === 0;
}

export function createInitialState8085(assembled?: AssembleResult8085): CpuState8085 {
    const memory = new Uint8Array(65536);
    if (assembled) {
        memory.set(assembled.memory);
    }
    return {
        A: 0,
        B: 0,
        C: 0,
        D: 0,
        E: 0,
        H: 0,
        L: 0,
        SP: 0xffff,
        PC: assembled ? assembled.startAddress : 0x0000,
        flags: { S: false, Z: false, AC: false, P: false, CY: false },
        memory,
        ports: new Uint8Array(256),
        inte: false,
        imask: 0,
        halted: false,
        cycles: 0,
        instructions: 0,
        lastChangedRegs: [],
        lastChangedMem: [],
        lastChangedPorts: []
    };
}

export function cloneState8085(s: CpuState8085): CpuState8085 {
    return {
        ...s,
        flags: { ...s.flags },
        memory: new Uint8Array(s.memory),
        ports: new Uint8Array(s.ports),
        lastChangedRegs: [...s.lastChangedRegs],
        lastChangedMem: [...s.lastChangedMem],
        lastChangedPorts: [...s.lastChangedPorts]
    };
}

function stripComment(line: string): string {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inDouble) inSingle = !inSingle;
        else if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if (ch === ';' && !inSingle && !inDouble) return line.slice(0, i);
    }
    return line;
}

function splitOperands(str: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === "'" && !inDouble) {
            inSingle = !inSingle;
            cur += ch;
        } else if (ch === '"' && !inSingle) {
            inDouble = !inDouble;
            cur += ch;
        } else if (ch === ',' && !inSingle && !inDouble) {
            out.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    if (cur.trim().length > 0) out.push(cur.trim());
    return out;
}

function parseNumber(token: string, symbols: Record<string, number>, currentPc: number): number | null {
    const raw = token.trim();
    if (!raw) return null;
    if (raw === '$') return currentPc;
    if (raw.length === 3 && ((raw[0] === "'" && raw[2] === "'") || (raw[0] === '"' && raw[2] === '"'))) {
        return raw.charCodeAt(1);
    }
    // Simple + or - expression like LABEL+1
    const exprMatch = raw.match(/^([A-Za-z_.$][A-Za-z0-9_.$]*|[0-9A-Fa-f]+[Hh]|0[xX][0-9A-Fa-f]+|\d+)\s*([+-])\s*(\d+|[0-9A-Fa-f]+[Hh]|0[xX][0-9A-Fa-f]+)$/);
    if (exprMatch) {
        const left = parseNumber(exprMatch[1], symbols, currentPc);
        const right = parseNumber(exprMatch[3], symbols, currentPc);
        if (left === null || right === null) return null;
        return exprMatch[2] === '+' ? left + right : left - right;
    }

    const upper = raw.toUpperCase();
    if (upper in symbols) return symbols[upper];

    if (/^[+-]?0X[0-9A-F]+$/.test(upper)) {
        return parseInt(upper, 16);
    }
    if (/^[+-]?[0-9][0-9A-F]*H$/.test(upper)) {
        return parseInt(upper.slice(0, -1), 16);
    }
    if (/^[+-]?[01]+B$/.test(upper)) {
        return parseInt(upper.slice(0, -1), 2);
    }
    if (/^[+-]?\d+$/.test(upper)) {
        return parseInt(upper, 10);
    }
    return null;
}

interface ParsedLine {
    lineNum: number;
    raw: string;
    label: string | null;
    mnemonic: string | null;
    operands: string[];
}

function parseSourceLines(source: string): ParsedLine[] {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const result: ParsedLine[] = [];
    for (let idx = 0; idx < lines.length; idx++) {
        const lineNum = idx + 1;
        const clean = stripComment(lines[idx]).trim();
        if (!clean) continue;

        let rest = clean;
        let label: string | null = null;
        const colonIdx = rest.indexOf(':');
        if (colonIdx !== -1) {
            const candidate = rest.slice(0, colonIdx).trim();
            if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(candidate)) {
                label = candidate.toUpperCase();
                rest = rest.slice(colonIdx + 1).trim();
            }
        }

        // Check for "LABEL EQU value" without colon
        if (!label) {
            const equMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+EQU\s+(.+)$/i);
            if (equMatch) {
                result.push({
                    lineNum,
                    raw: lines[idx],
                    label: equMatch[1].toUpperCase(),
                    mnemonic: 'EQU',
                    operands: [equMatch[2].trim()]
                });
                continue;
            }
        }

        if (!rest) {
            result.push({ lineNum, raw: lines[idx], label, mnemonic: null, operands: [] });
            continue;
        }

        const spaceIdx = rest.search(/\s/);
        const mnemonic = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toUpperCase();
        const operandStr = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1).trim();
        const operands = operandStr ? splitOperands(operandStr) : [];
        result.push({ lineNum, raw: lines[idx], label, mnemonic, operands });
    }
    return result;
}

const ZERO_OP_OPCODES: Record<string, number> = {
    NOP: 0x00, RLC: 0x07, RRC: 0x0f, RAL: 0x17, RAR: 0x1f,
    RIM: 0x20, DAA: 0x27, CMA: 0x2f, SIM: 0x30, STC: 0x37, CMC: 0x3f,
    HLT: 0x76, RNZ: 0xc0, RET: 0xc9, RZ: 0xc8, RNC: 0xd0, RC: 0xd8,
    RPO: 0xe0, XTHL: 0xe3, RPE: 0xe8, PCHL: 0xe9, XCHG: 0xeb,
    RP: 0xf0, DI: 0xf3, RM: 0xf8, SPHL: 0xf9, EI: 0xfb
};

const IMM8_OPCODES: Record<string, number> = {
    ADI: 0xc6, ACI: 0xce, SUI: 0xd6, SBI: 0xde,
    ANI: 0xe6, XRI: 0xee, ORI: 0xf6, CPI: 0xfe,
    OUT: 0xd3, IN: 0xdb
};

const ADDR16_OPCODES: Record<string, number> = {
    SHLD: 0x22, LHLD: 0x2a, STA: 0x32, LDA: 0x3a,
    JNZ: 0xc2, JMP: 0xc3, CNZ: 0xc4, JZ: 0xca, CZ: 0xcc, CALL: 0xcd,
    JNC: 0xd2, CNC: 0xd4, JC: 0xda, CC: 0xdc,
    JPO: 0xe2, CPO: 0xe4, JPE: 0xea, CPE: 0xec,
    JP: 0xf2, CP: 0xf4, JM: 0xfa, CM: 0xfc
};

const ALU_REG_BASE: Record<string, number> = {
    ADD: 0x80, ADC: 0x88, SUB: 0x90, SBB: 0x98,
    ANA: 0xa0, XRA: 0xa8, ORA: 0xb0, CMP: 0xb8
};

function instructionSize(mnemonic: string, operands: string[]): number | null {
    if (mnemonic in ZERO_OP_OPCODES) return 1;
    if (mnemonic in ALU_REG_BASE) return 1;
    if (mnemonic === 'MOV' || mnemonic === 'INR' || mnemonic === 'DCR' ||
        mnemonic === 'INX' || mnemonic === 'DCX' || mnemonic === 'DAD' ||
        mnemonic === 'LDAX' || mnemonic === 'STAX' ||
        mnemonic === 'PUSH' || mnemonic === 'POP' || mnemonic === 'RST') return 1;
    if (mnemonic in IMM8_OPCODES || mnemonic === 'MVI') return 2;
    if (mnemonic in ADDR16_OPCODES || mnemonic === 'LXI') return 3;
    if (mnemonic === 'DB') {
        let count = 0;
        for (const op of operands) {
            if ((op.startsWith("'") && op.endsWith("'") && op.length >= 2) ||
                (op.startsWith('"') && op.endsWith('"') && op.length >= 2)) {
                count += op.length - 2;
            } else {
                count += 1;
            }
        }
        return count;
    }
    if (mnemonic === 'DW') return operands.length * 2;
    return null;
}

export function assemble8085(source: string): AssembleResult8085 {
    const parsed = parseSourceLines(source);
    const diagnostics: Diagnostic8085[] = [];
    const symbols: Record<string, number> = {};
    const memory = new Uint8Array(65536);
    const lineToAddr: Record<number, number> = {};
    const addrToLine: Record<number, number> = {};
    const listing: ListingEntry8085[] = [];

    // Pass 1: collect labels, EQU, and calculate addresses
    let pc = 0x0000;
    let startAddress: number | null = null;
    let ended = false;

    for (const item of parsed) {
        if (ended) {
            diagnostics.push({ line: item.lineNum, severity: 'warning', message: 'Code after END directive is ignored.' });
            continue;
        }
        if (item.mnemonic === 'EQU') {
            if (!item.label || item.operands.length !== 1) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: 'EQU requires a symbol name and numeric value.' });
                continue;
            }
            const val = parseNumber(item.operands[0], symbols, pc);
            if (val === null) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid EQU value "${item.operands[0]}".` });
            } else {
                symbols[item.label] = val & 0xffff;
            }
            continue;
        }
        if (item.mnemonic === 'ORG') {
            if (item.operands.length !== 1) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: 'ORG requires a 16-bit address operand.' });
                continue;
            }
            const val = parseNumber(item.operands[0], symbols, pc);
            if (val === null || val < 0 || val > 0xffff) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid ORG address "${item.operands[0]}".` });
            } else {
                pc = val;
            }
            continue;
        }
        if (item.mnemonic === 'END') {
            ended = true;
            continue;
        }
        if (item.label) {
            if (item.label in symbols) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Duplicate label "${item.label}".` });
            } else {
                symbols[item.label] = pc;
            }
        }
        if (!item.mnemonic) continue;

        if (item.mnemonic === 'DS') {
            const count = parseNumber(item.operands[0] ?? '', symbols, pc);
            if (count === null || count < 0) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid DS size "${item.operands[0] ?? ''}".` });
            } else {
                pc = (pc + count) & 0xffff;
            }
            continue;
        }

        if (startAddress === null && item.mnemonic !== 'DB' && item.mnemonic !== 'DW') {
            startAddress = pc;
        }

        const sz = instructionSize(item.mnemonic, item.operands);
        if (sz === null) {
            diagnostics.push({ line: item.lineNum, severity: 'error', message: `Unknown 8085 instruction "${item.mnemonic}".` });
        } else {
            pc = (pc + sz) & 0xffff;
        }
    }

    // Pass 2: emit bytes
    pc = 0x0000;
    ended = false;
    let totalBytes = 0;

    for (const item of parsed) {
        if (ended) continue;
        if (item.mnemonic === 'EQU') continue;
        if (item.mnemonic === 'ORG') {
            const val = parseNumber(item.operands[0] ?? '', symbols, pc);
            if (val !== null && val >= 0 && val <= 0xffff) pc = val;
            continue;
        }
        if (item.mnemonic === 'END') {
            ended = true;
            continue;
        }
        if (!item.mnemonic) continue;
        if (item.mnemonic === 'DS') {
            const count = parseNumber(item.operands[0] ?? '', symbols, pc);
            if (count !== null && count >= 0) pc = (pc + count) & 0xffff;
            continue;
        }

        const mn = item.mnemonic;
        const ops = item.operands;
        const bytes: number[] = [];
        const addr = pc;

        const err = (msg: string) => diagnostics.push({ line: item.lineNum, severity: 'error', message: msg });

        if (mn === 'DB') {
            for (const op of ops) {
                if ((op.startsWith("'") && op.endsWith("'") && op.length >= 2) ||
                    (op.startsWith('"') && op.endsWith('"') && op.length >= 2)) {
                    for (let i = 1; i < op.length - 1; i++) bytes.push(op.charCodeAt(i) & 0xff);
                } else {
                    const v = parseNumber(op, symbols, pc);
                    if (v === null) err(`Invalid DB value "${op}".`);
                    else bytes.push(v & 0xff);
                }
            }
        } else if (mn === 'DW') {
            for (const op of ops) {
                const v = parseNumber(op, symbols, pc);
                if (v === null) err(`Invalid DW value "${op}".`);
                else {
                    bytes.push(v & 0xff, (v >> 8) & 0xff);
                }
            }
        } else if (mn in ZERO_OP_OPCODES) {
            if (ops.length !== 0) err(`${mn} takes no operands.`);
            else bytes.push(ZERO_OP_OPCODES[mn]);
        } else if (mn === 'MOV') {
            if (ops.length !== 2) {
                err('MOV requires two operands (e.g. MOV A, B).');
            } else {
                const d = REG8_INDEX[ops[0].toUpperCase()];
                const s = REG8_INDEX[ops[1].toUpperCase()];
                if (d === undefined || s === undefined) err(`Invalid MOV operands "${ops[0]}, ${ops[1]}".`);
                else if (d === 6 && s === 6) err('MOV M, M is not valid (opcode 76H is HLT).');
                else bytes.push(0x40 | (d << 3) | s);
            }
        } else if (mn === 'MVI') {
            if (ops.length !== 2) {
                err('MVI requires register and 8-bit immediate (e.g. MVI A, 05H).');
            } else {
                const d = REG8_INDEX[ops[0].toUpperCase()];
                const v = parseNumber(ops[1], symbols, pc);
                if (d === undefined) err(`Invalid MVI destination "${ops[0]}".`);
                else if (v === null || v < -128 || v > 0xff) err(`Invalid 8-bit immediate "${ops[1]}".`);
                else bytes.push(0x06 | (d << 3), v & 0xff);
            }
        } else if (mn === 'LXI') {
            if (ops.length !== 2) {
                err('LXI requires register pair and 16-bit immediate (e.g. LXI H, 2000H).');
            } else {
                const rp = RP_INDEX[ops[0].toUpperCase()];
                const v = parseNumber(ops[1], symbols, pc);
                if (rp === undefined) err(`Invalid LXI register pair "${ops[0]}" (use B, D, H, or SP).`);
                else if (v === null || v < -32768 || v > 0xffff) err(`Invalid 16-bit immediate "${ops[1]}".`);
                else bytes.push(0x01 | (rp << 4), v & 0xff, (v >> 8) & 0xff);
            }
        } else if (mn in ALU_REG_BASE) {
            if (ops.length !== 1) err(`${mn} requires one register or M operand.`);
            else {
                const s = REG8_INDEX[ops[0].toUpperCase()];
                if (s === undefined) err(`Invalid ${mn} operand "${ops[0]}".`);
                else bytes.push(ALU_REG_BASE[mn] | s);
            }
        } else if (mn === 'INR' || mn === 'DCR') {
            if (ops.length !== 1) err(`${mn} requires one register or M operand.`);
            else {
                const d = REG8_INDEX[ops[0].toUpperCase()];
                if (d === undefined) err(`Invalid ${mn} operand "${ops[0]}".`);
                else bytes.push((mn === 'INR' ? 0x04 : 0x05) | (d << 3));
            }
        } else if (mn === 'INX' || mn === 'DCX' || mn === 'DAD') {
            if (ops.length !== 1) err(`${mn} requires a register pair (B, D, H, SP).`);
            else {
                const rp = RP_INDEX[ops[0].toUpperCase()];
                if (rp === undefined) err(`Invalid ${mn} register pair "${ops[0]}".`);
                else {
                    const base = mn === 'INX' ? 0x03 : mn === 'DCX' ? 0x0b : 0x09;
                    bytes.push(base | (rp << 4));
                }
            }
        } else if (mn === 'LDAX' || mn === 'STAX') {
            if (ops.length !== 1) err(`${mn} requires B or D.`);
            else {
                const u = ops[0].toUpperCase();
                if (u === 'B' || u === 'BC') bytes.push(mn === 'LDAX' ? 0x0a : 0x02);
                else if (u === 'D' || u === 'DE') bytes.push(mn === 'LDAX' ? 0x1a : 0x12);
                else err(`${mn} only supports B (BC) or D (DE).`);
            }
        } else if (mn === 'PUSH' || mn === 'POP') {
            if (ops.length !== 1) err(`${mn} requires B, D, H, or PSW.`);
            else {
                const rp = RP_PUSH_INDEX[ops[0].toUpperCase()];
                if (rp === undefined) err(`Invalid ${mn} register pair "${ops[0]}" (use B, D, H, PSW).`);
                else bytes.push((mn === 'PUSH' ? 0xc5 : 0xc1) | (rp << 4));
            }
        } else if (mn === 'RST') {
            const n = parseNumber(ops[0] ?? '', symbols, pc);
            if (ops.length !== 1 || n === null || n < 0 || n > 7) err('RST requires a vector number 0–7.');
            else bytes.push(0xc7 | (n << 3));
        } else if (mn in IMM8_OPCODES) {
            if (ops.length !== 1) err(`${mn} requires an 8-bit immediate operand.`);
            else {
                const v = parseNumber(ops[0], symbols, pc);
                if (v === null || v < -128 || v > 0xff) err(`Invalid 8-bit value "${ops[0]}".`);
                else bytes.push(IMM8_OPCODES[mn], v & 0xff);
            }
        } else if (mn in ADDR16_OPCODES) {
            if (ops.length !== 1) err(`${mn} requires a 16-bit address or label.`);
            else {
                const v = parseNumber(ops[0], symbols, pc);
                if (v === null || v < 0 || v > 0xffff) err(`Undefined symbol or invalid 16-bit address "${ops[0]}".`);
                else bytes.push(ADDR16_OPCODES[mn], v & 0xff, (v >> 8) & 0xff);
            }
        }

        if (bytes.length > 0) {
            for (let i = 0; i < bytes.length; i++) {
                memory[(addr + i) & 0xffff] = bytes[i];
            }
            if (mn !== 'DB' && mn !== 'DW') {
                lineToAddr[item.lineNum] = addr;
                addrToLine[addr] = item.lineNum;
            }
            listing.push({ address: addr, bytes, line: item.lineNum, source: item.raw.trim() });
            totalBytes += bytes.length;
            pc = (pc + bytes.length) & 0xffff;
        }
    }

    const ok = diagnostics.every(d => d.severity !== 'error');
    return {
        ok,
        memory,
        startAddress: startAddress ?? 0x0000,
        totalBytes,
        symbols,
        lineToAddr,
        addrToLine,
        listing,
        diagnostics
    };
}

export function step8085(state: CpuState8085): CpuState8085 {
    const s = cloneState8085(state);
    s.lastChangedRegs = [];
    s.lastChangedMem = [];
    s.lastChangedPorts = [];

    if (s.halted) return s;

    const markReg = (r: string) => {
        if (!s.lastChangedRegs.includes(r)) s.lastChangedRegs.push(r);
    };
    const writeMem = (addr: number, val: number) => {
        const a = addr & 0xffff;
        s.memory[a] = val & 0xff;
        if (!s.lastChangedMem.includes(a)) s.lastChangedMem.push(a);
    };
    const readMem = (addr: number) => s.memory[addr & 0xffff];
    const fetch8 = () => {
        const v = s.memory[s.PC & 0xffff];
        s.PC = (s.PC + 1) & 0xffff;
        return v;
    };
    const fetch16 = () => {
        const lo = fetch8();
        const hi = fetch8();
        return (hi << 8) | lo;
    };

    const getHL = () => ((s.H << 8) | s.L) & 0xffff;
    const setHL = (v: number) => {
        s.H = (v >> 8) & 0xff;
        s.L = v & 0xff;
        markReg('H');
        markReg('L');
    };
    const getBC = () => ((s.B << 8) | s.C) & 0xffff;
    const setBC = (v: number) => {
        s.B = (v >> 8) & 0xff;
        s.C = v & 0xff;
        markReg('B');
        markReg('C');
    };
    const getDE = () => ((s.D << 8) | s.E) & 0xffff;
    const setDE = (v: number) => {
        s.D = (v >> 8) & 0xff;
        s.E = v & 0xff;
        markReg('D');
        markReg('E');
    };

    const getReg = (idx: number): number => {
        switch (idx) {
            case 0: return s.B;
            case 1: return s.C;
            case 2: return s.D;
            case 3: return s.E;
            case 4: return s.H;
            case 5: return s.L;
            case 6: return readMem(getHL());
            case 7: return s.A;
            default: return 0;
        }
    };
    const setReg = (idx: number, val: number) => {
        const v = val & 0xff;
        switch (idx) {
            case 0: s.B = v; markReg('B'); break;
            case 1: s.C = v; markReg('C'); break;
            case 2: s.D = v; markReg('D'); break;
            case 3: s.E = v; markReg('E'); break;
            case 4: s.H = v; markReg('H'); break;
            case 5: s.L = v; markReg('L'); break;
            case 6: writeMem(getHL(), v); break;
            case 7: s.A = v; markReg('A'); break;
        }
    };

    const getRP = (rp: number): number => {
        if (rp === 0) return getBC();
        if (rp === 1) return getDE();
        if (rp === 2) return getHL();
        return s.SP;
    };
    const setRP = (rp: number, v: number) => {
        const val = v & 0xffff;
        if (rp === 0) setBC(val);
        else if (rp === 1) setDE(val);
        else if (rp === 2) setHL(val);
        else { s.SP = val; markReg('SP'); }
    };

    const push16 = (val: number) => {
        s.SP = (s.SP - 1) & 0xffff;
        writeMem(s.SP, (val >> 8) & 0xff);
        s.SP = (s.SP - 1) & 0xffff;
        writeMem(s.SP, val & 0xff);
        markReg('SP');
    };
    const pop16 = () => {
        const lo = readMem(s.SP);
        s.SP = (s.SP + 1) & 0xffff;
        const hi = readMem(s.SP);
        s.SP = (s.SP + 1) & 0xffff;
        markReg('SP');
        return (hi << 8) | lo;
    };

    const setSZP = (v: number) => {
        const b = v & 0xff;
        s.flags.S = (b & 0x80) !== 0;
        s.flags.Z = b === 0;
        s.flags.P = evenParity(b);
    };

    const doAdd = (val: number, carryIn: number) => {
        const a = s.A;
        const sum = a + val + carryIn;
        s.flags.AC = ((a & 0x0f) + (val & 0x0f) + carryIn) > 0x0f;
        s.flags.CY = sum > 0xff;
        s.A = sum & 0xff;
        setSZP(s.A);
        markReg('A');
    };

    const doSub = (val: number, borrowIn: number, store: boolean) => {
        const a = s.A;
        const diff = a - val - borrowIn;
        s.flags.AC = ((a & 0x0f) - (val & 0x0f) - borrowIn) >= 0;
        s.flags.CY = diff < 0;
        const res = diff & 0xff;
        setSZP(res);
        if (store) {
            s.A = res;
            markReg('A');
        }
    };

    const checkCond = (cc: number): boolean => {
        switch (cc) {
            case 0: return !s.flags.Z;  // NZ
            case 1: return s.flags.Z;   // Z
            case 2: return !s.flags.CY; // NC
            case 3: return s.flags.CY;  // C
            case 4: return !s.flags.P;  // PO
            case 5: return s.flags.P;   // PE
            case 6: return !s.flags.S;  // P (plus)
            case 7: return s.flags.S;   // M (minus)
            default: return false;
        }
    };

    const op = fetch8();
    let tStates = 4;

    if (op === 0x76) {
        s.halted = true;
        tStates = 5;
    } else if (op >= 0x40 && op <= 0x7f) {
        const dst = (op >> 3) & 7;
        const src = op & 7;
        setReg(dst, getReg(src));
        tStates = (dst === 6 || src === 6) ? 7 : 4;
    } else if (op >= 0x80 && op <= 0xbf) {
        const src = op & 7;
        const val = getReg(src);
        const alu = (op >> 3) & 7;
        if (alu === 0) doAdd(val, 0);
        else if (alu === 1) doAdd(val, s.flags.CY ? 1 : 0);
        else if (alu === 2) doSub(val, 0, true);
        else if (alu === 3) doSub(val, s.flags.CY ? 1 : 0, true);
        else if (alu === 4) { s.A = (s.A & val) & 0xff; s.flags.CY = false; s.flags.AC = true; setSZP(s.A); markReg('A'); }
        else if (alu === 5) { s.A = (s.A ^ val) & 0xff; s.flags.CY = false; s.flags.AC = false; setSZP(s.A); markReg('A'); }
        else if (alu === 6) { s.A = (s.A | val) & 0xff; s.flags.CY = false; s.flags.AC = false; setSZP(s.A); markReg('A'); }
        else if (alu === 7) doSub(val, 0, false);
        tStates = src === 6 ? 7 : 4;
    } else if ((op & 0xc7) === 0x06) { // MVI r, d8
        const dst = (op >> 3) & 7;
        setReg(dst, fetch8());
        tStates = dst === 6 ? 10 : 7;
    } else if ((op & 0xc7) === 0x04) { // INR
        const dst = (op >> 3) & 7;
        const old = getReg(dst);
        const res = (old + 1) & 0xff;
        s.flags.AC = (old & 0x0f) === 0x0f;
        setSZP(res);
        setReg(dst, res);
        tStates = dst === 6 ? 10 : 4;
    } else if ((op & 0xc7) === 0x05) { // DCR
        const dst = (op >> 3) & 7;
        const old = getReg(dst);
        const res = (old - 1) & 0xff;
        s.flags.AC = (old & 0x0f) !== 0;
        setSZP(res);
        setReg(dst, res);
        tStates = dst === 6 ? 10 : 4;
    } else if ((op & 0xcf) === 0x01) { // LXI
        setRP((op >> 4) & 3, fetch16());
        tStates = 10;
    } else if ((op & 0xcf) === 0x03) { // INX
        const rp = (op >> 4) & 3;
        setRP(rp, (getRP(rp) + 1) & 0xffff);
        tStates = 6;
    } else if ((op & 0xcf) === 0x0b) { // DCX
        const rp = (op >> 4) & 3;
        setRP(rp, (getRP(rp) - 1) & 0xffff);
        tStates = 6;
    } else if ((op & 0xcf) === 0x09) { // DAD
        const rp = (op >> 4) & 3;
        const sum = getHL() + getRP(rp);
        s.flags.CY = sum > 0xffff;
        setHL(sum & 0xffff);
        tStates = 10;
    } else if ((op & 0xcf) === 0xc5) { // PUSH
        const rp = (op >> 4) & 3;
        const val = rp === 0 ? getBC() : rp === 1 ? getDE() : rp === 2 ? getHL() : ((s.A << 8) | packFlags8085(s.flags));
        push16(val);
        tStates = 12;
    } else if ((op & 0xcf) === 0xc1) { // POP
        const rp = (op >> 4) & 3;
        const val = pop16();
        if (rp === 0) setBC(val);
        else if (rp === 1) setDE(val);
        else if (rp === 2) setHL(val);
        else {
            s.A = (val >> 8) & 0xff;
            s.flags = unpackFlags8085(val & 0xff);
            markReg('A');
        }
        tStates = 10;
    } else if ((op & 0xc7) === 0xc2) { // Jcc
        const addr = fetch16();
        if (checkCond((op >> 3) & 7)) { s.PC = addr; tStates = 10; } else tStates = 7;
    } else if ((op & 0xc7) === 0xc4) { // Ccc
        const addr = fetch16();
        if (checkCond((op >> 3) & 7)) { push16(s.PC); s.PC = addr; tStates = 18; } else tStates = 9;
    } else if ((op & 0xc7) === 0xc0) { // Rcc
        if (checkCond((op >> 3) & 7)) { s.PC = pop16(); tStates = 12; } else tStates = 6;
    } else if ((op & 0xc7) === 0xc7) { // RST n
        push16(s.PC);
        s.PC = op & 0x38;
        tStates = 12;
    } else {
        switch (op) {
            case 0x00: tStates = 4; break; // NOP
            case 0x02: writeMem(getBC(), s.A); tStates = 7; break; // STAX B
            case 0x12: writeMem(getDE(), s.A); tStates = 7; break; // STAX D
            case 0x0a: s.A = readMem(getBC()); markReg('A'); tStates = 7; break; // LDAX B
            case 0x1a: s.A = readMem(getDE()); markReg('A'); tStates = 7; break; // LDAX D
            case 0x07: { // RLC
                const b7 = (s.A >> 7) & 1;
                s.A = ((s.A << 1) | b7) & 0xff;
                s.flags.CY = b7 === 1;
                markReg('A');
                break;
            }
            case 0x0f: { // RRC
                const b0 = s.A & 1;
                s.A = ((s.A >> 1) | (b0 << 7)) & 0xff;
                s.flags.CY = b0 === 1;
                markReg('A');
                break;
            }
            case 0x17: { // RAL
                const b7 = (s.A >> 7) & 1;
                s.A = ((s.A << 1) | (s.flags.CY ? 1 : 0)) & 0xff;
                s.flags.CY = b7 === 1;
                markReg('A');
                break;
            }
            case 0x1f: { // RAR
                const b0 = s.A & 1;
                s.A = ((s.A >> 1) | (s.flags.CY ? 0x80 : 0)) & 0xff;
                s.flags.CY = b0 === 1;
                markReg('A');
                break;
            }
            case 0x20: { // RIM
                s.A = (s.imask & 0x07) | (s.inte ? 0x08 : 0);
                markReg('A');
                break;
            }
            case 0x30: { // SIM
                if (s.A & 0x08) s.imask = s.A & 0x07;
                break;
            }
            case 0x22: { // SHLD
                const addr = fetch16();
                writeMem(addr, s.L);
                writeMem((addr + 1) & 0xffff, s.H);
                tStates = 16;
                break;
            }
            case 0x2a: { // LHLD
                const addr = fetch16();
                s.L = readMem(addr);
                s.H = readMem((addr + 1) & 0xffff);
                markReg('H'); markReg('L');
                tStates = 16;
                break;
            }
            case 0x32: { // STA
                writeMem(fetch16(), s.A);
                tStates = 13;
                break;
            }
            case 0x3a: { // LDA
                s.A = readMem(fetch16());
                markReg('A');
                tStates = 13;
                break;
            }
            case 0x27: { // DAA
                let corr = 0;
                let cy = s.flags.CY;
                if ((s.A & 0x0f) > 9 || s.flags.AC) {
                    corr |= 0x06;
                    s.flags.AC = ((s.A & 0x0f) + 6) > 0x0f;
                } else {
                    s.flags.AC = false;
                }
                if (((s.A + corr) >> 4) > 9 || cy) {
                    corr |= 0x60;
                    cy = true;
                }
                const res = (s.A + corr) & 0xff;
                s.A = res;
                s.flags.CY = cy;
                setSZP(s.A);
                markReg('A');
                break;
            }
            case 0x2f: s.A = (~s.A) & 0xff; markReg('A'); break; // CMA
            case 0x37: s.flags.CY = true; break; // STC
            case 0x3f: s.flags.CY = !s.flags.CY; break; // CMC
            case 0xc3: s.PC = fetch16(); tStates = 10; break; // JMP
            case 0xc9: s.PC = pop16(); tStates = 10; break; // RET
            case 0xcd: { const addr = fetch16(); push16(s.PC); s.PC = addr; tStates = 18; break; } // CALL
            case 0xc6: doAdd(fetch8(), 0); tStates = 7; break; // ADI
            case 0xce: doAdd(fetch8(), s.flags.CY ? 1 : 0); tStates = 7; break; // ACI
            case 0xd6: doSub(fetch8(), 0, true); tStates = 7; break; // SUI
            case 0xde: doSub(fetch8(), s.flags.CY ? 1 : 0, true); tStates = 7; break; // SBI
            case 0xe6: s.A = (s.A & fetch8()) & 0xff; s.flags.CY = false; s.flags.AC = true; setSZP(s.A); markReg('A'); tStates = 7; break; // ANI
            case 0xee: s.A = (s.A ^ fetch8()) & 0xff; s.flags.CY = false; s.flags.AC = false; setSZP(s.A); markReg('A'); tStates = 7; break; // XRI
            case 0xf6: s.A = (s.A | fetch8()) & 0xff; s.flags.CY = false; s.flags.AC = false; setSZP(s.A); markReg('A'); tStates = 7; break; // ORI
            case 0xfe: doSub(fetch8(), 0, false); tStates = 7; break; // CPI
            case 0xd3: { // OUT port
                const p = fetch8();
                s.ports[p] = s.A;
                s.lastChangedPorts.push(p);
                tStates = 10;
                break;
            }
            case 0xdb: { // IN port
                const p = fetch8();
                s.A = s.ports[p];
                markReg('A');
                tStates = 10;
                break;
            }
            case 0xe3: { // XTHL
                const lo = readMem(s.SP);
                const hi = readMem((s.SP + 1) & 0xffff);
                writeMem(s.SP, s.L);
                writeMem((s.SP + 1) & 0xffff, s.H);
                s.L = lo; s.H = hi;
                markReg('H'); markReg('L');
                tStates = 16;
                break;
            }
            case 0xe9: s.PC = getHL(); tStates = 6; break; // PCHL
            case 0xeb: { // XCHG
                const th = s.H; const tl = s.L;
                s.H = s.D; s.L = s.E;
                s.D = th; s.E = tl;
                markReg('H'); markReg('L'); markReg('D'); markReg('E');
                break;
            }
            case 0xf3: s.inte = false; break; // DI
            case 0xfb: s.inte = true; break; // EI
            case 0xf9: s.SP = getHL(); markReg('SP'); tStates = 6; break; // SPHL
            default:
                tStates = 4;
                break;
        }
    }

    s.cycles += tStates;
    s.instructions += 1;
    return s;
}

export const REG8_LIST_8085 = REG8_NAMES;
