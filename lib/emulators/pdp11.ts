export interface Pdp11Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Pdp11Instruction {
    addr: number; // 16-bit byte address (displayed in classic DEC octal)
    line: number;
    op: string;
    byteMode: boolean;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledPdp11 {
    ok: boolean;
    instructions: Pdp11Instruction[];
    addrToInst: Record<number, Pdp11Instruction>;
    labels: Record<string, number>;
    bytes: Record<number, number>;
    diagnostics: Pdp11Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface Pdp11Flags {
    N: boolean; // Negative (bit 3)
    Z: boolean; // Zero (bit 2)
    V: boolean; // Overflow (bit 1)
    C: boolean; // Carry (bit 0)
}

export interface Pdp11State {
    // R0..R5, R6=SP, R7=PC (16-bit unsigned)
    regs: Uint16Array;
    psw: Pdp11Flags;
    memory: Uint8Array;    // 64KB little-endian
    switchReg: number;     // 16-bit Front-Panel Switch Register at octal 177570 (0xFF78)
    displayReg: number;    // 16-bit Front-Panel Display LEDs at octal 177570 write
    ttyOutput: string;     // KL11 Teletype TX buffer at octal 177566 (0xFF76)
    cycles: number;
    halted: boolean;
    lastInst: Pdp11Instruction | null;
    lastChangedReg: number | null;
    lastChangedMem: number | null;
    program: AssembledPdp11;
}

export const PDP11_MMIO = {
    TTY_OUT: 0o177566,
    SWITCH_REG: 0o177570
} as const;

export const ISA_PDP11 = [
    { mnemonic: 'MOV / MOVB src, dst', category: 'Data Move', flags: 'N Z V=0', desc: 'Move 16-bit word or 8-bit byte across any of the 8 orthogonal addressing modes.' },
    { mnemonic: 'ADD / SUB src, dst', category: 'Arithmetic', flags: 'N Z V C', desc: '16-bit two\'s complement addition or subtraction (dst = dst ± src).' },
    { mnemonic: 'CMP / BIT src, dst', category: 'Compare', flags: 'N Z V C', desc: 'Compare (src - dst) or bit-test (src & dst) updating PSW flags.' },
    { mnemonic: 'BIS / BIC src, dst', category: 'Bitwise', flags: 'N Z V=0', desc: 'Bit Set (OR) or Bit Clear (AND ~src) on dst.' },
    { mnemonic: 'CLR / INC / DEC / NEG / COM / TST', category: 'Single-Op', flags: 'N Z V C', desc: 'Clear, increment, decrement, negate, complement, or test operand.' },
    { mnemonic: 'ASL / ASR / ROL / ROR / SWAB', category: 'Shift & Byte', flags: 'N Z V C', desc: 'Arithmetic shift, rotate through Carry, or Swap High/Low Bytes (SWAB).' },
    { mnemonic: 'SOB Rn, label', category: 'PDP-11 Loop', flags: '—', desc: 'Subtract One from Rn and Branch to label if non-zero.' },
    { mnemonic: 'BR / BEQ / BNE / BMI / BPL / BGT / BLT / BCS / BCC', category: 'Branch', flags: '—', desc: 'Unconditional or PSW-conditional branch.' },
    { mnemonic: 'JSR PC, label / RTS PC', category: 'Subroutine', flags: '—', desc: 'Jump to subroutine pushing return address onto SP (R6), or return.' },
    { mnemonic: 'HALT / NOP', category: 'Control', flags: '—', desc: 'Halt the PDP-11 processor or no-operation.' }
];

export const PRESETS_PDP11: Record<string, { label: string; code: string }> = {
    tty_hello: {
        label: 'KL11 Teletype "PDP-11!" (Octal)',
        code: `; DEC PDP-11 (MACRO-11) — KL11 Teletype Console Output
; Numbers default to OCTAL (just like classic DEC MACRO-11!)
; Autoincrement (R0)+ walks the ASCII string to TTY_OUT (177566)
        .ORG 001000
        MOV  #MSG, R0
        MOV  #7, R1           ; 7 characters
LOOP:
        MOVB (R0)+, @#177566  ; Send char to KL11 Teletype
        SOB  R1, LOOP         ; Subtract One and Branch!
        HALT

MSG:
        .ASCII "PDP-11!"`
    },
    sob_array_sum: {
        label: 'SOB Loop & (R0)+ Array Sum',
        code: `; DEC PDP-11 — Sum 5 Octal Words using (R0)+ & SOB
        .ORG 001000
        MOV  #002000, R0      ; Base address (octal 2000)
        MOV  #10, (R0)+       ; 8 decimal
        MOV  #20, (R0)+       ; 16 decimal
        MOV  #30, (R0)+       ; 24 decimal
        MOV  #40, (R0)+       ; 32 decimal
        MOV  #50, (R0)+       ; 40 decimal

        MOV  #002000, R0
        CLR  R2               ; Sum = 0
        MOV  #5, R1           ; Count = 5
SUM:
        ADD  (R0)+, R2        ; R2 += *R0++
        SOB  R1, SUM          ; Decrement R1 & branch if != 0

        MOV  R2, @#177570     ; Display sum (170 octal = 120 dec) on Front-Panel LEDs
        MOV  R2, @#002020     ; Store in memory 002020
        HALT`
    },
    front_panel_switches: {
        label: 'Front-Panel Switch Register (177570)',
        code: `; Read DEC Front-Panel Toggle Switches (177570)
; Toggle switches in the Front Panel, then Step/Run!
        .ORG 001000
        MOV  @#177570, R0     ; Read 16-bit Switch Register
        SWAB R0               ; Swap high & low bytes
        MOV  R0, @#177570     ; Mirror swapped pattern to Display LEDs
        MOV  R0, R1
        BIS  #000377, R1      ; Set lower 8 bits
        HALT`
    },
    swab_bit_ops: {
        label: 'SWAB, BIS & BIC Bit Manipulation',
        code: `; DEC PDP-11 — Byte Swap (SWAB), Bit Set (BIS) & Bit Clear (BIC)
        .ORG 001000
        MOV  #012345, R0      ; Octal 012345 (0x14E5)
        SWAB R0               ; Swap bytes -> 0xE514 (162424 octal)
        MOV  #000377, R1
        BIC  #000017, R1      ; Clear low 4 bits -> 000360 (0xF0)
        BIS  #000005, R1      ; Set bits 0 & 2   -> 000365 (0xF5)
        MOV  R1, @#177570     ; Show on Front-Panel Display LEDs
        HALT`
    },
    jsr_subroutine: {
        label: 'JSR / RTS Subroutine & Stack',
        code: `; DEC PDP-11 — Subroutine Call via JSR PC, label & RTS PC
        .ORG 001000
        MOV  #12, R0          ; Octal 12 = 10 decimal
        JSR  PC, TRIPLE       ; Returns 3 * R0 in R1 (36 octal = 30 dec)
        MOV  R1, @#177570     ; Display 36 octal on Front-Panel LEDs
        HALT

TRIPLE:
        CLR  R1
        ADD  R0, R1
        ADD  R0, R1
        ADD  R0, R1
        RTS  PC`
    }
};

export function toOct6(n: number): string {
    return (n & 0xffff).toString(8).padStart(6, '0');
}

const VALID_OPS = new Set([
    'MOV', 'MOVB', 'ADD', 'SUB', 'CMP', 'CMPB', 'BIT', 'BITB', 'BIC', 'BICB', 'BIS', 'BISB',
    'CLR', 'CLRB', 'INC', 'INCB', 'DEC', 'DECB', 'NEG', 'NEGB', 'COM', 'COMB', 'TST', 'TSTB',
    'ASL', 'ASLB', 'ASR', 'ASRB', 'ROL', 'ROLB', 'ROR', 'RORB', 'SWAB',
    'SOB', 'BR', 'BEQ', 'BNE', 'BMI', 'BPL', 'BCS', 'BCC', 'BLO', 'BHIS', 'BGT', 'BLT', 'BGE', 'BLE',
    'JSR', 'RTS', 'JMP', 'HALT', 'NOP'
]);

function parseReg(raw: string): number | null {
    const u = raw.trim().toUpperCase();
    if (u === 'SP') return 6;
    if (u === 'PC') return 7;
    const m = u.match(/^R([0-7])$/);
    return m ? parseInt(m[1], 10) : null;
}

// Classic MACRO-11: numbers default to OCTAL unless suffixed with '.' (decimal) or prefixed with 0x
function parseMacro11Num(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim().replace(/^@#/, '').replace(/^#/, '');
    if (!s) return null;
    const u = s.toUpperCase();
    if (u in labels) return labels[u];
    if (/^0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^-?\d+\.$/.test(s)) return parseInt(s.slice(0, -1), 10); // Trailing dot = decimal
    if (/^-?[0-7]+$/.test(s)) return parseInt(s, 8); // Default octal
    return null;
}

export function assemblePdp11(source: string): AssembledPdp11 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Pdp11Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const bytes: Record<number, number> = {};
    const entries: { line: number; addr: number; kind: 'inst' | 'ascii' | 'word'; op: string; byteMode: boolean; args: string[]; raw: string; size: number }[] = [];

    let pc = 0o001000;

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        // Strip ; comments outside double quotes
        let inQuotes = false;
        let cut = lines[i].length;
        for (let c = 0; c < lines[i].length; c++) {
            if (lines[i][c] === '"') inQuotes = !inQuotes;
            else if (lines[i][c] === ';' && !inQuotes) { cut = c; break; }
        }
        const noComment = lines[i].slice(0, cut).trim();
        if (!noComment) continue;

        let rest = noComment;
        const lblMatch = rest.match(/^([A-Za-z_.][A-Za-z0-9_.]*):(.*)$/);
        if (lblMatch) {
            labels[lblMatch[1].toUpperCase()] = pc;
            rest = lblMatch[2].trim();
            if (!rest) continue;
        }

        const asciiMatch = rest.match(/^\.ASCII\s+"([^"]*)"$/i);
        if (asciiMatch) {
            const str = asciiMatch[1];
            entries.push({ line: lineNum, addr: pc, kind: 'ascii', op: '.ASCII', byteMode: true, args: [str], raw: rest, size: str.length });
            pc = (pc + str.length) & 0xffff;
            if (pc & 1) pc = (pc + 1) & 0xffff; // Word-align next instruction
            continue;
        }

        const tokMatch = rest.match(/^([A-Za-z.][A-Za-z0-9_.]*)(?:\s+(.*))?$/);
        if (!tokMatch) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Syntax error: "${rest}"` });
            continue;
        }

        const op = tokMatch[1].toUpperCase();
        const argStr = (tokMatch[2] || '').trim();
        const args = argStr ? argStr.split(',').map(a => a.trim()).filter(Boolean) : [];

        if (op === '.ORG' || op === 'ORG') {
            const v = parseMacro11Num(args[0] ?? '', labels);
            if (v === null) diagnostics.push({ line: lineNum, severity: 'error', message: `Invalid .ORG "${argStr}"` });
            else pc = v & 0xffff;
            continue;
        }
        if (op === '.WORD') {
            entries.push({ line: lineNum, addr: pc, kind: 'word', op, byteMode: false, args, raw: rest, size: args.length * 2 });
            pc = (pc + args.length * 2) & 0xffff;
            continue;
        }
        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown PDP-11 opcode "${op}"` });
            continue;
        }

        const byteMode = op.endsWith('B') && op !== 'SUB' && op !== 'SWAB' && op !== 'SOB';
        const size = args.some(a => a.startsWith('#') || a.startsWith('@#')) ? 4 : 2;
        entries.push({ line: lineNum, addr: pc, kind: 'inst', op, byteMode, args, raw: rest, size });
        pc = (pc + size) & 0xffff;
    }

    const instructions: Pdp11Instruction[] = [];
    const addrToInst: Record<number, Pdp11Instruction> = {};
    const branchOps = new Set(['SOB', 'BR', 'BEQ', 'BNE', 'BMI', 'BPL', 'BCS', 'BCC', 'BLO', 'BHIS', 'BGT', 'BLT', 'BGE', 'BLE', 'JSR', 'JMP']);
    let totalBytes = 0;

    for (const entry of entries) {
        totalBytes += entry.size;
        if (entry.kind === 'ascii') {
            const str = entry.args[0];
            for (let k = 0; k < str.length; k++) bytes[(entry.addr + k) & 0xffff] = str.charCodeAt(k) & 0xff;
            continue;
        }
        if (entry.kind === 'word') {
            entry.args.forEach((a, idx) => {
                const v = parseMacro11Num(a, labels) ?? 0;
                bytes[(entry.addr + idx * 2) & 0xffff] = v & 0xff;
                bytes[(entry.addr + idx * 2 + 1) & 0xffff] = (v >> 8) & 0xff;
            });
            continue;
        }
        if (branchOps.has(entry.op)) {
            const target = entry.args[entry.args.length - 1] ?? '';
            if (parseReg(target) === null && parseMacro11Num(target, labels) === null) {
                diagnostics.push({ line: entry.line, severity: 'error', message: `Undefined branch label "${target}"` });
            }
        }
        const inst: Pdp11Instruction = {
            addr: entry.addr, line: entry.line, op: entry.op, byteMode: entry.byteMode,
            args: entry.args, raw: entry.raw, size: entry.size
        };
        instructions.push(inst);
        addrToInst[entry.addr] = inst;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        bytes,
        diagnostics,
        startAddr: instructions[0]?.addr ?? 0o001000,
        totalBytes
    };
}

export function createInitialPdp11State(program: AssembledPdp11): Pdp11State {
    const memory = new Uint8Array(65536);
    for (const [k, v] of Object.entries(program.bytes)) {
        memory[Number(k) & 0xffff] = v & 0xff;
    }
    const regs = new Uint16Array(8);
    regs[6] = 0o004000; // SP
    regs[7] = program.startAddr; // PC
    return {
        regs,
        psw: { N: false, Z: false, V: false, C: false },
        memory,
        switchReg: 0o012345, // Default front-panel switch pattern
        displayReg: 0,
        ttyOutput: '',
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedMem: null,
        program
    };
}

export function clonePdp11State(s: Pdp11State): Pdp11State {
    return { ...s, regs: new Uint16Array(s.regs), psw: { ...s.psw }, memory: new Uint8Array(s.memory) };
}

function readMem(s: Pdp11State, addr: number, byteMode: boolean): number {
    const a = addr & 0xffff;
    if (a === PDP11_MMIO.SWITCH_REG) return byteMode ? (s.switchReg & 0xff) : s.switchReg;
    if (byteMode) return s.memory[a];
    return s.memory[a] | (s.memory[(a + 1) & 0xffff] << 8);
}

function writeMem(s: Pdp11State, addr: number, val: number, byteMode: boolean) {
    const a = addr & 0xffff;
    if (a === PDP11_MMIO.TTY_OUT) {
        s.ttyOutput += String.fromCharCode(val & 0x7f);
        return;
    }
    if (a === PDP11_MMIO.SWITCH_REG) {
        s.displayReg = val & 0xffff;
        return;
    }
    s.memory[a] = val & 0xff;
    if (!byteMode) s.memory[(a + 1) & 0xffff] = (val >> 8) & 0xff;
    s.lastChangedMem = a;
}

function readOperand(s: Pdp11State, expr: string, byteMode: boolean, allowSideEffects: boolean): number {
    const t = expr.trim();
    const mask = byteMode ? 0xff : 0xffff;
    if (t.startsWith('#')) return (parseMacro11Num(t, s.program.labels) ?? 0) & mask;
    if (t.startsWith('@#')) return readMem(s, parseMacro11Num(t, s.program.labels) ?? 0, byteMode) & mask;

    const autoInc = t.match(/^\(([^)]+)\)\+$/);
    if (autoInc) {
        const r = parseReg(autoInc[1]) ?? 0;
        const addr = s.regs[r];
        const v = readMem(s, addr, byteMode) & mask;
        if (allowSideEffects) {
            s.regs[r] = (s.regs[r] + (byteMode && r < 6 ? 1 : 2)) & 0xffff;
            s.lastChangedReg = r;
        }
        return v;
    }
    const autoDec = t.match(/^-\(([^)]+)\)$/);
    if (autoDec) {
        const r = parseReg(autoDec[1]) ?? 0;
        const step = byteMode && r < 6 ? 1 : 2;
        const addr = (s.regs[r] - step) & 0xffff;
        if (allowSideEffects) {
            s.regs[r] = addr;
            s.lastChangedReg = r;
        }
        return readMem(s, addr, byteMode) & mask;
    }
    const ind = t.match(/^\(([^)]+)\)$/);
    if (ind) {
        const r = parseReg(ind[1]) ?? 0;
        return readMem(s, s.regs[r], byteMode) & mask;
    }
    const r = parseReg(t);
    if (r !== null) return s.regs[r] & mask;
    return readMem(s, parseMacro11Num(t, s.program.labels) ?? 0, byteMode) & mask;
}

function writeOperand(s: Pdp11State, expr: string, val: number, byteMode: boolean) {
    const t = expr.trim();
    const mask = byteMode ? 0xff : 0xffff;
    const v = val & mask;
    if (t.startsWith('@#')) { writeMem(s, parseMacro11Num(t, s.program.labels) ?? 0, v, byteMode); return; }

    const autoInc = t.match(/^\(([^)]+)\)\+$/);
    if (autoInc) {
        const r = parseReg(autoInc[1]) ?? 0;
        writeMem(s, s.regs[r], v, byteMode);
        s.regs[r] = (s.regs[r] + (byteMode && r < 6 ? 1 : 2)) & 0xffff;
        s.lastChangedReg = r;
        return;
    }
    const autoDec = t.match(/^-\(([^)]+)\)$/);
    if (autoDec) {
        const r = parseReg(autoDec[1]) ?? 0;
        const step = byteMode && r < 6 ? 1 : 2;
        s.regs[r] = (s.regs[r] - step) & 0xffff;
        writeMem(s, s.regs[r], v, byteMode);
        s.lastChangedReg = r;
        return;
    }
    const ind = t.match(/^\(([^)]+)\)$/);
    if (ind) {
        const r = parseReg(ind[1]) ?? 0;
        writeMem(s, s.regs[r], v, byteMode);
        return;
    }
    const r = parseReg(t);
    if (r !== null) {
        s.regs[r] = byteMode ? ((v & 0x80) ? (0xff00 | v) : v) : v;
        s.lastChangedReg = r;
        return;
    }
    writeMem(s, parseMacro11Num(t, s.program.labels) ?? 0, v, byteMode);
}

export function stepPdp11(prev: Pdp11State): Pdp11State {
    if (prev.halted) return prev;
    const s = clonePdp11State(prev);
    s.lastChangedReg = null;
    s.lastChangedMem = null;

    const inst = s.program.addrToInst[s.regs[7]];
    if (!inst) { s.halted = true; return s; }

    s.lastInst = inst;
    const nextPc = (s.regs[7] + inst.size) & 0xffff;
    s.regs[7] = nextPc;

    const { op, byteMode, args } = inst;
    const mask = byteMode ? 0xff : 0xffff;
    const signBit = byteMode ? 0x80 : 0x8000;
    const baseOp = byteMode ? op.slice(0, -1) : op;

    const setNZ = (v: number) => {
        s.psw.N = (v & signBit) !== 0;
        s.psw.Z = (v & mask) === 0;
    };

    switch (baseOp) {
        case 'NOP': break;
        case 'HALT': s.halted = true; break;

        case 'MOV': {
            const v = readOperand(s, args[0], byteMode, true);
            writeOperand(s, args[1], v, byteMode);
            setNZ(v);
            s.psw.V = false;
            break;
        }
        case 'ADD': {
            const src = readOperand(s, args[0], false, true);
            const dst = readOperand(s, args[1], false, false);
            const sum = dst + src;
            const res = sum & 0xffff;
            s.psw.C = sum > 0xffff;
            s.psw.V = ((~(dst ^ src)) & (dst ^ res) & 0x8000) !== 0;
            setNZ(res);
            writeOperand(s, args[1], res, false);
            break;
        }
        case 'SUB': {
            const src = readOperand(s, args[0], false, true);
            const dst = readOperand(s, args[1], false, false);
            const diff = dst - src;
            const res = diff & 0xffff;
            s.psw.C = diff < 0;
            s.psw.V = ((dst ^ src) & (dst ^ res) & 0x8000) !== 0;
            setNZ(res);
            writeOperand(s, args[1], res, false);
            break;
        }
        case 'CMP': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const diff = src - dst;
            const res = diff & mask;
            s.psw.C = diff < 0;
            s.psw.V = ((src ^ dst) & (src ^ res) & signBit) !== 0;
            setNZ(res);
            break;
        }
        case 'BIT': {
            const res = readOperand(s, args[0], byteMode, true) & readOperand(s, args[1], byteMode, false);
            setNZ(res); s.psw.V = false;
            break;
        }
        case 'BIS': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const res = (dst | src) & mask;
            setNZ(res); s.psw.V = false;
            writeOperand(s, args[1], res, byteMode);
            break;
        }
        case 'BIC': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const res = (dst & ~src) & mask;
            setNZ(res); s.psw.V = false;
            writeOperand(s, args[1], res, byteMode);
            break;
        }
        case 'CLR': writeOperand(s, args[0], 0, byteMode); s.psw = { N: false, Z: true, V: false, C: false }; break;
        case 'INC': { const v = (readOperand(s, args[0], byteMode, false) + 1) & mask; setNZ(v); s.psw.V = v === signBit; writeOperand(s, args[0], v, byteMode); break; }
        case 'DEC': { const v = (readOperand(s, args[0], byteMode, false) - 1) & mask; setNZ(v); s.psw.V = v === (signBit - 1); writeOperand(s, args[0], v, byteMode); break; }
        case 'NEG': { const v = (-readOperand(s, args[0], byteMode, false)) & mask; setNZ(v); s.psw.C = v !== 0; s.psw.V = v === signBit; writeOperand(s, args[0], v, byteMode); break; }
        case 'COM': { const v = (~readOperand(s, args[0], byteMode, false)) & mask; setNZ(v); s.psw.V = false; s.psw.C = true; writeOperand(s, args[0], v, byteMode); break; }
        case 'TST': { const v = readOperand(s, args[0], byteMode, false); setNZ(v); s.psw.V = false; s.psw.C = false; break; }
        case 'ASL': { const d = readOperand(s, args[0], byteMode, false); s.psw.C = (d & signBit) !== 0; const r = (d << 1) & mask; setNZ(r); s.psw.V = s.psw.N !== s.psw.C; writeOperand(s, args[0], r, byteMode); break; }
        case 'ASR': { const d = readOperand(s, args[0], byteMode, false); s.psw.C = (d & 1) !== 0; const r = ((d >> 1) | (d & signBit)) & mask; setNZ(r); s.psw.V = s.psw.N !== s.psw.C; writeOperand(s, args[0], r, byteMode); break; }
        case 'ROL': { const d = readOperand(s, args[0], byteMode, false); const c = s.psw.C ? 1 : 0; s.psw.C = (d & signBit) !== 0; const r = ((d << 1) | c) & mask; setNZ(r); writeOperand(s, args[0], r, byteMode); break; }
        case 'ROR': { const d = readOperand(s, args[0], byteMode, false); const c = s.psw.C ? signBit : 0; s.psw.C = (d & 1) !== 0; const r = ((d >> 1) | c) & mask; setNZ(r); writeOperand(s, args[0], r, byteMode); break; }
        case 'SWAB': {
            const d = readOperand(s, args[0], false, false);
            const r = ((d & 0xff) << 8) | ((d >> 8) & 0xff);
            s.psw.N = (r & 0x80) !== 0;
            s.psw.Z = (r & 0xff) === 0;
            s.psw.V = false; s.psw.C = false;
            writeOperand(s, args[0], r, false);
            break;
        }
        case 'SOB': {
            const r = parseReg(args[0]) ?? 0;
            s.regs[r] = (s.regs[r] - 1) & 0xffff;
            s.lastChangedReg = r;
            if (s.regs[r] !== 0) {
                s.regs[7] = (parseMacro11Num(args[1], s.program.labels) ?? nextPc) & 0xffff;
            }
            break;
        }
        case 'JSR': {
            const linkReg = parseReg(args[0]) ?? 7;
            const target = (parseMacro11Num(args[1], s.program.labels) ?? nextPc) & 0xffff;
            s.regs[6] = (s.regs[6] - 2) & 0xffff;
            writeMem(s, s.regs[6], s.regs[linkReg], false);
            if (linkReg !== 7) s.regs[linkReg] = nextPc;
            s.regs[7] = target;
            break;
        }
        case 'RTS': {
            const linkReg = parseReg(args[0]) ?? 7;
            s.regs[7] = s.regs[linkReg];
            s.regs[linkReg] = readMem(s, s.regs[6], false);
            s.regs[6] = (s.regs[6] + 2) & 0xffff;
            break;
        }
        case 'JMP':
        case 'BR':
        case 'BEQ':
        case 'BNE':
        case 'BMI':
        case 'BPL':
        case 'BCS':
        case 'BLO':
        case 'BCC':
        case 'BHIS':
        case 'BGT':
        case 'BLT':
        case 'BGE':
        case 'BLE': {
            const taken =
                baseOp === 'JMP' || baseOp === 'BR' ||
                (baseOp === 'BEQ' && s.psw.Z) ||
                (baseOp === 'BNE' && !s.psw.Z) ||
                (baseOp === 'BMI' && s.psw.N) ||
                (baseOp === 'BPL' && !s.psw.N) ||
                ((baseOp === 'BCS' || baseOp === 'BLO') && s.psw.C) ||
                ((baseOp === 'BCC' || baseOp === 'BHIS') && !s.psw.C) ||
                (baseOp === 'BGE' && s.psw.N === s.psw.V) ||
                (baseOp === 'BLT' && s.psw.N !== s.psw.V) ||
                (baseOp === 'BGT' && !s.psw.Z && s.psw.N === s.psw.V) ||
                (baseOp === 'BLE' && (s.psw.Z || s.psw.N !== s.psw.V));
            if (taken) s.regs[7] = (parseMacro11Num(args[0], s.program.labels) ?? nextPc) & 0xffff;
            break;
        }
    }

    s.cycles += 1;
    return s;
}
