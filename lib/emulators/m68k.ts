export interface M68kDiagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export type M68kSize = 'B' | 'W' | 'L';

export interface M68kInstruction {
    addr: number;
    line: number;
    op: string;
    size: M68kSize;
    args: string[];
    raw: string;
}

export interface AssembledM68k {
    ok: boolean;
    startAddr: number;
    instructions: M68kInstruction[];
    addrToInst: Record<number, M68kInstruction>;
    labels: Record<string, number>;
    memoryInit: Record<number, number>; // Big-endian byte map
    diagnostics: M68kDiagnostic[];
    totalBytes: number;
}

export interface M68kFlags {
    S: boolean; // Supervisor mode (SR bit 13)
    X: boolean; // Extend (CCR bit 4)
    N: boolean; // Negative (CCR bit 3)
    Z: boolean; // Zero (CCR bit 2)
    V: boolean; // Overflow (CCR bit 1)
    C: boolean; // Carry (CCR bit 0)
}

export interface M68kState {
    D: Uint32Array;       // D0-D7
    A: Uint32Array;       // A0-A7 (A7 mirrors active stack pointer)
    usp: number;          // User Stack Pointer
    ssp: number;          // Supervisor Stack Pointer
    pc: number;
    flags: M68kFlags;
    memory: Uint8Array;   // 64KB big-endian address space ($0000-$FFFF)
    consoleOut: string;
    cycles: number;
    halted: boolean;
    lastChangedD: number | null;
    lastChangedA: number | null;
    lastChangedMem: number | null;
    program: AssembledM68k;
}

export const ISA_M68K = [
    { mnemonic: 'MOVE.B/.W/.L src, dst', category: 'Data Move', flags: 'N Z 0 0', desc: 'Move byte, word, or longword between registers and big-endian memory.' },
    { mnemonic: 'MOVEQ #imm8, Dn', category: 'Data Move', flags: 'N Z 0 0', desc: 'Move sign-extended 8-bit immediate quickly into 32-bit data register Dn.' },
    { mnemonic: 'LEA ea, An', category: 'Data Move', flags: '—', desc: 'Load Effective Address of label or expression into address register An.' },
    { mnemonic: 'ADD / ADDI / ADDQ', category: 'Arithmetic', flags: 'X N Z V C', desc: 'Add source to destination (.B, .W, or .L).' },
    { mnemonic: 'SUB / SUBI / SUBQ', category: 'Arithmetic', flags: 'X N Z V C', desc: 'Subtract source from destination (.B, .W, or .L).' },
    { mnemonic: 'MULU / MULS / DIVU', category: 'Arithmetic', flags: 'N Z V 0', desc: '16×16→32-bit multiply and 32÷16-bit unsigned divide (rem:quot in Dn).' },
    { mnemonic: 'AND / OR / EOR / NOT', category: 'Bitwise', flags: 'N Z 0 0', desc: 'Bitwise logical operations on .B, .W, or .L operands.' },
    { mnemonic: 'LSL / LSR / ASL / ASR / ROL / ROR', category: 'Shift', flags: 'X N Z V C', desc: 'Bitwise shifts and rotates.' },
    { mnemonic: 'SWAP Dn / EXT Dn / CLR / NEG', category: 'Data Ops', flags: 'N Z 0 0', desc: 'Swap upper/lower 16-bit halves, sign-extend, clear, or negate.' },
    { mnemonic: 'CMP / CMPI / TST', category: 'Compare', flags: 'N Z V C', desc: 'Compare dst - src or test operand against 0 to update CCR flags.' },
    { mnemonic: 'BRA / Bcc label', category: 'Branch', flags: '—', desc: 'Unconditional or conditional branch (BEQ, BNE, BGT, BGE, BLT, BLE, BHI, BLS, BCC, BCS, BMI, BPL).' },
    { mnemonic: 'DBRA / DBF Dn, label', category: 'Branch', flags: '—', desc: 'Decrement low word of Dn and branch until Dn.W == -1.' },
    { mnemonic: 'BSR / JSR / RTS', category: 'Subroutine', flags: '—', desc: 'Push 32-bit return PC onto active stack (A7) and jump; RTS pops PC.' },
    { mnemonic: 'TRAP #0 / STOP / NOP', category: 'System', flags: '—', desc: 'TRAP #0: D0=0 halt, D0=1 print D1 int, D0=2 print D1 char, D0=3 print string @ A1.' }
];

export const PRESETS_M68K: Record<string, { label: string; code: string }> = {
    hello_trap: {
        label: 'Hello 68000 (TRAP #0)',
        code: `; Motorola 68000 Hello World & Number Output
; TRAP #0: D0=3 prints string at A1, D0=1 prints D1, D0=0 halts
        ORG     $1000
        LEA     MSG, A1         ; Load address of greeting
        MOVEQ   #3, D0          ; Syscall 3: print string
        TRAP    #0

        MOVE.L  #$0010, D1
        ADD.L   #$0020, D1      ; D1 = 0x30 (48)
        MOVEQ   #1, D0          ; Syscall 1: print signed integer
        TRAP    #0

        MOVEQ   #0, D0          ; Syscall 0: halt
        TRAP    #0

MSG:    DC.B    "Motorola 68000 Big-Endian! 16 + 32 = ", 0`
    },
    big_endian_copy: {
        label: 'Big-Endian Memory & (A0)+',
        code: `; Store 32-bit $DEADBEEF & $CAFEBABE in Big-Endian RAM
; Uses post-increment (A0)+ addressing mode
        ORG     $1000
        LEA     $2000, A0       ; Destination buffer at $2000
        MOVE.L  #$DEADBEEF, (A0)+
        MOVE.L  #$CAFEBABE, (A0)+
        MOVE.W  #$1234, (A0)+

        LEA     $2000, A1       ; Read back first longword
        MOVE.L  (A1)+, D0       ; D0 = $DEADBEEF
        SWAP    D0              ; D0 = $BEEFDEAD
        MOVE.L  D0, (A0)        ; Store swapped longword at $200A

        MOVEQ   #0, D0
        TRAP    #0`
    },
    fibonacci_bsr: {
        label: 'Fibonacci via BSR / RTS Stack',
        code: `; Compute Fibonacci(10) = 55 using BSR / RTS & A7 stack
        ORG     $1000
        MOVEQ   #10, D0         ; N = 10
        BSR     FIB             ; Result returned in D1
        MOVE.L  D1, $2000       ; Save 55 ($00000037) in big-endian RAM

        MOVEQ   #1, D0          ; Print D1 to console
        TRAP    #0
        MOVEQ   #0, D0
        TRAP    #0

FIB:
        MOVE.L  D2, -(A7)       ; Push D2 onto stack
        MOVE.L  D3, -(A7)       ; Push D3 onto stack
        MOVEQ   #0, D1          ; a = 0
        MOVEQ   #1, D2          ; b = 1
FIB_LP:
        TST.L   D0
        BEQ     FIB_DONE
        MOVE.L  D1, D3
        ADD.L   D2, D3          ; next = a + b
        MOVE.L  D2, D1          ; a = b
        MOVE.L  D3, D2          ; b = next
        SUBQ.L  #1, D0
        BRA     FIB_LP
FIB_DONE:
        MOVE.L  (A7)+, D3       ; Pop D3
        MOVE.L  (A7)+, D2       ; Pop D2
        RTS`
    },
    dbra_sum: {
        label: 'Array Sum with DBRA Loop',
        code: `; Sum 5 big-endian 16-bit words using (A0)+ and DBRA
        ORG     $1000
        LEA     DATA, A0        ; Pointer to word array
        MOVEQ   #4, D2          ; DBRA runs D2+1 = 5 times
        CLR.L   D1              ; Running sum = 0
LOOP:
        CLR.L   D3
        MOVE.W  (A0)+, D3       ; Fetch next 16-bit big-endian word
        ADD.L   D3, D1
        DBRA    D2, LOOP

        MOVE.L  D1, $2000       ; Store 150 ($00000096) at $2000
        MOVEQ   #1, D0          ; Print 150
        TRAP    #0
        MOVEQ   #0, D0
        TRAP    #0

DATA:   DC.W    10, 20, 30, 40, 50`
    },
    mulu_factorial: {
        label: 'Factorial 6! (MULU)',
        code: `; Compute 6! = 720 using MULU.W
        ORG     $1000
        MOVEQ   #6, D2          ; N = 6
        MOVEQ   #1, D1          ; acc = 1
FACT_LP:
        CMP.W   #1, D2
        BLE     FACT_DONE
        MULU.W  D2, D1          ; D1 = D1 * D2
        SUBQ.W  #1, D2
        BRA     FACT_LP
FACT_DONE:
        MOVE.L  D1, $2000       ; Store 720 ($02D0) in RAM
        MOVEQ   #1, D0          ; Print 720
        TRAP    #0
        MOVEQ   #0, D0
        TRAP    #0`
    }
};

const VALID_M68K_OPS = new Set([
    'MOVE', 'MOVEQ', 'MOVEA', 'LEA', 'EXG',
    'ADD', 'ADDI', 'ADDQ', 'ADDA',
    'SUB', 'SUBI', 'SUBQ', 'SUBA',
    'MULU', 'MULS', 'DIVU',
    'AND', 'ANDI', 'OR', 'ORI', 'EOR', 'EORI', 'NOT',
    'LSL', 'LSR', 'ASL', 'ASR', 'ROL', 'ROR',
    'SWAP', 'EXT', 'CLR', 'NEG', 'TST', 'CMP', 'CMPI', 'CMPA',
    'BRA', 'BSR', 'JMP', 'JSR', 'RTS',
    'BEQ', 'BNE', 'BGT', 'BGE', 'BLT', 'BLE', 'BHI', 'BLS', 'BCC', 'BCS', 'BMI', 'BPL', 'BVC', 'BVS',
    'DBRA', 'DBF',
    'TRAP', 'NOP', 'STOP'
]);

const BRANCH_M68K_OPS = new Set([
    'BRA', 'BSR', 'JMP', 'JSR',
    'BEQ', 'BNE', 'BGT', 'BGE', 'BLT', 'BLE', 'BHI', 'BLS', 'BCC', 'BCS', 'BMI', 'BPL', 'BVC', 'BVS'
]);

function parseM68kNum(raw: string, labels: Record<string, number>): number | null {
    let s = raw.trim();
    if (s.startsWith('#')) s = s.slice(1).trim();
    if (!s) return null;
    if (labels[s.toUpperCase()] !== undefined) return labels[s.toUpperCase()];
    if (/^-?\$[0-9a-f]+$/i.test(s)) {
        const neg = s.startsWith('-');
        const v = parseInt(s.replace(/^-?\$/, ''), 16);
        return neg ? -v : v;
    }
    if (/^-?0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (/^%[01]+$/.test(s)) return parseInt(s.slice(1), 2);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

function splitM68kArgs(argStr: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    let paren = 0;
    for (let i = 0; i < argStr.length; i++) {
        const ch = argStr[i];
        if (ch === '"' && argStr[i - 1] !== '\\') inQuotes = !inQuotes;
        if (!inQuotes) {
            if (ch === '(') paren++;
            else if (ch === ')') paren = Math.max(0, paren - 1);
            if (ch === ',' && paren === 0) {
                if (cur.trim()) out.push(cur.trim());
                cur = '';
                continue;
            }
        }
        cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

export function assembleM68k(source: string): AssembledM68k {
    const lines = source.split(/\r?\n/);
    const labels: Record<string, number> = {};
    const diagnostics: M68kDiagnostic[] = [];
    const memoryInit: Record<number, number> = {};
    const parsed: Array<{ addr: number; line: number; op: string; size: M68kSize; args: string[]; raw: string }> = [];

    let pc = 0x1000;
    let startAddr = 0x1000;
    let sawStart = false;

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const raw = lines[i];

        // Strip comment outside quotes
        let inQuotes = false;
        let commentIdx = -1;
        for (let c = 0; c < raw.length; c++) {
            if (raw[c] === '"' && raw[c - 1] !== '\\') inQuotes = !inQuotes;
            else if ((raw[c] === ';' || (raw[c] === '*' && c === 0)) && !inQuotes) {
                commentIdx = c;
                break;
            }
        }
        let rest = (commentIdx === -1 ? raw : raw.slice(0, commentIdx)).trim();
        if (!rest) continue;

        const labelMatch = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(rest);
        if (labelMatch) {
            labels[labelMatch[1].toUpperCase()] = pc;
            rest = labelMatch[2].trim();
            if (!rest) continue;
        }

        const spaceIdx = rest.search(/\s/);
        const head = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toUpperCase();
        const argStr = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1).trim();

        if (head === 'ORG' || head === '.ORG') {
            const v = parseM68kNum(argStr, labels);
            if (v === null || v < 0 || v > 0xffff) {
                diagnostics.push({ line: lineNum, message: `Invalid ORG address "${argStr}"`, severity: 'error' });
            } else {
                pc = v & 0xffff;
                if (!sawStart) startAddr = pc;
            }
            continue;
        }
        if (head === 'END' || head === '.END') break;

        if (head === 'DC.B' || head === 'DC.W' || head === 'DC.L') {
            const items = splitM68kArgs(argStr);
            for (const item of items) {
                if (item.startsWith('"') && item.endsWith('"')) {
                    const str = item.slice(1, -1).replace(/\\n/g, '\n');
                    for (let k = 0; k < str.length; k++) {
                        memoryInit[pc & 0xffff] = str.charCodeAt(k) & 0xff;
                        pc = (pc + 1) & 0xffff;
                    }
                } else {
                    const v = parseM68kNum(item, labels) ?? 0;
                    if (head === 'DC.B') {
                        memoryInit[pc & 0xffff] = v & 0xff;
                        pc = (pc + 1) & 0xffff;
                    } else if (head === 'DC.W') {
                        memoryInit[pc & 0xffff] = (v >>> 8) & 0xff;
                        memoryInit[(pc + 1) & 0xffff] = v & 0xff;
                        pc = (pc + 2) & 0xffff;
                    } else {
                        memoryInit[pc & 0xffff] = (v >>> 24) & 0xff;
                        memoryInit[(pc + 1) & 0xffff] = (v >>> 16) & 0xff;
                        memoryInit[(pc + 2) & 0xffff] = (v >>> 8) & 0xff;
                        memoryInit[(pc + 3) & 0xffff] = v & 0xff;
                        pc = (pc + 4) & 0xffff;
                    }
                }
            }
            if (pc & 1) pc = (pc + 1) & 0xffff; // Keep instructions word-aligned
            continue;
        }

        let op = head;
        let size: M68kSize = 'W';
        const dotIdx = head.indexOf('.');
        if (dotIdx !== -1) {
            op = head.slice(0, dotIdx);
            const suf = head.slice(dotIdx + 1);
            if (suf === 'B' || suf === 'W' || suf === 'L') size = suf;
            else if (suf === 'S') size = 'W'; // short branch suffix
            else {
                diagnostics.push({ line: lineNum, message: `Invalid size suffix ".${suf}" on ${op}`, severity: 'error' });
                continue;
            }
        } else if (op === 'MOVEQ' || op === 'LEA') {
            size = 'L';
        }

        if (!VALID_M68K_OPS.has(op)) {
            diagnostics.push({ line: lineNum, message: `Unknown 68000 instruction "${head}"`, severity: 'error' });
            continue;
        }

        if (!sawStart) {
            startAddr = pc;
            sawStart = true;
        }

        const args = argStr ? splitM68kArgs(argStr) : [];
        parsed.push({ addr: pc, line: lineNum, op, size, args, raw });
        pc = (pc + 4) & 0xffff;
    }

    const instructions: M68kInstruction[] = [];
    const addrToInst: Record<number, M68kInstruction> = {};

    for (const item of parsed) {
        if (BRANCH_M68K_OPS.has(item.op)) {
            const target = item.args[0];
            if (!target || parseM68kNum(target, labels) === null) {
                diagnostics.push({ line: item.line, message: `Undefined branch target "${target ?? ''}"`, severity: 'error' });
                continue;
            }
        } else if (item.op === 'DBRA' || item.op === 'DBF') {
            const target = item.args[1];
            if (!target || parseM68kNum(target, labels) === null) {
                diagnostics.push({ line: item.line, message: `Undefined DBRA target "${target ?? ''}"`, severity: 'error' });
                continue;
            }
        }
        instructions.push(item);
        addrToInst[item.addr] = item;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        startAddr,
        instructions,
        addrToInst,
        labels,
        memoryInit,
        diagnostics,
        totalBytes: instructions.length * 4 + Object.keys(memoryInit).length
    };
}

export function createInitialM68kState(program: AssembledM68k): M68kState {
    const D = new Uint32Array(8);
    const A = new Uint32Array(8);
    const usp = 0xe000;
    const ssp = 0xf000;
    A[7] = ssp; // Start in Supervisor mode

    const memory = new Uint8Array(65536);
    for (const [addrStr, byte] of Object.entries(program.memoryInit)) {
        memory[Number(addrStr) & 0xffff] = byte & 0xff;
    }

    return {
        D,
        A,
        usp,
        ssp,
        pc: program.startAddr & 0xffff,
        flags: { S: true, X: false, N: false, Z: false, V: false, C: false },
        memory,
        consoleOut: '',
        cycles: 0,
        halted: !program.ok || program.instructions.length === 0,
        lastChangedD: null,
        lastChangedA: null,
        lastChangedMem: null,
        program
    };
}

export function cloneM68kState(s: M68kState): M68kState {
    return {
        ...s,
        D: new Uint32Array(s.D),
        A: new Uint32Array(s.A),
        flags: { ...s.flags },
        memory: new Uint8Array(s.memory)
    };
}

export function toggleM68kSupervisor(s: M68kState): M68kState {
    const next = cloneM68kState(s);
    if (next.flags.S) {
        next.ssp = next.A[7];
        next.flags.S = false;
        next.A[7] = next.usp;
    } else {
        next.usp = next.A[7];
        next.flags.S = true;
        next.A[7] = next.ssp;
    }
    return next;
}

function sizeBytes(size: M68kSize): number {
    return size === 'B' ? 1 : size === 'W' ? 2 : 4;
}

function sizeMask(size: M68kSize): number {
    return size === 'B' ? 0xff : size === 'W' ? 0xffff : 0xffffffff;
}

function sizeSignBit(size: M68kSize): number {
    return size === 'B' ? 0x80 : size === 'W' ? 0x8000 : 0x80000000;
}

function toSigned(val: number, size: M68kSize): number {
    const m = sizeMask(size);
    const v = (val & m) >>> 0;
    if (size === 'B') return v >= 0x80 ? v - 0x100 : v;
    if (size === 'W') return v >= 0x8000 ? v - 0x10000 : v;
    return v | 0;
}

function readBigEndian(mem: Uint8Array, addr: number, size: M68kSize): number {
    const a = addr & 0xffff;
    if (size === 'B') return mem[a];
    if (size === 'W') return (mem[a] << 8) | mem[(a + 1) & 0xffff];
    return (
        (mem[a] << 24) |
        (mem[(a + 1) & 0xffff] << 16) |
        (mem[(a + 2) & 0xffff] << 8) |
        mem[(a + 3) & 0xffff]
    ) >>> 0;
}

function writeBigEndian(s: M68kState, addr: number, val: number, size: M68kSize) {
    const a = addr & 0xffff;
    if (size === 'B') {
        s.memory[a] = val & 0xff;
    } else if (size === 'W') {
        s.memory[a] = (val >>> 8) & 0xff;
        s.memory[(a + 1) & 0xffff] = val & 0xff;
    } else {
        s.memory[a] = (val >>> 24) & 0xff;
        s.memory[(a + 1) & 0xffff] = (val >>> 16) & 0xff;
        s.memory[(a + 2) & 0xffff] = (val >>> 8) & 0xff;
        s.memory[(a + 3) & 0xffff] = val & 0xff;
    }
    s.lastChangedMem = a;
}

function syncActiveStack(s: M68kState) {
    if (s.flags.S) s.ssp = s.A[7];
    else s.usp = s.A[7];
}

function setDataReg(s: M68kState, idx: number, val: number, size: M68kSize) {
    if (size === 'B') s.D[idx] = ((s.D[idx] & 0xffffff00) | (val & 0xff)) >>> 0;
    else if (size === 'W') s.D[idx] = ((s.D[idx] & 0xffff0000) | (val & 0xffff)) >>> 0;
    else s.D[idx] = val >>> 0;
    s.lastChangedD = idx;
}

function setNZ(s: M68kState, val: number, size: M68kSize) {
    const v = (val & sizeMask(size)) >>> 0;
    s.flags.N = (v & sizeSignBit(size)) !== 0;
    s.flags.Z = v === 0;
}

interface ResolvedEA {
    read: () => number;
    write: (val: number) => void;
    addr?: number;
}

function resolveEA(s: M68kState, expr: string, size: M68kSize): ResolvedEA {
    const e = expr.trim();
    const up = e.toUpperCase();

    // Immediate #val
    if (e.startsWith('#')) {
        const v = (parseM68kNum(e, s.program.labels) ?? 0) >>> 0;
        return { read: () => (v & sizeMask(size)) >>> 0, write: () => {} };
    }

    // Data register D0-D7
    const dm = /^D([0-7])$/.exec(up);
    if (dm) {
        const idx = parseInt(dm[1], 10);
        return {
            read: () => (s.D[idx] & sizeMask(size)) >>> 0,
            write: (v) => setDataReg(s, idx, v, size)
        };
    }

    // Address register A0-A7 or SP
    const am = /^(?:A([0-7])|SP)$/.exec(up);
    if (am) {
        const idx = am[1] !== undefined ? parseInt(am[1], 10) : 7;
        return {
            read: () => (s.A[idx] & sizeMask(size)) >>> 0,
            write: (v) => {
                s.A[idx] = (size === 'W' ? toSigned(v, 'W') : v) >>> 0;
                s.lastChangedA = idx;
                if (idx === 7) syncActiveStack(s);
            }
        };
    }

    // Post-increment (An)+
    const post = /^\((?:A([0-7])|SP)\)\+$/.exec(up);
    if (post) {
        const idx = post[1] !== undefined ? parseInt(post[1], 10) : 7;
        const step = idx === 7 && size === 'B' ? 2 : sizeBytes(size);
        const addr = s.A[idx] & 0xffff;
        s.A[idx] = (s.A[idx] + step) >>> 0;
        s.lastChangedA = idx;
        if (idx === 7) syncActiveStack(s);
        return {
            addr,
            read: () => readBigEndian(s.memory, addr, size),
            write: (v) => writeBigEndian(s, addr, v, size)
        };
    }

    // Pre-decrement -(An)
    const pre = /^-\((?:A([0-7])|SP)\)$/.exec(up);
    if (pre) {
        const idx = pre[1] !== undefined ? parseInt(pre[1], 10) : 7;
        const step = idx === 7 && size === 'B' ? 2 : sizeBytes(size);
        s.A[idx] = (s.A[idx] - step) >>> 0;
        s.lastChangedA = idx;
        if (idx === 7) syncActiveStack(s);
        const addr = s.A[idx] & 0xffff;
        return {
            addr,
            read: () => readBigEndian(s.memory, addr, size),
            write: (v) => writeBigEndian(s, addr, v, size)
        };
    }

    // Indirect (An) or displacement d(An)
    const disp = /^([^()]*)\((?:A([0-7])|SP)\)$/.exec(up);
    if (disp) {
        const off = disp[1].trim() ? (parseM68kNum(disp[1].trim(), s.program.labels) ?? 0) : 0;
        const idx = disp[2] !== undefined ? parseInt(disp[2], 10) : 7;
        const addr = (s.A[idx] + off) & 0xffff;
        return {
            addr,
            read: () => readBigEndian(s.memory, addr, size),
            write: (v) => writeBigEndian(s, addr, v, size)
        };
    }

    // Absolute address or label
    const absAddr = (parseM68kNum(e, s.program.labels) ?? 0) & 0xffff;
    return {
        addr: absAddr,
        read: () => readBigEndian(s.memory, absAddr, size),
        write: (v) => writeBigEndian(s, absAddr, v, size)
    };
}

function checkM68kCond(op: string, f: M68kFlags): boolean {
    switch (op) {
        case 'BRA': return true;
        case 'BEQ': return f.Z;
        case 'BNE': return !f.Z;
        case 'BCC': return !f.C;
        case 'BCS': return f.C;
        case 'BVC': return !f.V;
        case 'BVS': return f.V;
        case 'BPL': return !f.N;
        case 'BMI': return f.N;
        case 'BHI': return !f.C && !f.Z;
        case 'BLS': return f.C || f.Z;
        case 'BGE': return f.N === f.V;
        case 'BLT': return f.N !== f.V;
        case 'BGT': return !f.Z && f.N === f.V;
        case 'BLE': return f.Z || f.N !== f.V;
        default: return false;
    }
}

export function stepM68k(prev: M68kState): M68kState {
    if (prev.halted) return prev;
    const s = cloneM68kState(prev);
    s.lastChangedD = null;
    s.lastChangedA = null;
    s.lastChangedMem = null;

    const inst = s.program.addrToInst[s.pc & 0xffff];
    if (!inst) {
        s.halted = true;
        return s;
    }

    const nextPc = (s.pc + 4) & 0xffff;
    s.pc = nextPc;
    const { op, size, args } = inst;
    let cycles = 4;

    switch (op) {
        case 'MOVE':
        case 'MOVEA': {
            const src = resolveEA(s, args[0], size);
            const val = src.read();
            const dst = resolveEA(s, args[1], size);
            dst.write(val);
            if (op === 'MOVE') {
                setNZ(s, val, size);
                s.flags.V = false;
                s.flags.C = false;
            }
            break;
        }
        case 'MOVEQ': {
            const v = toSigned(parseM68kNum(args[0], s.program.labels) ?? 0, 'B') >>> 0;
            const dst = resolveEA(s, args[1], 'L');
            dst.write(v);
            setNZ(s, v, 'L');
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'LEA': {
            const src = resolveEA(s, args[0], 'L');
            const dst = resolveEA(s, args[1], 'L');
            dst.write(src.addr ?? 0);
            break;
        }
        case 'ADD':
        case 'ADDI':
        case 'ADDQ':
        case 'ADDA': {
            const src = resolveEA(s, args[0], size);
            const dst = resolveEA(s, args[1], size);
            const a = dst.read();
            const b = src.read();
            const full = a + b;
            const res = (full & sizeMask(size)) >>> 0;
            dst.write(res);
            if (op !== 'ADDA') {
                setNZ(s, res, size);
                const carry = full > sizeMask(size);
                s.flags.C = carry;
                s.flags.X = carry;
                const sa = toSigned(a, size);
                const sb = toSigned(b, size);
                const sr = toSigned(res, size);
                s.flags.V = (sa >= 0 && sb >= 0 && sr < 0) || (sa < 0 && sb < 0 && sr >= 0);
            }
            break;
        }
        case 'SUB':
        case 'SUBI':
        case 'SUBQ':
        case 'SUBA': {
            const src = resolveEA(s, args[0], size);
            const dst = resolveEA(s, args[1], size);
            const a = dst.read();
            const b = src.read();
            const res = ((a - b) & sizeMask(size)) >>> 0;
            dst.write(res);
            if (op !== 'SUBA') {
                setNZ(s, res, size);
                const borrow = b > a;
                s.flags.C = borrow;
                s.flags.X = borrow;
                const sa = toSigned(a, size);
                const sb = toSigned(b, size);
                const sr = toSigned(res, size);
                s.flags.V = (sa >= 0 && sb < 0 && sr < 0) || (sa < 0 && sb >= 0 && sr >= 0);
            }
            break;
        }
        case 'MULU':
        case 'MULS': {
            cycles = 38;
            const src = resolveEA(s, args[0], 'W').read();
            const dst = resolveEA(s, args[1], 'L');
            const dstLow = dst.read() & 0xffff;
            const res = op === 'MULU'
                ? ((src & 0xffff) * dstLow) >>> 0
                : Math.imul(toSigned(src, 'W'), toSigned(dstLow, 'W')) >>> 0;
            dst.write(res);
            setNZ(s, res, 'L');
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'DIVU': {
            cycles = 76;
            const divisor = resolveEA(s, args[0], 'W').read() & 0xffff;
            const dst = resolveEA(s, args[1], 'L');
            if (divisor !== 0) {
                const dividend = dst.read() >>> 0;
                const quot = Math.floor(dividend / divisor) & 0xffff;
                const rem = (dividend % divisor) & 0xffff;
                const packed = ((rem << 16) | quot) >>> 0;
                dst.write(packed);
                setNZ(s, quot, 'W');
                s.flags.V = false;
                s.flags.C = false;
            }
            break;
        }
        case 'AND':
        case 'ANDI': {
            const res = (resolveEA(s, args[0], size).read() & resolveEA(s, args[1], size).read()) >>> 0;
            resolveEA(s, args[1], size).write(res);
            setNZ(s, res, size);
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'OR':
        case 'ORI': {
            const res = (resolveEA(s, args[0], size).read() | resolveEA(s, args[1], size).read()) >>> 0;
            resolveEA(s, args[1], size).write(res);
            setNZ(s, res, size);
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'EOR':
        case 'EORI': {
            const res = (resolveEA(s, args[0], size).read() ^ resolveEA(s, args[1], size).read()) >>> 0;
            resolveEA(s, args[1], size).write(res);
            setNZ(s, res, size);
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'NOT': {
            const dst = resolveEA(s, args[0], size);
            const res = (~dst.read() & sizeMask(size)) >>> 0;
            dst.write(res);
            setNZ(s, res, size);
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'CLR': {
            resolveEA(s, args[0], size).write(0);
            s.flags.N = false;
            s.flags.Z = true;
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'NEG': {
            const dst = resolveEA(s, args[0], size);
            const v = dst.read();
            const res = ((-v) & sizeMask(size)) >>> 0;
            dst.write(res);
            setNZ(s, res, size);
            s.flags.C = v !== 0;
            s.flags.X = v !== 0;
            break;
        }
        case 'SWAP': {
            const dst = resolveEA(s, args[0], 'L');
            const v = dst.read();
            const swapped = (((v & 0xffff) << 16) | (v >>> 16)) >>> 0;
            dst.write(swapped);
            setNZ(s, swapped, 'L');
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'EXT': {
            const dst = resolveEA(s, args[0], size);
            const v = dst.read();
            const res = size === 'W' ? (toSigned(v, 'B') & 0xffff) : (toSigned(v, 'W') >>> 0);
            dst.write(res);
            setNZ(s, res, size);
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'LSL':
        case 'ASL': {
            const cnt = resolveEA(s, args[0], 'B').read() & 63;
            const dst = resolveEA(s, args[1], size);
            const v = dst.read();
            const res = ((v << cnt) & sizeMask(size)) >>> 0;
            dst.write(res);
            setNZ(s, res, size);
            break;
        }
        case 'LSR': {
            const cnt = resolveEA(s, args[0], 'B').read() & 63;
            const dst = resolveEA(s, args[1], size);
            const res = (dst.read() >>> cnt) >>> 0;
            dst.write(res);
            setNZ(s, res, size);
            break;
        }
        case 'ASR': {
            const cnt = resolveEA(s, args[0], 'B').read() & 63;
            const dst = resolveEA(s, args[1], size);
            const res = ((toSigned(dst.read(), size) >> cnt) & sizeMask(size)) >>> 0;
            dst.write(res);
            setNZ(s, res, size);
            break;
        }
        case 'ROL':
        case 'ROR': {
            const bits = sizeBytes(size) * 8;
            const cnt = (resolveEA(s, args[0], 'B').read() & 63) % bits;
            const dst = resolveEA(s, args[1], size);
            const v = dst.read() & sizeMask(size);
            const res = op === 'ROL'
                ? (((v << cnt) | (v >>> (bits - cnt))) & sizeMask(size)) >>> 0
                : (((v >>> cnt) | (v << (bits - cnt))) & sizeMask(size)) >>> 0;
            dst.write(res);
            setNZ(s, res, size);
            break;
        }
        case 'TST': {
            const v = resolveEA(s, args[0], size).read();
            setNZ(s, v, size);
            s.flags.V = false;
            s.flags.C = false;
            break;
        }
        case 'CMP':
        case 'CMPI':
        case 'CMPA': {
            const b = resolveEA(s, args[0], size).read();
            const a = resolveEA(s, args[1], size).read();
            const res = ((a - b) & sizeMask(size)) >>> 0;
            setNZ(s, res, size);
            s.flags.C = b > a;
            const sa = toSigned(a, size);
            const sb = toSigned(b, size);
            const sr = toSigned(res, size);
            s.flags.V = (sa >= 0 && sb < 0 && sr < 0) || (sa < 0 && sb >= 0 && sr >= 0);
            break;
        }
        case 'BSR':
        case 'JSR': {
            cycles = 18;
            s.A[7] = (s.A[7] - 4) >>> 0;
            syncActiveStack(s);
            writeBigEndian(s, s.A[7], nextPc, 'L');
            s.lastChangedA = 7;
            const target = parseM68kNum(args[0], s.program.labels);
            if (target !== null) s.pc = target & 0xffff;
            break;
        }
        case 'RTS': {
            cycles = 16;
            const retPc = readBigEndian(s.memory, s.A[7], 'L');
            s.A[7] = (s.A[7] + 4) >>> 0;
            syncActiveStack(s);
            s.lastChangedA = 7;
            s.pc = retPc & 0xffff;
            break;
        }
        case 'JMP': {
            const target = parseM68kNum(args[0], s.program.labels);
            if (target !== null) s.pc = target & 0xffff;
            break;
        }
        case 'DBRA':
        case 'DBF': {
            cycles = 10;
            const dm = /^D([0-7])$/i.exec(args[0].trim());
            if (dm) {
                const idx = parseInt(dm[1], 10);
                const nextW = ((s.D[idx] & 0xffff) - 1) & 0xffff;
                setDataReg(s, idx, nextW, 'W');
                if (nextW !== 0xffff) {
                    const target = parseM68kNum(args[1], s.program.labels);
                    if (target !== null) s.pc = target & 0xffff;
                }
            }
            break;
        }
        case 'TRAP': {
            cycles = 34;
            const fn = s.D[0] & 0xff;
            if (fn === 0) {
                s.halted = true;
            } else if (fn === 1) {
                s.consoleOut += String(s.D[1] | 0);
            } else if (fn === 2) {
                s.consoleOut += String.fromCharCode(s.D[1] & 0xff);
            } else if (fn === 3) {
                let addr = s.A[1] & 0xffff;
                let guard = 0;
                while (s.memory[addr] !== 0 && guard < 1024) {
                    s.consoleOut += String.fromCharCode(s.memory[addr]);
                    addr = (addr + 1) & 0xffff;
                    guard++;
                }
            }
            break;
        }
        case 'STOP':
            s.halted = true;
            break;
        case 'NOP':
            break;
        default: {
            if (BRANCH_M68K_OPS.has(op) && checkM68kCond(op, s.flags)) {
                cycles = 10;
                const target = parseM68kNum(args[0], s.program.labels);
                if (target !== null) s.pc = target & 0xffff;
            }
            break;
        }
    }

    s.cycles += cycles;
    return s;
}
