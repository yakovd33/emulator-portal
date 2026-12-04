export interface Diagnostic8086 {
    line: number;
    severity: 'error' | 'warning';
    message: string;
}

export interface DecodedInst8086 {
    address: number;
    size: number;
    line: number;
    source: string;
    prefix: 'REP' | 'REPE' | 'REPNE' | null;
    mnemonic: string;
    operands: string[];
}

export interface ListingEntry8086 {
    address: number;
    size: number;
    line: number;
    source: string;
    kind: 'code' | 'data';
}

export interface AssembleResult8086 {
    ok: boolean;
    memory: Uint8Array;
    startIP: number;
    codeSeg: number;
    dataSeg: number;
    totalBytes: number;
    symbols: Record<string, number>;
    dataSizes: Record<string, 1 | 2>;
    instructions: Record<number, DecodedInst8086>;
    lineToAddr: Record<number, number>;
    addrToLine: Record<number, number>;
    listing: ListingEntry8086[];
    diagnostics: Diagnostic8086[];
}

export interface Flags8086 {
    CF: boolean; // Bit 0
    PF: boolean; // Bit 2
    AF: boolean; // Bit 4
    ZF: boolean; // Bit 6
    SF: boolean; // Bit 7
    TF: boolean; // Bit 8
    IF: boolean; // Bit 9
    DF: boolean; // Bit 10
    OF: boolean; // Bit 11
}

export interface CpuState8086 {
    AX: number;
    BX: number;
    CX: number;
    DX: number;
    SP: number;
    BP: number;
    SI: number;
    DI: number;
    IP: number;
    CS: number;
    DS: number;
    ES: number;
    SS: number;
    flags: Flags8086;
    memory: Uint8Array;
    consoleOutput: string;
    consoleInput: string;
    halted: boolean;
    exitCode: number | null;
    cycles: number;
    instructionsExecuted: number;
    lastChangedRegs: string[];
    lastChangedMem: number[];
    runtimeError: string | null;
}

export interface IsaEntry8086 {
    mnemonic: string;
    syntax: string;
    category: string;
    flags: string;
    cycles: string;
    summary: string;
    example: string;
}

export const PRESETS_8086: Record<string, { label: string; code: string }> = {
    hello_dos: {
        label: '1) Hello World via INT 21H Console',
        code: [
            '; 1) DOS INT 21H String Output (AH=09H) & Exit (INT 20H)',
            '        ORG 0100H',
            '        MOV DX, OFFSET MSG    ; DS:DX -> "$"-terminated string',
            '        MOV AH, 09H           ; DOS Print String function',
            '        INT 21H               ; Print to Console',
            '        MOV AX, 1234H         ; Demo 16-bit register split',
            '        ADD AX, 0006H         ; AX = 123AH (AH=12H, AL=3AH)',
            '        PUSH AX               ; Push onto SS:SP stack',
            '        INT 20H               ; Terminate program',
            '',
            "MSG:    DB 'Hello from Intel 8086 / x86-16!', 0DH, 0AH, '$'",
            '        END'
        ].join('\n')
    },
    mul_div_print: {
        label: '2) 16-Bit MUL / DIV & Decimal Print',
        code: [
            '; 2) Compute 123 * 45 = 5535 and print in decimal using DIV & stack',
            '        ORG 0100H',
            '        MOV AX, 123           ; Multiplicand',
            '        MOV BX, 45            ; Multiplier',
            '        MUL BX                ; DX:AX = 123 * 45 = 5535 (159FH)',
            '        CALL PRINT_DEC        ; Print AX in decimal to Console',
            '        INT 20H',
            '',
            '; Print unsigned 16-bit AX in base 10 via INT 21H AH=02H',
            'PRINT_DEC:',
            '        MOV CX, 0             ; Digit counter',
            '        MOV BX, 10            ; Base 10 divisor',
            'DIV_LOOP:',
            '        XOR DX, DX            ; Clear high word DX',
            '        DIV BX                ; AX = AX / 10, DX = remainder',
            '        PUSH DX               ; Save digit on stack',
            '        INC CX',
            '        CMP AX, 0',
            '        JNE DIV_LOOP',
            'OUT_LOOP:',
            '        POP DX',
            '        ADD DL, 30H           ; Convert 0..9 to ASCII',
            '        MOV AH, 02H           ; DOS Print Char',
            '        INT 21H',
            '        LOOP OUT_LOOP',
            '        RET',
            '        END'
        ].join('\n')
    },
    bubble_sort: {
        label: '3) Bubble Sort in Memory (SI, CMP, XCHG, LOOP)',
        code: [
            '; 3) Ascending Bubble Sort on 5 bytes at ARR',
            '; Sorts [42H, 15H, 38H, 09H, 2AH] -> [09H, 15H, 2AH, 38H, 42H]',
            '        ORG 0100H',
            '        MOV BX, 4             ; Outer passes = N - 1',
            'OUTER:  MOV SI, OFFSET ARR    ; Point SI to start of array',
            '        MOV CX, BX            ; Inner comparisons',
            'INNER:  MOV AL, [SI]',
            '        CMP AL, [SI+1]',
            '        JBE NOSWAP            ; Already in ascending order',
            '        XCHG AL, [SI+1]',
            '        MOV [SI], AL',
            'NOSWAP: INC SI',
            '        LOOP INNER',
            '        DEC BX',
            '        JNZ OUTER',
            '        INT 20H',
            '',
            'ARR:    DB 42H, 15H, 38H, 09H, 2AH',
            '        END'
        ].join('\n')
    },
    factorial_frame: {
        label: '4) Factorial with Stack Frame (CALL, BP, MUL)',
        code: [
            '; 4) Recursive Factorial 6! = 720 (02D0H) using BP stack frames',
            '        ORG 0100H',
            '        MOV AX, 6             ; Compute 6!',
            '        PUSH AX               ; Pass N on stack',
            '        CALL FACT             ; Result returned in AX',
            '        ADD SP, 2             ; Clean up argument',
            '        MOV [RESULT], AX      ; Store 02D0H in memory',
            '        INT 20H',
            '',
            'FACT:   PUSH BP',
            '        MOV BP, SP',
            '        MOV BX, [BP+4]        ; Load parameter N',
            '        CMP BX, 1',
            '        JBE BASE',
            '        DEC BX',
            '        PUSH BX',
            '        CALL FACT             ; AX = FACT(N-1)',
            '        ADD SP, 2',
            '        MOV BX, [BP+4]',
            '        MUL BX                ; AX = AX * N',
            '        JMP DONE',
            'BASE:   MOV AX, 1',
            'DONE:   POP BP',
            '        RET',
            '',
            'RESULT: DW 0000H',
            '        END'
        ].join('\n')
    },
    string_rep: {
        label: '5) String Copy with REP MOVSB & Console Print',
        code: [
            '; 5) Copy string using CLD + REP MOVSB and print destination',
            '        ORG 0100H',
            '        CLD                   ; Forward direction (DF = 0)',
            '        MOV SI, OFFSET SRC    ; Source string',
            '        MOV DI, OFFSET DST    ; Destination buffer',
            '        MOV CX, 15            ; Copy 15 bytes',
            '        REP MOVSB             ; Copy [DS:SI] -> [ES:DI] CX times',
            '        MOV DX, OFFSET DST',
            '        MOV AH, 09H',
            '        INT 21H               ; Print copied string',
            '        INT 20H',
            '',
            "SRC:    DB 'x86-16 String!$'",
            'DST:    DB 16 DUP(0)',
            '        END'
        ].join('\n')
    }
};

export const ISA_8086: IsaEntry8086[] = [
    { mnemonic: 'MOV', syntax: 'MOV dst, src', category: 'Data Transfer', flags: 'None', cycles: '2–14', summary: 'Copy 8-bit or 16-bit data between registers, memory ([BX+SI+disp]), and immediates.', example: 'MOV AX, 1234H ; MOV [SI], AL' },
    { mnemonic: 'XCHG', syntax: 'XCHG op1, op2', category: 'Data Transfer', flags: 'None', cycles: '4–17', summary: 'Exchange contents of two registers or a register and memory.', example: 'XCHG AX, BX' },
    { mnemonic: 'LEA', syntax: 'LEA reg16, [mem]', category: 'Data Transfer', flags: 'None', cycles: '2+', summary: 'Load Effective Address (offset) of a memory expression into a 16-bit register.', example: 'LEA SI, [BX+4]' },
    { mnemonic: 'PUSH / POP', syntax: 'PUSH src / POP dst', category: 'Stack', flags: 'None', cycles: '11 / 8', summary: 'Push or pop a 16-bit word on the SS:SP stack (SP decrements by 2 on PUSH).', example: 'PUSH AX ; POP DX' },
    { mnemonic: 'PUSHF / POPF', syntax: 'PUSHF / POPF', category: 'Stack', flags: 'All (POPF)', cycles: '10 / 8', summary: 'Push or pop the 16-bit FLAGS register.', example: 'PUSHF' },
    { mnemonic: 'ADD / ADC', syntax: 'ADD dst, src / ADC dst, src', category: 'Arithmetic', flags: 'OF SF ZF AF PF CF', cycles: '3–16', summary: 'Add source (and CF for ADC) to destination.', example: 'ADD AX, BX' },
    { mnemonic: 'SUB / SBB', syntax: 'SUB dst, src / SBB dst, src', category: 'Arithmetic', flags: 'OF SF ZF AF PF CF', cycles: '3–16', summary: 'Subtract source (and CF borrow for SBB) from destination.', example: 'SUB CX, 1' },
    { mnemonic: 'INC / DEC', syntax: 'INC dst / DEC dst', category: 'Arithmetic', flags: 'OF SF ZF AF PF (no CF)', cycles: '2–15', summary: 'Increment or decrement register or memory by 1.', example: 'INC SI' },
    { mnemonic: 'MUL / IMUL', syntax: 'MUL src / IMUL src', category: 'Arithmetic', flags: 'CF OF', cycles: '70–154', summary: 'Unsigned/signed multiply: 8-bit AL*src -> AX; 16-bit AX*src -> DX:AX.', example: 'MUL BX' },
    { mnemonic: 'DIV / IDIV', syntax: 'DIV src / IDIV src', category: 'Arithmetic', flags: 'Undefined', cycles: '80–165', summary: 'Unsigned/signed divide: 8-bit AX/src -> AL rem AH; 16-bit DX:AX/src -> AX rem DX.', example: 'DIV BX' },
    { mnemonic: 'CMP', syntax: 'CMP op1, op2', category: 'Arithmetic', flags: 'OF SF ZF AF PF CF', cycles: '3–13', summary: 'Compare op1 and op2 by computing op1 - op2 and updating flags only.', example: 'CMP AL, [SI+1]' },
    { mnemonic: 'NEG', syntax: 'NEG dst', category: 'Arithmetic', flags: 'OF SF ZF AF PF CF', cycles: '3–16', summary: 'Two\'s complement negation (dst = 0 - dst).', example: 'NEG AX' },
    { mnemonic: 'AND / OR / XOR', syntax: 'AND|OR|XOR dst, src', category: 'Logical', flags: 'SF ZF PF (CF=OF=0)', cycles: '3–16', summary: 'Bitwise AND, OR, or XOR into destination.', example: 'XOR DX, DX' },
    { mnemonic: 'NOT / TEST', syntax: 'NOT dst / TEST op1, op2', category: 'Logical', flags: 'TEST: SF ZF PF CF=OF=0', cycles: '3–13', summary: 'Bitwise invert (NOT) or non-destructive AND for flag testing (TEST).', example: 'TEST AL, 01H' },
    { mnemonic: 'SHL / SHR / SAR', syntax: 'SHL|SHR|SAR dst, 1|CL|imm', category: 'Shift & Rotate', flags: 'CF OF SF ZF PF', cycles: '2+', summary: 'Logical left/right shift or arithmetic right shift (sign-extending).', example: 'SHL AX, 1' },
    { mnemonic: 'ROL / ROR / RCL / RCR', syntax: 'ROL|ROR|RCL|RCR dst, cnt', category: 'Shift & Rotate', flags: 'CF OF', cycles: '2+', summary: 'Rotate bits left/right (optionally through Carry flag).', example: 'ROL AL, CL' },
    { mnemonic: 'JMP / Jcc', syntax: 'JMP|JE|JNE|JL|JG|JB|JA|JBE|JAE label', category: 'Branch', flags: 'None', cycles: '4–16', summary: 'Unconditional or signed/unsigned conditional jump.', example: 'JNE DIV_LOOP' },
    { mnemonic: 'LOOP / LOOPE / LOOPNE', syntax: 'LOOP label', category: 'Branch', flags: 'None', cycles: '17', summary: 'Decrement CX and jump to label if CX != 0 (and ZF condition for LOOPE/LOOPNE).', example: 'LOOP INNER' },
    { mnemonic: 'CALL / RET', syntax: 'CALL label / RET [imm]', category: 'Branch', flags: 'None', cycles: '19 / 16', summary: 'Push IP and jump to procedure; pop IP to return (optionally popping stack args).', example: 'CALL FACT ; RET' },
    { mnemonic: 'INT', syntax: 'INT 21H / INT 20H / INT 10H', category: 'Interrupts', flags: 'IF TF', cycles: '51', summary: 'Software interrupt. INT 21H supports AH=02H (char), AH=09H (string $), AH=4CH (exit). INT 20H halts.', example: 'MOV AH, 09H ; INT 21H' },
    { mnemonic: 'REP MOVSB / STOSB / LODSB', syntax: 'REP MOVSB / STOSB / LODSB', category: 'Strings', flags: 'None', cycles: '9 + 17/rep', summary: 'Block string transfer between DS:SI and ES:DI, advancing by ±1 based on DF.', example: 'CLD ; REP MOVSB' },
    { mnemonic: 'CLC / STC / CLD / STD', syntax: 'CLC|STC|CMC|CLD|STD|CLI|STI', category: 'Flag Control', flags: 'CF / DF / IF', cycles: '2', summary: 'Clear, set, or complement Carry, Direction, or Interrupt flags.', example: 'CLD' }
];

const REG16_SET = new Set(['AX', 'BX', 'CX', 'DX', 'SP', 'BP', 'SI', 'DI']);
const REG8_SET = new Set(['AL', 'AH', 'BL', 'BH', 'CL', 'CH', 'DL', 'DH']);
const SEG_SET = new Set(['CS', 'DS', 'ES', 'SS']);

const ALL_MNEMONICS = new Set([
    'MOV', 'XCHG', 'LEA', 'PUSH', 'POP', 'PUSHF', 'POPF', 'LAHF', 'SAHF', 'CBW', 'CWD', 'XLAT',
    'ADD', 'ADC', 'SUB', 'SBB', 'INC', 'DEC', 'NEG', 'CMP', 'MUL', 'IMUL', 'DIV', 'IDIV', 'DAA', 'DAS', 'AAA', 'AAS',
    'AND', 'OR', 'XOR', 'NOT', 'TEST',
    'SHL', 'SAL', 'SHR', 'SAR', 'ROL', 'ROR', 'RCL', 'RCR',
    'JMP', 'JE', 'JZ', 'JNE', 'JNZ', 'JC', 'JB', 'JNAE', 'JNC', 'JAE', 'JNB',
    'JA', 'JNBE', 'JBE', 'JNA', 'JG', 'JNLE', 'JGE', 'JNL', 'JL', 'JNGE', 'JLE', 'JNG',
    'JS', 'JNS', 'JO', 'JNO', 'JP', 'JPE', 'JNP', 'JPO', 'JCXZ',
    'LOOP', 'LOOPE', 'LOOPZ', 'LOOPNE', 'LOOPNZ',
    'CALL', 'RET', 'RETN', 'INT', 'IRET',
    'MOVSB', 'MOVSW', 'STOSB', 'STOSW', 'LODSB', 'LODSW', 'CMPSB', 'SCASB',
    'CLC', 'STC', 'CMC', 'CLD', 'STD', 'CLI', 'STI', 'NOP', 'HLT'
]);

const PREFIX_SET = new Set(['REP', 'REPE', 'REPZ', 'REPNE', 'REPNZ']);

export function packFlags8086(f: Flags8086): number {
    return (
        0xf002 |
        (f.CF ? 0x0001 : 0) |
        (f.PF ? 0x0004 : 0) |
        (f.AF ? 0x0010 : 0) |
        (f.ZF ? 0x0040 : 0) |
        (f.SF ? 0x0080 : 0) |
        (f.TF ? 0x0100 : 0) |
        (f.IF ? 0x0200 : 0) |
        (f.DF ? 0x0400 : 0) |
        (f.OF ? 0x0800 : 0)
    ) & 0xffff;
}

export function unpackFlags8086(val: number): Flags8086 {
    return {
        CF: (val & 0x0001) !== 0,
        PF: (val & 0x0004) !== 0,
        AF: (val & 0x0010) !== 0,
        ZF: (val & 0x0040) !== 0,
        SF: (val & 0x0080) !== 0,
        TF: (val & 0x0100) !== 0,
        IF: (val & 0x0200) !== 0,
        DF: (val & 0x0400) !== 0,
        OF: (val & 0x0800) !== 0
    };
}

export function physicalAddress8086(seg: number, off: number): number {
    return (((seg & 0xffff) << 4) + (off & 0xffff)) & 0xfffff;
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

export function createInitialState8086(assembled?: AssembleResult8086): CpuState8086 {
    const memory = new Uint8Array(1048576);
    if (assembled) {
        memory.set(assembled.memory);
    }
    const cs = assembled ? assembled.codeSeg : 0x0700;
    const ds = assembled ? assembled.dataSeg : 0x0700;
    return {
        AX: 0,
        BX: 0,
        CX: 0,
        DX: 0,
        SP: 0xfffe,
        BP: 0,
        SI: 0,
        DI: 0,
        IP: assembled ? assembled.startIP : 0x0100,
        CS: cs,
        DS: ds,
        ES: ds,
        SS: cs,
        flags: {
            CF: false, PF: false, AF: false, ZF: false, SF: false,
            TF: false, IF: true, DF: false, OF: false
        },
        memory,
        consoleOutput: '',
        consoleInput: '',
        halted: false,
        exitCode: null,
        cycles: 0,
        instructionsExecuted: 0,
        lastChangedRegs: [],
        lastChangedMem: [],
        runtimeError: null
    };
}

export function cloneState8086(s: CpuState8086): CpuState8086 {
    return {
        ...s,
        flags: { ...s.flags },
        memory: new Uint8Array(s.memory),
        lastChangedRegs: [...s.lastChangedRegs],
        lastChangedMem: [...s.lastChangedMem]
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
    let parenDepth = 0;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === "'" && !inDouble) {
            inSingle = !inSingle;
            cur += ch;
        } else if (ch === '"' && !inSingle) {
            inDouble = !inDouble;
            cur += ch;
        } else if (!inSingle && !inDouble) {
            if (ch === '(') parenDepth++;
            else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
            if (ch === ',' && parenDepth === 0) {
                out.push(cur.trim());
                cur = '';
                continue;
            }
            cur += ch;
        } else {
            cur += ch;
        }
    }
    if (cur.trim().length > 0) out.push(cur.trim());
    return out;
}

function parseNumber8086(token: string, symbols: Record<string, number>, currentIp: number): number | null {
    const raw = token.trim();
    if (!raw) return null;
    if (raw === '$') return currentIp;
    if (raw.length === 3 && ((raw[0] === "'" && raw[2] === "'") || (raw[0] === '"' && raw[2] === '"'))) {
        return raw.charCodeAt(1);
    }
    const offsetMatch = raw.match(/^OFFSET\s+([A-Za-z_][A-Za-z0-9_]*)$/i);
    if (offsetMatch) {
        const sym = offsetMatch[1].toUpperCase();
        return sym in symbols ? symbols[sym] : null;
    }

    const exprMatch = raw.match(/^(.+?)\s*([+-])\s*([^+-]+)$/);
    if (exprMatch && !/^[+-]/.test(raw)) {
        const left = parseNumber8086(exprMatch[1], symbols, currentIp);
        const right = parseNumber8086(exprMatch[3], symbols, currentIp);
        if (left !== null && right !== null) {
            return exprMatch[2] === '+' ? left + right : left - right;
        }
    }

    const upper = raw.toUpperCase();
    if (upper in symbols) return symbols[upper];
    if (/^[+-]?0X[0-9A-F]+$/.test(upper)) return parseInt(upper, 16);
    if (/^[+-]?[0-9][0-9A-F]*H$/.test(upper)) return parseInt(upper.slice(0, -1), 16);
    if (/^[+-]?[01]+B$/.test(upper)) return parseInt(upper.slice(0, -1), 2);
    if (/^[+-]?\d+$/.test(upper)) return parseInt(upper, 10);
    return null;
}

function expandDataItems(mnemonic: 'DB' | 'DW', operands: string[], symbols: Record<string, number>, ip: number): { bytes: number[]; error?: string } {
    const bytes: number[] = [];
    for (const op of operands) {
        const dupMatch = op.match(/^(\d+|[0-9A-Fa-f]+[Hh]|0[xX][0-9A-Fa-f]+)\s+DUP\s*\((.+)\)$/i);
        if (dupMatch) {
            const count = parseNumber8086(dupMatch[1], symbols, ip);
            if (count === null || count < 0 || count > 4096) {
                return { bytes: [], error: `Invalid DUP count "${dupMatch[1]}".` };
            }
            const inner = dupMatch[2].trim();
            const innerOps = splitOperands(inner);
            for (let c = 0; c < count; c++) {
                const sub = expandDataItems(mnemonic, innerOps, symbols, ip);
                if (sub.error) return sub;
                bytes.push(...sub.bytes);
            }
            continue;
        }

        if (op === '?') {
            bytes.push(0);
            if (mnemonic === 'DW') bytes.push(0);
            continue;
        }

        if ((op.startsWith("'") && op.endsWith("'") && op.length >= 2) ||
            (op.startsWith('"') && op.endsWith('"') && op.length >= 2)) {
            const inner = op.slice(1, -1);
            if (mnemonic === 'DB') {
                for (let i = 0; i < inner.length; i++) bytes.push(inner.charCodeAt(i) & 0xff);
            } else {
                const val = inner.length === 1 ? inner.charCodeAt(0) : ((inner.charCodeAt(1) << 8) | inner.charCodeAt(0));
                bytes.push(val & 0xff, (val >> 8) & 0xff);
            }
            continue;
        }

        const val = parseNumber8086(op, symbols, ip);
        if (val === null) return { bytes: [], error: `Invalid ${mnemonic} value "${op}".` };
        if (mnemonic === 'DB') {
            bytes.push(val & 0xff);
        } else {
            bytes.push(val & 0xff, (val >> 8) & 0xff);
        }
    }
    return { bytes };
}

function estimateInstSize8086(mnemonic: string, operands: string[], hasPrefix: boolean): number {
    let base = 2;
    if (['NOP', 'HLT', 'RET', 'RETN', 'IRET', 'PUSHF', 'POPF', 'LAHF', 'SAHF', 'CBW', 'CWD', 'XLAT',
        'CLC', 'STC', 'CMC', 'CLD', 'STD', 'CLI', 'STI', 'DAA', 'DAS', 'AAA', 'AAS',
        'MOVSB', 'MOVSW', 'STOSB', 'STOSW', 'LODSB', 'LODSW', 'CMPSB', 'SCASB'].includes(mnemonic)) {
        base = 1;
    } else if (mnemonic === 'PUSH' || mnemonic === 'POP') {
        base = 1;
    } else if (mnemonic === 'CALL' || mnemonic === 'JMP') {
        base = 3;
    } else if (operands.some(o => o.includes('['))) {
        base = 3;
    } else if (operands.length === 2) {
        const op1 = operands[0].toUpperCase();
        if (REG16_SET.has(op1) && !REG16_SET.has(operands[1].toUpperCase())) base = 3;
    }
    return base + (hasPrefix ? 1 : 0);
}

interface ParsedLine8086 {
    lineNum: number;
    raw: string;
    label: string | null;
    prefix: 'REP' | 'REPE' | 'REPNE' | null;
    mnemonic: string | null;
    operands: string[];
}

function parseSource8086(source: string): ParsedLine8086[] {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const out: ParsedLine8086[] = [];

    for (let idx = 0; idx < lines.length; idx++) {
        const lineNum = idx + 1;
        const clean = stripComment(lines[idx]).trim();
        if (!clean) continue;

        let rest = clean;
        let label: string | null = null;

        // Check label with colon (ignore segment override like DS:[...])
        const labelColon = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/);
        if (labelColon && !SEG_SET.has(labelColon[1].toUpperCase())) {
            label = labelColon[1].toUpperCase();
            rest = labelColon[2].trim();
        }

        // Check "SYM EQU val" or "VAR DB ..." or "VAR DW ..." without colon
        if (!label) {
            const dataDef = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(EQU|DB|DW)\s+(.+)$/i);
            if (dataDef) {
                const mn = dataDef[2].toUpperCase();
                out.push({
                    lineNum,
                    raw: lines[idx],
                    label: dataDef[1].toUpperCase(),
                    prefix: null,
                    mnemonic: mn,
                    operands: mn === 'EQU' ? [dataDef[3].trim()] : splitOperands(dataDef[3].trim())
                });
                continue;
            }
        }

        if (!rest) {
            out.push({ lineNum, raw: lines[idx], label, prefix: null, mnemonic: null, operands: [] });
            continue;
        }

        let prefix: 'REP' | 'REPE' | 'REPNE' | null = null;
        const firstSpace = rest.search(/\s/);
        let firstWord = (firstSpace === -1 ? rest : rest.slice(0, firstSpace)).toUpperCase();
        let afterFirst = firstSpace === -1 ? '' : rest.slice(firstSpace + 1).trim();

        if (PREFIX_SET.has(firstWord) && afterFirst) {
            prefix = firstWord === 'REP' ? 'REP' : (firstWord === 'REPE' || firstWord === 'REPZ') ? 'REPE' : 'REPNE';
            const nextSpace = afterFirst.search(/\s/);
            firstWord = (nextSpace === -1 ? afterFirst : afterFirst.slice(0, nextSpace)).toUpperCase();
            afterFirst = nextSpace === -1 ? '' : afterFirst.slice(nextSpace + 1).trim();
        }

        const operands = afterFirst ? splitOperands(afterFirst) : [];
        out.push({ lineNum, raw: lines[idx], label, prefix, mnemonic: firstWord, operands });
    }
    return out;
}

export function assemble8086(source: string): AssembleResult8086 {
    const parsed = parseSource8086(source);
    const diagnostics: Diagnostic8086[] = [];
    const symbols: Record<string, number> = {};
    const dataSizes: Record<string, 1 | 2> = {};
    const memory = new Uint8Array(1048576);
    const instructions: Record<number, DecodedInst8086> = {};
    const lineToAddr: Record<number, number> = {};
    const addrToLine: Record<number, number> = {};
    const listing: ListingEntry8086[] = [];

    const codeSeg = 0x0700;
    const dataSeg = 0x0700;
    const IGNORED_DIRECTIVES = new Set(['.MODEL', '.STACK', '.DATA', '.CODE', 'PROC', 'ENDP', 'ASSUME', 'SEGMENT', 'ENDS']);

    // Pass 1: symbols and addresses
    let ip = 0x0100;
    let startIP: number | null = null;
    let ended = false;

    for (const item of parsed) {
        if (ended) {
            diagnostics.push({ line: item.lineNum, severity: 'warning', message: 'Code after END directive is ignored.' });
            continue;
        }
        if (item.mnemonic && IGNORED_DIRECTIVES.has(item.mnemonic)) continue;
        if (item.mnemonic === 'EQU') {
            if (!item.label || item.operands.length !== 1) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: 'EQU requires a symbol and numeric value.' });
                continue;
            }
            const val = parseNumber8086(item.operands[0], symbols, ip);
            if (val === null) diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid EQU value "${item.operands[0]}".` });
            else symbols[item.label] = val & 0xffff;
            continue;
        }
        if (item.mnemonic === 'ORG') {
            const val = parseNumber8086(item.operands[0] ?? '', symbols, ip);
            if (item.operands.length !== 1 || val === null || val < 0 || val > 0xffff) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid ORG address "${item.operands[0] ?? ''}".` });
            } else {
                ip = val;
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
                symbols[item.label] = ip;
            }
        }
        if (!item.mnemonic) continue;

        if (item.mnemonic === 'DB' || item.mnemonic === 'DW') {
            if (item.label) dataSizes[item.label] = item.mnemonic === 'DB' ? 1 : 2;
            const expanded = expandDataItems(item.mnemonic, item.operands, symbols, ip);
            if (expanded.error) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: expanded.error });
            } else {
                ip = (ip + expanded.bytes.length) & 0xffff;
            }
            continue;
        }

        if (!ALL_MNEMONICS.has(item.mnemonic)) {
            diagnostics.push({ line: item.lineNum, severity: 'error', message: `Unknown 8086 instruction "${item.mnemonic}".` });
            continue;
        }

        if (startIP === null) startIP = ip;
        const sz = estimateInstSize8086(item.mnemonic, item.operands, item.prefix !== null);
        ip = (ip + sz) & 0xffff;
    }

    // Pass 2: emit data bytes & decoded instructions
    ip = 0x0100;
    ended = false;
    let totalBytes = 0;

    for (const item of parsed) {
        if (ended) continue;
        if (item.mnemonic && IGNORED_DIRECTIVES.has(item.mnemonic)) continue;
        if (item.mnemonic === 'EQU') continue;
        if (item.mnemonic === 'ORG') {
            const val = parseNumber8086(item.operands[0] ?? '', symbols, ip);
            if (val !== null && val >= 0 && val <= 0xffff) ip = val;
            continue;
        }
        if (item.mnemonic === 'END') {
            ended = true;
            continue;
        }
        if (!item.mnemonic) continue;

        if (item.mnemonic === 'DB' || item.mnemonic === 'DW') {
            const expanded = expandDataItems(item.mnemonic, item.operands, symbols, ip);
            if (!expanded.error) {
                const startAddr = ip;
                for (let i = 0; i < expanded.bytes.length; i++) {
                    const phys = physicalAddress8086(dataSeg, (startAddr + i) & 0xffff);
                    memory[phys] = expanded.bytes[i];
                }
                listing.push({ address: startAddr, size: expanded.bytes.length, line: item.lineNum, source: item.raw.trim(), kind: 'data' });
                totalBytes += expanded.bytes.length;
                ip = (ip + expanded.bytes.length) & 0xffff;
            }
            continue;
        }

        if (!ALL_MNEMONICS.has(item.mnemonic)) continue;

        const addr = ip;
        const sz = estimateInstSize8086(item.mnemonic, item.operands, item.prefix !== null);
        const inst: DecodedInst8086 = {
            address: addr,
            size: sz,
            line: item.lineNum,
            source: item.raw.trim(),
            prefix: item.prefix,
            mnemonic: item.mnemonic,
            operands: item.operands
        };
        instructions[addr] = inst;
        lineToAddr[item.lineNum] = addr;
        addrToLine[addr] = item.lineNum;

        // Place recognizable marker bytes in CS:IP memory so hex dump reflects code occupancy
        const phys = physicalAddress8086(codeSeg, addr);
        memory[phys] = item.mnemonic === 'HLT' ? 0xf4 : item.mnemonic === 'INT' ? 0xcd : item.mnemonic === 'RET' ? 0xc3 : 0x90;

        listing.push({ address: addr, size: sz, line: item.lineNum, source: item.raw.trim(), kind: 'code' });
        totalBytes += sz;
        ip = (ip + sz) & 0xffff;
    }

    const ok = diagnostics.every(d => d.severity !== 'error');
    return {
        ok,
        memory,
        startIP: startIP ?? 0x0100,
        codeSeg,
        dataSeg,
        totalBytes,
        symbols,
        dataSizes,
        instructions,
        lineToAddr,
        addrToLine,
        listing,
        diagnostics
    };
}

// ============================================================================
// OPERAND RESOLUTION & EXECUTION ENGINE
// ============================================================================

type ResolvedOperand =
    | { kind: 'reg16'; name: string }
    | { kind: 'reg8'; name: string }
    | { kind: 'seg'; name: string }
    | { kind: 'imm'; value: number }
    | { kind: 'mem'; seg: number; offset: number; size: 1 | 2 | null };

function getRegVal(s: CpuState8086, name: string): number {
    switch (name) {
        case 'AX': return s.AX;
        case 'BX': return s.BX;
        case 'CX': return s.CX;
        case 'DX': return s.DX;
        case 'SP': return s.SP;
        case 'BP': return s.BP;
        case 'SI': return s.SI;
        case 'DI': return s.DI;
        case 'CS': return s.CS;
        case 'DS': return s.DS;
        case 'ES': return s.ES;
        case 'SS': return s.SS;
        case 'AL': return s.AX & 0xff;
        case 'AH': return (s.AX >> 8) & 0xff;
        case 'BL': return s.BX & 0xff;
        case 'BH': return (s.BX >> 8) & 0xff;
        case 'CL': return s.CX & 0xff;
        case 'CH': return (s.CX >> 8) & 0xff;
        case 'DL': return s.DX & 0xff;
        case 'DH': return (s.DX >> 8) & 0xff;
        default: return 0;
    }
}

function setRegVal(s: CpuState8086, name: string, val: number, markReg: (r: string) => void) {
    const v16 = val & 0xffff;
    const v8 = val & 0xff;
    switch (name) {
        case 'AX': s.AX = v16; markReg('AX'); break;
        case 'BX': s.BX = v16; markReg('BX'); break;
        case 'CX': s.CX = v16; markReg('CX'); break;
        case 'DX': s.DX = v16; markReg('DX'); break;
        case 'SP': s.SP = v16; markReg('SP'); break;
        case 'BP': s.BP = v16; markReg('BP'); break;
        case 'SI': s.SI = v16; markReg('SI'); break;
        case 'DI': s.DI = v16; markReg('DI'); break;
        case 'CS': s.CS = v16; markReg('CS'); break;
        case 'DS': s.DS = v16; markReg('DS'); break;
        case 'ES': s.ES = v16; markReg('ES'); break;
        case 'SS': s.SS = v16; markReg('SS'); break;
        case 'AL': s.AX = (s.AX & 0xff00) | v8; markReg('AX'); break;
        case 'AH': s.AX = (s.AX & 0x00ff) | (v8 << 8); markReg('AX'); break;
        case 'BL': s.BX = (s.BX & 0xff00) | v8; markReg('BX'); break;
        case 'BH': s.BX = (s.BX & 0x00ff) | (v8 << 8); markReg('BX'); break;
        case 'CL': s.CX = (s.CX & 0xff00) | v8; markReg('CX'); break;
        case 'CH': s.CX = (s.CX & 0x00ff) | (v8 << 8); markReg('CX'); break;
        case 'DL': s.DX = (s.DX & 0xff00) | v8; markReg('DX'); break;
        case 'DH': s.DX = (s.DX & 0x00ff) | (v8 << 8); markReg('DX'); break;
    }
}

function resolveOperand(raw: string, s: CpuState8086, prog: AssembleResult8086): ResolvedOperand | null {
    let str = raw.trim();
    if (!str) return null;

    let sizeHint: 1 | 2 | null = null;
    const ptrMatch = str.match(/^(BYTE|WORD)\s+PTR\s+(.+)$/i);
    if (ptrMatch) {
        sizeHint = ptrMatch[1].toUpperCase() === 'BYTE' ? 1 : 2;
        str = ptrMatch[2].trim();
    }

    const upper = str.toUpperCase();
    if (REG16_SET.has(upper)) return { kind: 'reg16', name: upper };
    if (REG8_SET.has(upper)) return { kind: 'reg8', name: upper };
    if (SEG_SET.has(upper)) return { kind: 'seg', name: upper };

    // Memory operand: optional seg override + [expr] or sym[expr]
    const memMatch = str.match(/^(?:(CS|DS|ES|SS)\s*:\s*)?(?:([A-Za-z_][A-Za-z0-9_]*)\s*)?\[([^\]]+)\]$/i);
    if (memMatch) {
        const segOverride = memMatch[1] ? memMatch[1].toUpperCase() : null;
        const prefixSym = memMatch[2] ? memMatch[2].toUpperCase() : null;
        const inner = memMatch[3].trim();

        let offset = 0;
        let usesBP = false;

        if (prefixSym) {
            if (!(prefixSym in prog.symbols)) return null;
            offset += prog.symbols[prefixSym];
            if (!sizeHint && prefixSym in prog.dataSizes) sizeHint = prog.dataSizes[prefixSym];
        }

        // Tokenize inner by + and -
        const terms = inner.replace(/\s+/g, '').match(/[+-]?[^+-]+/g) ?? [];
        for (const term of terms) {
            const sign = term.startsWith('-') ? -1 : 1;
            const body = term.replace(/^[+-]/, '');
            const u = body.toUpperCase();
            if (u === 'BX') offset += sign * s.BX;
            else if (u === 'BP') { offset += sign * s.BP; usesBP = true; }
            else if (u === 'SI') offset += sign * s.SI;
            else if (u === 'DI') offset += sign * s.DI;
            else {
                const n = parseNumber8086(body, prog.symbols, s.IP);
                if (n === null) return null;
                offset += sign * n;
                if (!sizeHint && u in prog.dataSizes) sizeHint = prog.dataSizes[u];
            }
        }

        const seg = segOverride ? getRegVal(s, segOverride) : (usesBP ? s.SS : s.DS);
        return { kind: 'mem', seg, offset: offset & 0xffff, size: sizeHint };
    }

    // Immediate or symbol
    const num = parseNumber8086(str, prog.symbols, s.IP);
    if (num !== null) return { kind: 'imm', value: num };

    return null;
}

export function step8086(state: CpuState8086, prog: AssembleResult8086): CpuState8086 {
    const s = cloneState8086(state);
    s.lastChangedRegs = [];
    s.lastChangedMem = [];
    s.runtimeError = null;

    if (s.halted) return s;

    const inst = prog.instructions[s.IP];
    if (!inst) {
        s.halted = true;
        return s;
    }

    const markReg = (r: string) => {
        if (!s.lastChangedRegs.includes(r)) s.lastChangedRegs.push(r);
    };
    const readByte = (seg: number, off: number) => s.memory[physicalAddress8086(seg, off)];
    const readWord = (seg: number, off: number) => {
        const lo = readByte(seg, off);
        const hi = readByte(seg, (off + 1) & 0xffff);
        return (hi << 8) | lo;
    };
    const writeByte = (seg: number, off: number, val: number) => {
        const p = physicalAddress8086(seg, off);
        s.memory[p] = val & 0xff;
        if (!s.lastChangedMem.includes(p)) s.lastChangedMem.push(p);
    };
    const writeWord = (seg: number, off: number, val: number) => {
        writeByte(seg, off, val & 0xff);
        writeByte(seg, (off + 1) & 0xffff, (val >> 8) & 0xff);
    };
    const push16 = (val: number) => {
        s.SP = (s.SP - 2) & 0xffff;
        writeWord(s.SS, s.SP, val & 0xffff);
        markReg('SP');
    };
    const pop16 = () => {
        const v = readWord(s.SS, s.SP);
        s.SP = (s.SP + 2) & 0xffff;
        markReg('SP');
        return v;
    };

    const nextIP = (s.IP + inst.size) & 0xffff;
    s.IP = nextIP;

    const readOp = (op: ResolvedOperand, size: 1 | 2): number => {
        if (op.kind === 'reg8' || op.kind === 'reg16' || op.kind === 'seg') return getRegVal(s, op.name);
        if (op.kind === 'imm') return size === 1 ? (op.value & 0xff) : (op.value & 0xffff);
        return size === 1 ? readByte(op.seg, op.offset) : readWord(op.seg, op.offset);
    };
    const writeOp = (op: ResolvedOperand, size: 1 | 2, val: number) => {
        if (op.kind === 'reg8' || op.kind === 'reg16' || op.kind === 'seg') {
            setRegVal(s, op.name, val, markReg);
        } else if (op.kind === 'mem') {
            if (size === 1) writeByte(op.seg, op.offset, val);
            else writeWord(op.seg, op.offset, val);
        }
    };
    const inferSize = (a: ResolvedOperand | null, b: ResolvedOperand | null = null): 1 | 2 => {
        if (a?.kind === 'reg8' || b?.kind === 'reg8') return 1;
        if (a?.kind === 'reg16' || a?.kind === 'seg' || b?.kind === 'reg16' || b?.kind === 'seg') return 2;
        if (a?.kind === 'mem' && a.size) return a.size;
        if (b?.kind === 'mem' && b.size) return b.size;
        return 2;
    };

    const setSZP = (val: number, size: 1 | 2) => {
        const mask = size === 1 ? 0xff : 0xffff;
        const signBit = size === 1 ? 0x80 : 0x8000;
        const v = val & mask;
        s.flags.ZF = v === 0;
        s.flags.SF = (v & signBit) !== 0;
        s.flags.PF = evenParity(v & 0xff);
    };

    const addOp = (a: number, b: number, carryIn: number, size: 1 | 2): number => {
        const mask = size === 1 ? 0xff : 0xffff;
        const signBit = size === 1 ? 0x80 : 0x8000;
        const ua = a & mask;
        const ub = b & mask;
        const full = ua + ub + carryIn;
        const res = full & mask;
        s.flags.CF = full > mask;
        s.flags.AF = ((ua & 0x0f) + (ub & 0x0f) + carryIn) > 0x0f;
        s.flags.OF = (((~(ua ^ ub)) & (ua ^ res)) & signBit) !== 0;
        setSZP(res, size);
        return res;
    };

    const subOp = (a: number, b: number, borrowIn: number, size: 1 | 2): number => {
        const mask = size === 1 ? 0xff : 0xffff;
        const signBit = size === 1 ? 0x80 : 0x8000;
        const ua = a & mask;
        const ub = b & mask;
        const full = ua - ub - borrowIn;
        const res = full & mask;
        s.flags.CF = full < 0;
        s.flags.AF = ((ua & 0x0f) - (ub & 0x0f) - borrowIn) < 0;
        s.flags.OF = (((ua ^ ub) & (ua ^ res)) & signBit) !== 0;
        setSZP(res, size);
        return res;
    };

    const mn = inst.mnemonic;
    const ops = inst.operands;
    let cycles = 4;

    const op0 = ops[0] ? resolveOperand(ops[0], s, prog) : null;
    const op1 = ops[1] ? resolveOperand(ops[1], s, prog) : null;

    // String instructions with optional REP prefix
    if (['MOVSB', 'MOVSW', 'STOSB', 'STOSW', 'LODSB', 'LODSW', 'CMPSB', 'SCASB'].includes(mn)) {
        const stepDir = s.flags.DF ? -1 : 1;
        const unit = mn.endsWith('W') ? 2 : 1;
        const repeat = inst.prefix !== null;
        let count = repeat ? s.CX : 1;
        let safety = 0;

        while (count > 0 && safety < 65536) {
            safety++;
            if (mn === 'MOVSB') writeByte(s.ES, s.DI, readByte(s.DS, s.SI));
            else if (mn === 'MOVSW') writeWord(s.ES, s.DI, readWord(s.DS, s.SI));
            else if (mn === 'STOSB') writeByte(s.ES, s.DI, s.AX & 0xff);
            else if (mn === 'STOSW') writeWord(s.ES, s.DI, s.AX);
            else if (mn === 'LODSB') { s.AX = (s.AX & 0xff00) | readByte(s.DS, s.SI); markReg('AX'); }
            else if (mn === 'LODSW') { s.AX = readWord(s.DS, s.SI); markReg('AX'); }
            else if (mn === 'CMPSB') subOp(readByte(s.DS, s.SI), readByte(s.ES, s.DI), 0, 1);
            else if (mn === 'SCASB') subOp(s.AX & 0xff, readByte(s.ES, s.DI), 0, 1);

            if (mn.startsWith('MOVS') || mn.startsWith('LODS') || mn.startsWith('CMPS')) {
                s.SI = (s.SI + stepDir * unit) & 0xffff;
                markReg('SI');
            }
            if (mn.startsWith('MOVS') || mn.startsWith('STOS') || mn.startsWith('CMPS') || mn.startsWith('SCAS')) {
                s.DI = (s.DI + stepDir * unit) & 0xffff;
                markReg('DI');
            }

            if (repeat) {
                s.CX = (s.CX - 1) & 0xffff;
                markReg('CX');
                count = s.CX;
                if (mn === 'CMPSB' || mn === 'SCASB') {
                    if (inst.prefix === 'REPE' && !s.flags.ZF) break;
                    if (inst.prefix === 'REPNE' && s.flags.ZF) break;
                }
            } else {
                break;
            }
        }
        cycles = 9 + safety * 10;
    } else {
        switch (mn) {
            case 'NOP': cycles = 3; break;
            case 'HLT': s.halted = true; cycles = 2; break;
            case 'CLC': s.flags.CF = false; cycles = 2; break;
            case 'STC': s.flags.CF = true; cycles = 2; break;
            case 'CMC': s.flags.CF = !s.flags.CF; cycles = 2; break;
            case 'CLD': s.flags.DF = false; cycles = 2; break;
            case 'STD': s.flags.DF = true; cycles = 2; break;
            case 'CLI': s.flags.IF = false; cycles = 2; break;
            case 'STI': s.flags.IF = true; cycles = 2; break;
            case 'PUSHF': push16(packFlags8086(s.flags)); cycles = 10; break;
            case 'POPF': s.flags = unpackFlags8086(pop16()); cycles = 8; break;
            case 'LAHF': setRegVal(s, 'AH', packFlags8086(s.flags) & 0xff, markReg); cycles = 4; break;
            case 'SAHF': {
                const ah = (s.AX >> 8) & 0xff;
                s.flags.SF = (ah & 0x80) !== 0;
                s.flags.ZF = (ah & 0x40) !== 0;
                s.flags.AF = (ah & 0x10) !== 0;
                s.flags.PF = (ah & 0x04) !== 0;
                s.flags.CF = (ah & 0x01) !== 0;
                cycles = 4;
                break;
            }
            case 'CBW': {
                const al = s.AX & 0xff;
                s.AX = (al & 0x80) ? (0xff00 | al) : al;
                markReg('AX');
                cycles = 2;
                break;
            }
            case 'CWD': {
                s.DX = (s.AX & 0x8000) ? 0xffff : 0x0000;
                markReg('DX');
                cycles = 5;
                break;
            }
            case 'XLAT': {
                const v = readByte(s.DS, (s.BX + (s.AX & 0xff)) & 0xffff);
                setRegVal(s, 'AL', v, markReg);
                cycles = 11;
                break;
            }
            case 'MOV': {
                if (op0 && op1) {
                    const sz = inferSize(op0, op1);
                    writeOp(op0, sz, readOp(op1, sz));
                }
                cycles = 4;
                break;
            }
            case 'XCHG': {
                if (op0 && op1) {
                    const sz = inferSize(op0, op1);
                    const v0 = readOp(op0, sz);
                    const v1 = readOp(op1, sz);
                    writeOp(op0, sz, v1);
                    writeOp(op1, sz, v0);
                }
                cycles = 4;
                break;
            }
            case 'LEA': {
                if (op0 && op1 && op1.kind === 'mem') {
                    writeOp(op0, 2, op1.offset);
                }
                cycles = 4;
                break;
            }
            case 'PUSH': {
                if (op0) push16(readOp(op0, 2));
                cycles = 11;
                break;
            }
            case 'POP': {
                if (op0) writeOp(op0, 2, pop16());
                cycles = 8;
                break;
            }
            case 'ADD':
            case 'ADC': {
                if (op0 && op1) {
                    const sz = inferSize(op0, op1);
                    const res = addOp(readOp(op0, sz), readOp(op1, sz), mn === 'ADC' && s.flags.CF ? 1 : 0, sz);
                    writeOp(op0, sz, res);
                }
                break;
            }
            case 'SUB':
            case 'SBB': {
                if (op0 && op1) {
                    const sz = inferSize(op0, op1);
                    const res = subOp(readOp(op0, sz), readOp(op1, sz), mn === 'SBB' && s.flags.CF ? 1 : 0, sz);
                    writeOp(op0, sz, res);
                }
                break;
            }
            case 'CMP': {
                if (op0 && op1) {
                    const sz = inferSize(op0, op1);
                    subOp(readOp(op0, sz), readOp(op1, sz), 0, sz);
                }
                break;
            }
            case 'INC': {
                if (op0) {
                    const sz = inferSize(op0);
                    const oldCF = s.flags.CF;
                    const res = addOp(readOp(op0, sz), 1, 0, sz);
                    s.flags.CF = oldCF;
                    writeOp(op0, sz, res);
                }
                cycles = 3;
                break;
            }
            case 'DEC': {
                if (op0) {
                    const sz = inferSize(op0);
                    const oldCF = s.flags.CF;
                    const res = subOp(readOp(op0, sz), 1, 0, sz);
                    s.flags.CF = oldCF;
                    writeOp(op0, sz, res);
                }
                cycles = 3;
                break;
            }
            case 'NEG': {
                if (op0) {
                    const sz = inferSize(op0);
                    const v = readOp(op0, sz);
                    const res = subOp(0, v, 0, sz);
                    s.flags.CF = v !== 0;
                    writeOp(op0, sz, res);
                }
                break;
            }
            case 'MUL': {
                if (op0) {
                    const sz = inferSize(op0);
                    const src = readOp(op0, sz);
                    if (sz === 1) {
                        const prod = (s.AX & 0xff) * src;
                        s.AX = prod & 0xffff;
                        s.flags.CF = s.flags.OF = (s.AX & 0xff00) !== 0;
                        markReg('AX');
                    } else {
                        const prod = s.AX * src;
                        s.AX = prod & 0xffff;
                        s.DX = (prod >>> 16) & 0xffff;
                        s.flags.CF = s.flags.OF = s.DX !== 0;
                        markReg('AX'); markReg('DX');
                    }
                }
                cycles = 118;
                break;
            }
            case 'IMUL': {
                if (op0) {
                    const sz = inferSize(op0);
                    const raw = readOp(op0, sz);
                    if (sz === 1) {
                        const a = ((s.AX & 0xff) << 24) >> 24;
                        const b = (raw << 24) >> 24;
                        const prod = a * b;
                        s.AX = prod & 0xffff;
                        const signExt = (((s.AX & 0xff) << 24) >> 24) === ((s.AX << 16) >> 16);
                        s.flags.CF = s.flags.OF = !signExt;
                        markReg('AX');
                    } else {
                        const a = (s.AX << 16) >> 16;
                        const b = (raw << 16) >> 16;
                        const prod = a * b;
                        s.AX = prod & 0xffff;
                        s.DX = (prod >> 16) & 0xffff;
                        const signExt = ((s.AX & 0x8000) ? 0xffff : 0x0000) === s.DX;
                        s.flags.CF = s.flags.OF = !signExt;
                        markReg('AX'); markReg('DX');
                    }
                }
                cycles = 128;
                break;
            }
            case 'DIV': {
                if (op0) {
                    const sz = inferSize(op0);
                    const divisor = readOp(op0, sz);
                    if (divisor === 0) {
                        s.runtimeError = 'Division by zero (INT 0).';
                        s.halted = true;
                    } else if (sz === 1) {
                        const q = Math.floor(s.AX / divisor);
                        const r = s.AX % divisor;
                        if (q > 0xff) { s.runtimeError = 'Division overflow (8-bit quotient > FFH).'; s.halted = true; }
                        else { s.AX = ((r & 0xff) << 8) | (q & 0xff); markReg('AX'); }
                    } else {
                        const dividend = ((s.DX << 16) >>> 0) + s.AX;
                        const q = Math.floor(dividend / divisor);
                        const r = dividend % divisor;
                        if (q > 0xffff) { s.runtimeError = 'Division overflow (16-bit quotient > FFFFH).'; s.halted = true; }
                        else { s.AX = q & 0xffff; s.DX = r & 0xffff; markReg('AX'); markReg('DX'); }
                    }
                }
                cycles = 144;
                break;
            }
            case 'IDIV': {
                if (op0) {
                    const sz = inferSize(op0);
                    const raw = readOp(op0, sz);
                    const divisor = sz === 1 ? ((raw << 24) >> 24) : ((raw << 16) >> 16);
                    if (divisor === 0) {
                        s.runtimeError = 'Signed division by zero (INT 0).';
                        s.halted = true;
                    } else if (sz === 1) {
                        const dividend = (s.AX << 16) >> 16;
                        const q = Math.trunc(dividend / divisor);
                        const r = dividend % divisor;
                        if (q < -128 || q > 127) { s.runtimeError = 'Signed division overflow.'; s.halted = true; }
                        else { s.AX = ((r & 0xff) << 8) | (q & 0xff); markReg('AX'); }
                    } else {
                        const dividend = ((s.DX << 16) >> 0) | s.AX;
                        const q = Math.trunc(dividend / divisor);
                        const r = dividend % divisor;
                        if (q < -32768 || q > 32767) { s.runtimeError = 'Signed division overflow.'; s.halted = true; }
                        else { s.AX = q & 0xffff; s.DX = r & 0xffff; markReg('AX'); markReg('DX'); }
                    }
                }
                cycles = 165;
                break;
            }
            case 'AND':
            case 'OR':
            case 'XOR':
            case 'TEST': {
                if (op0 && op1) {
                    const sz = inferSize(op0, op1);
                    const a = readOp(op0, sz);
                    const b = readOp(op1, sz);
                    const res = mn === 'OR' ? (a | b) : mn === 'XOR' ? (a ^ b) : (a & b);
                    s.flags.CF = false;
                    s.flags.OF = false;
                    setSZP(res, sz);
                    if (mn !== 'TEST') writeOp(op0, sz, res);
                }
                break;
            }
            case 'NOT': {
                if (op0) {
                    const sz = inferSize(op0);
                    writeOp(op0, sz, ~readOp(op0, sz));
                }
                break;
            }
            case 'SHL':
            case 'SAL':
            case 'SHR':
            case 'SAR':
            case 'ROL':
            case 'ROR':
            case 'RCL':
            case 'RCR': {
                if (op0 && op1) {
                    const sz = inferSize(op0);
                    const bits = sz === 1 ? 8 : 16;
                    const mask = sz === 1 ? 0xff : 0xffff;
                    const msb = 1 << (bits - 1);
                    let val = readOp(op0, sz) & mask;
                    const cnt = (op1.kind === 'reg8' && op1.name === 'CL') ? (s.CX & 0x1f) : (readOp(op1, 1) & 0x1f);
                    for (let i = 0; i < cnt; i++) {
                        if (mn === 'SHL' || mn === 'SAL') {
                            s.flags.CF = (val & msb) !== 0;
                            val = (val << 1) & mask;
                        } else if (mn === 'SHR') {
                            s.flags.CF = (val & 1) !== 0;
                            val = val >>> 1;
                        } else if (mn === 'SAR') {
                            s.flags.CF = (val & 1) !== 0;
                            val = (val >>> 1) | (val & msb);
                        } else if (mn === 'ROL') {
                            const b = (val & msb) ? 1 : 0;
                            s.flags.CF = b === 1;
                            val = ((val << 1) | b) & mask;
                        } else if (mn === 'ROR') {
                            const b = val & 1;
                            s.flags.CF = b === 1;
                            val = (val >>> 1) | (b << (bits - 1));
                        } else if (mn === 'RCL') {
                            const oldCF = s.flags.CF ? 1 : 0;
                            s.flags.CF = (val & msb) !== 0;
                            val = ((val << 1) | oldCF) & mask;
                        } else if (mn === 'RCR') {
                            const oldCF = s.flags.CF ? 1 : 0;
                            s.flags.CF = (val & 1) !== 0;
                            val = (val >>> 1) | (oldCF << (bits - 1));
                        }
                    }
                    if (cnt > 0 && (mn === 'SHL' || mn === 'SAL' || mn === 'SHR' || mn === 'SAR')) {
                        setSZP(val, sz);
                    }
                    writeOp(op0, sz, val);
                }
                break;
            }
            case 'DAA': {
                let al = s.AX & 0xff;
                const oldAL = al;
                const oldCF = s.flags.CF;
                if ((al & 0x0f) > 9 || s.flags.AF) { al = (al + 6) & 0xff; s.flags.AF = true; } else s.flags.AF = false;
                if (oldAL > 0x99 || oldCF) { al = (al + 0x60) & 0xff; s.flags.CF = true; } else s.flags.CF = false;
                setRegVal(s, 'AL', al, markReg);
                setSZP(al, 1);
                break;
            }
            case 'DAS': {
                let al = s.AX & 0xff;
                const oldAL = al;
                const oldCF = s.flags.CF;
                if ((al & 0x0f) > 9 || s.flags.AF) { al = (al - 6) & 0xff; s.flags.AF = true; } else s.flags.AF = false;
                if (oldAL > 0x99 || oldCF) { al = (al - 0x60) & 0xff; s.flags.CF = true; } else s.flags.CF = false;
                setRegVal(s, 'AL', al, markReg);
                setSZP(al, 1);
                break;
            }
            case 'AAA': {
                let al = s.AX & 0xff;
                let ah = (s.AX >> 8) & 0xff;
                if ((al & 0x0f) > 9 || s.flags.AF) {
                    al = (al + 6) & 0x0f;
                    ah = (ah + 1) & 0xff;
                    s.flags.AF = s.flags.CF = true;
                } else {
                    al &= 0x0f;
                    s.flags.AF = s.flags.CF = false;
                }
                s.AX = (ah << 8) | al;
                markReg('AX');
                break;
            }
            case 'AAS': {
                let al = s.AX & 0xff;
                let ah = (s.AX >> 8) & 0xff;
                if ((al & 0x0f) > 9 || s.flags.AF) {
                    al = (al - 6) & 0x0f;
                    ah = (ah - 1) & 0xff;
                    s.flags.AF = s.flags.CF = true;
                } else {
                    al &= 0x0f;
                    s.flags.AF = s.flags.CF = false;
                }
                s.AX = (ah << 8) | al;
                markReg('AX');
                break;
            }
            case 'JMP': {
                if (op0) s.IP = readOp(op0, 2) & 0xffff;
                cycles = 15;
                break;
            }
            case 'CALL': {
                if (op0) {
                    const target = readOp(op0, 2) & 0xffff;
                    push16(s.IP);
                    s.IP = target;
                }
                cycles = 19;
                break;
            }
            case 'RET':
            case 'RETN': {
                const retAddr = pop16();
                if (op0 && op0.kind === 'imm') {
                    s.SP = (s.SP + op0.value) & 0xffff;
                    markReg('SP');
                }
                s.IP = retAddr;
                cycles = 16;
                break;
            }
            case 'IRET': {
                s.IP = pop16();
                s.CS = pop16();
                s.flags = unpackFlags8086(pop16());
                markReg('CS');
                cycles = 24;
                break;
            }
            case 'LOOP':
            case 'LOOPE':
            case 'LOOPZ':
            case 'LOOPNE':
            case 'LOOPNZ': {
                s.CX = (s.CX - 1) & 0xffff;
                markReg('CX');
                const cond = mn === 'LOOP'
                    ? s.CX !== 0
                    : (mn === 'LOOPE' || mn === 'LOOPZ')
                        ? (s.CX !== 0 && s.flags.ZF)
                        : (s.CX !== 0 && !s.flags.ZF);
                if (cond && op0) s.IP = readOp(op0, 2) & 0xffff;
                cycles = 17;
                break;
            }
            case 'INT': {
                const vec = op0 ? (readOp(op0, 1) & 0xff) : 0;
                cycles = 51;
                if (vec === 0x20) {
                    s.halted = true;
                    s.exitCode = 0;
                } else if (vec === 0x21) {
                    const ah = (s.AX >> 8) & 0xff;
                    if (ah === 0x02) {
                        const ch = String.fromCharCode(s.DX & 0xff);
                        s.consoleOutput += ch;
                    } else if (ah === 0x09) {
                        let off = s.DX;
                        let out = '';
                        for (let i = 0; i < 4096; i++) {
                            const b = readByte(s.DS, off);
                            if (b === 0x24) break; // '$'
                            out += String.fromCharCode(b);
                            off = (off + 1) & 0xffff;
                        }
                        s.consoleOutput += out;
                    } else if (ah === 0x01 || ah === 0x08) {
                        const ch = s.consoleInput.length > 0 ? s.consoleInput.charCodeAt(0) : 0x0d;
                        if (s.consoleInput.length > 0) s.consoleInput = s.consoleInput.slice(1);
                        setRegVal(s, 'AL', ch, markReg);
                        if (ah === 0x01) s.consoleOutput += String.fromCharCode(ch);
                    } else if (ah === 0x4c) {
                        s.halted = true;
                        s.exitCode = s.AX & 0xff;
                    }
                } else if (vec === 0x10) {
                    const ah = (s.AX >> 8) & 0xff;
                    if (ah === 0x0e) {
                        s.consoleOutput += String.fromCharCode(s.AX & 0xff);
                    }
                }
                break;
            }
            default: {
                // Conditional jumps
                const f = s.flags;
                let take = false;
                if (mn === 'JE' || mn === 'JZ') take = f.ZF;
                else if (mn === 'JNE' || mn === 'JNZ') take = !f.ZF;
                else if (mn === 'JC' || mn === 'JB' || mn === 'JNAE') take = f.CF;
                else if (mn === 'JNC' || mn === 'JAE' || mn === 'JNB') take = !f.CF;
                else if (mn === 'JA' || mn === 'JNBE') take = !f.CF && !f.ZF;
                else if (mn === 'JBE' || mn === 'JNA') take = f.CF || f.ZF;
                else if (mn === 'JG' || mn === 'JNLE') take = !f.ZF && (f.SF === f.OF);
                else if (mn === 'JGE' || mn === 'JNL') take = f.SF === f.OF;
                else if (mn === 'JL' || mn === 'JNGE') take = f.SF !== f.OF;
                else if (mn === 'JLE' || mn === 'JNG') take = f.ZF || (f.SF !== f.OF);
                else if (mn === 'JS') take = f.SF;
                else if (mn === 'JNS') take = !f.SF;
                else if (mn === 'JO') take = f.OF;
                else if (mn === 'JNO') take = !f.OF;
                else if (mn === 'JP' || mn === 'JPE') take = f.PF;
                else if (mn === 'JNP' || mn === 'JPO') take = !f.PF;
                else if (mn === 'JCXZ') take = s.CX === 0;

                if (take && op0) {
                    s.IP = readOp(op0, 2) & 0xffff;
                    cycles = 16;
                } else {
                    cycles = 4;
                }
                break;
            }
        }
    }

    s.cycles += cycles;
    s.instructionsExecuted += 1;
    return s;
}
