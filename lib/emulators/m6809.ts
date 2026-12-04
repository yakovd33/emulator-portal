export interface M6809Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface M6809Instruction {
    addr: number;
    line: number;
    op: string;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledM6809 {
    ok: boolean;
    instructions: M6809Instruction[];
    addrToInst: Record<number, M6809Instruction>;
    labels: Record<string, number>;
    bytes: Record<number, number>;
    diagnostics: M6809Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface M6809Flags {
    E: boolean; // Entire (bit 7)
    F: boolean; // FIRQ mask (bit 6)
    H: boolean; // Half-carry (bit 5)
    I: boolean; // IRQ mask (bit 4)
    N: boolean; // Negative (bit 3)
    Z: boolean; // Zero (bit 2)
    V: boolean; // Overflow (bit 1)
    C: boolean; // Carry (bit 0)
}

export interface M6809State {
    A: number;   // 8-bit accumulator A (high byte of D)
    B: number;   // 8-bit accumulator B (low byte of D)
    X: number;   // 16-bit index X
    Y: number;   // 16-bit index Y
    U: number;   // 16-bit User Stack Pointer
    S: number;   // 16-bit Hardware System Stack Pointer
    DP: number;  // 8-bit Direct Page register
    PC: number;  // 16-bit Program Counter
    cc: M6809Flags;
    memory: Uint8Array; // 64KB big-endian address space
    cycles: number;
    halted: boolean;
    lastInst: M6809Instruction | null;
    lastChangedReg: string | null;
    lastChangedMem: number | null;
    program: AssembledM6809;
}

export const ISA_M6809 = [
    { mnemonic: 'LDA / LDB / LDD / LDX / LDY / LDU / LDS', category: 'Load / Store', flags: 'N Z V=0', desc: 'Load 8-bit A/B or 16-bit D/X/Y/U/S (big-endian).' },
    { mnemonic: 'STA / STB / STD / STX / STY / STU / STS', category: 'Load / Store', flags: 'N Z V=0', desc: 'Store register to Direct Page, Extended, or Indexed memory.' },
    { mnemonic: 'ADDA / ADDB / ADDD / SUBA / SUBB / SUBD', category: 'Arithmetic', flags: 'H N Z V C', desc: '8-bit or 16-bit addition/subtraction.' },
    { mnemonic: 'MUL / ABX / SEX', category: '6809 Specials', flags: 'Z C / N Z', desc: 'Unsigned 8×8 multiply (A×B→D), add B to X (ABX), or sign-extend B→D (SEX).' },
    { mnemonic: 'LEAX / LEAY / LEAU / LEAS ea', category: 'Indexed', flags: 'Z (X/Y)', desc: 'Load Effective Address into X, Y, U, or S using 6809 indexed modes.' },
    { mnemonic: 'TFR r1, r2 / EXG r1, r2', category: 'Register', flags: '—', desc: 'Transfer or exchange any same-size register pair.' },
    { mnemonic: 'PSHS / PULS / PSHU / PULU rlist', category: 'Dual Stack', flags: '—', desc: 'Push or pull multiple registers on Hardware Stack (S) or User Stack (U).' },
    { mnemonic: 'ANDA / ORA / EORA / CMPA / CMPB / CMPD / CMPX', category: 'Logic & Compare', flags: 'N Z V C', desc: 'Bitwise logic or compare against A, B, D, or X.' },
    { mnemonic: 'INC / DEC / CLR / NEG / COM / ASL / LSR / ROL / ROR', category: 'Unary / Shift', flags: 'N Z V C', desc: '8-bit accumulator unary or shift operations (A/B suffix).' },
    { mnemonic: 'BRA / BEQ / BNE / BCS / BCC / BGT / BLT / BSR / JSR / RTS / SWI', category: 'Branch', flags: '—', desc: 'Position-independent relative branches, subroutine calls, and SWI halt.' }
];

export const PRESETS_M6809: Record<string, { label: string; code: string }> = {
    mul_and_abx: {
        label: 'MUL, SEX & ABX Demo',
        code: `; Motorola 6809 — Hardware MUL (A*B -> D), SEX & ABX
        .ORG $0100
        LDA  #$0C             ; A = 12
        LDB  #$0F             ; B = 15
        MUL                   ; D = 12 * 15 = 180 ($00B4)
        STD  $0200            ; Big-endian store $00 at $0200, $B4 at $0201

        LDX  #$0200
        LDB  #$04
        ABX                   ; X = X + B = $0204
        LDB  #$F6             ; B = -10 (signed 8-bit)
        SEX                   ; Sign-extend B into D -> $FFF6 (-10)
        STD  ,X               ; Store $FFF6 at $0204..$0205
        SWI`
    },
    dual_stacks_u_s: {
        label: 'Dual Stacks (U & S) + TFR/EXG',
        code: `; Motorola 6809 — Dual User (U) & System (S) Stacks
        .ORG $0100
        LDU  #$0400           ; User stack at $0400
        LDS  #$0500           ; System stack at $0500

        LDA  #$AA
        LDB  #$55
        LDX  #$1234
        PSHU A,B,X            ; Push A, B, X onto User Stack U
        EXG  A, B             ; Swap A <-> B (A=$55, B=$AA)
        TFR  X, Y             ; Copy X -> Y ($1234)

        PULU A,B,X            ; Restore original A=$AA, B=$55, X=$1234
        STD  $0200            ; Save D ($AA55) to $0200
        SWI`
    },
    indexed_copy: {
        label: 'Auto-Increment Indexed (,X+ / ,Y+)',
        code: `; Motorola 6809 — Auto-Increment Block Copy (,X+ -> ,Y+)
        .ORG $0100
        LDX  #SRC_DATA
        LDY  #$0200
        LDB  #4
COPY_LOOP:
        LDA  ,X+              ; Load *X++
        STA  ,Y+              ; Store *Y++
        DECB
        BNE  COPY_LOOP
        SWI

SRC_DATA:
        .DB  $11, $22, $33, $44`
    },
    direct_page_alu: {
        label: 'Direct Page (DP) & 16-Bit D Math',
        code: `; Motorola 6809 — Direct Page Register ($02) & 16-bit D Math
        .ORG $0100
        LDA  #$02
        TFR  A, DP            ; Direct Page now maps $00..$FF -> $0200..$02FF
        LDD  #$1000
        ADDD #$0234           ; D = $1234
        STD  <$10             ; Direct-page store to $0210..$0211
        SUBD #$0034           ; D = $1200
        STD  <$12             ; Direct-page store to $0212..$0213
        SWI`
    },
    subroutine_leax: {
        label: 'LEAX Effective Address & BSR',
        code: `; Motorola 6809 — LEAX Pointer Math & Position-Independent BSR
        .ORG $0100
        LDX  #$0200
        LEAX 8,X              ; X = $0208 (effective address without memory read)
        LDD  #$0015           ; D = 21
        BSR  DOUBLE_D         ; D = 42 ($002A)
        STD  ,X               ; Store 42 at $0208..$0209
        SWI

DOUBLE_D:
        ADDD #$0015
        RTS`
    }
};

export function packCc6809(f: M6809Flags): number {
    return (
        (f.E ? 0x80 : 0) | (f.F ? 0x40 : 0) | (f.H ? 0x20 : 0) | (f.I ? 0x10 : 0) |
        (f.N ? 0x08 : 0) | (f.Z ? 0x04 : 0) | (f.V ? 0x02 : 0) | (f.C ? 0x01 : 0)
    );
}

const VALID_OPS = new Set([
    'LDA', 'LDB', 'LDD', 'LDX', 'LDY', 'LDU', 'LDS',
    'STA', 'STB', 'STD', 'STX', 'STY', 'STU', 'STS',
    'ADDA', 'ADDB', 'ADDD', 'SUBA', 'SUBB', 'SUBD',
    'ANDA', 'ANDB', 'ORA', 'ORB', 'EORA', 'EORB',
    'CMPA', 'CMPB', 'CMPD', 'CMPX', 'CMPY',
    'INCA', 'INCB', 'DECA', 'DECB', 'CLRA', 'CLRB', 'NEGA', 'NEGB', 'COMA', 'COMB',
    'ASLA', 'ASLB', 'LSRA', 'LSRB', 'ASRA', 'ASRB', 'ROLA', 'ROLB', 'RORA', 'RORB', 'TSTA', 'TSTB',
    'MUL', 'ABX', 'SEX', 'TFR', 'EXG',
    'LEAX', 'LEAY', 'LEAU', 'LEAS',
    'PSHS', 'PULS', 'PSHU', 'PULU',
    'BRA', 'BEQ', 'BNE', 'BCS', 'BCC', 'BLO', 'BHS', 'BMI', 'BPL', 'BGT', 'BLT', 'BGE', 'BLE',
    'BSR', 'JSR', 'JMP', 'RTS', 'SWI', 'NOP'
]);

function parseNum(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim().replace(/^[#<>]/, '');
    if (!s) return null;
    const u = s.toUpperCase();
    if (u in labels) return labels[u];
    if (s.startsWith('$')) {
        const v = parseInt(s.slice(1), 16);
        return Number.isNaN(v) ? null : v;
    }
    if (/^0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

export function assembleM6809(source: string): AssembledM6809 {
    const lines = source.split(/\r?\n/);
    const diagnostics: M6809Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const bytes: Record<number, number> = {};
    const entries: { line: number; addr: number; kind: 'inst' | 'db'; op: string; args: string[]; raw: string; size: number }[] = [];

    let pc = 0x0100;

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].trim();
        if (!noComment) continue;

        let rest = noComment;
        const lblMatch = rest.match(/^([A-Za-z_.][A-Za-z0-9_.]*):(.*)$/);
        if (lblMatch) {
            labels[lblMatch[1].toUpperCase()] = pc;
            rest = lblMatch[2].trim();
            if (!rest) continue;
        }

        const tokMatch = rest.match(/^([A-Za-z.][A-Za-z0-9_.]*)(?:\s+(.*))?$/);
        if (!tokMatch) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Syntax error: "${rest}"` });
            continue;
        }

        const op = tokMatch[1].toUpperCase();
        const argStr = (tokMatch[2] || '').trim();

        if (op === 'ORG' || op === '.ORG') {
            const v = parseNum(argStr, labels);
            if (v === null) diagnostics.push({ line: lineNum, severity: 'error', message: `Invalid .ORG "${argStr}"` });
            else pc = v & 0xffff;
            continue;
        }
        if (op === 'DB' || op === '.DB' || op === 'FCB') {
            const parts = argStr.split(',').map(a => a.trim()).filter(Boolean);
            entries.push({ line: lineNum, addr: pc, kind: 'db', op, args: parts, raw: rest, size: parts.length });
            pc = (pc + parts.length) & 0xffff;
            continue;
        }
        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown 6809 opcode "${op}"` });
            continue;
        }

        // Keep indexed arg together (e.g. ",X+" or "8,X") except for TFR/EXG/PSHS/PULS/PSHU/PULU
        const multiArg = ['TFR', 'EXG', 'PSHS', 'PULS', 'PSHU', 'PULU'].includes(op);
        const args = !argStr ? [] : multiArg ? argStr.split(',').map(a => a.trim()).filter(Boolean) : [argStr];
        const size = args.length === 0 ? 1 : 3;
        entries.push({ line: lineNum, addr: pc, kind: 'inst', op, args, raw: rest, size });
        pc = (pc + size) & 0xffff;
    }

    const instructions: M6809Instruction[] = [];
    const addrToInst: Record<number, M6809Instruction> = {};
    const branchOps = new Set(['BRA', 'BEQ', 'BNE', 'BCS', 'BCC', 'BLO', 'BHS', 'BMI', 'BPL', 'BGT', 'BLT', 'BGE', 'BLE', 'BSR', 'JSR', 'JMP']);
    let totalBytes = 0;

    for (const entry of entries) {
        totalBytes += entry.size;
        if (entry.kind === 'db') {
            entry.args.forEach((a, idx) => {
                const v = parseNum(a, labels);
                if (v === null) diagnostics.push({ line: entry.line, severity: 'error', message: `Invalid byte "${a}"` });
                else bytes[(entry.addr + idx) & 0xffff] = v & 0xff;
            });
            continue;
        }
        if (branchOps.has(entry.op)) {
            const target = entry.args[0] ?? '';
            if (parseNum(target, labels) === null) {
                diagnostics.push({ line: entry.line, severity: 'error', message: `Undefined branch label "${target}"` });
            }
        }
        const inst: M6809Instruction = { addr: entry.addr, line: entry.line, op: entry.op, args: entry.args, raw: entry.raw, size: entry.size };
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
        startAddr: instructions[0]?.addr ?? 0x0100,
        totalBytes
    };
}

export function createInitialM6809State(program: AssembledM6809): M6809State {
    const memory = new Uint8Array(65536);
    for (const [k, v] of Object.entries(program.bytes)) {
        memory[Number(k) & 0xffff] = v & 0xff;
    }
    return {
        A: 0, B: 0, X: 0, Y: 0, U: 0x0400, S: 0x0500, DP: 0, PC: program.startAddr,
        cc: { E: false, F: false, H: false, I: false, N: false, Z: false, V: false, C: false },
        memory,
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedMem: null,
        program
    };
}

export function cloneM6809State(s: M6809State): M6809State {
    return { ...s, cc: { ...s.cc }, memory: new Uint8Array(s.memory) };
}

function getD(s: M6809State): number { return (s.A << 8) | s.B; }
function setD(s: M6809State, v: number) { s.A = (v >> 8) & 0xff; s.B = v & 0xff; s.lastChangedReg = 'D'; }

function getRegByName(s: M6809State, name: string): number {
    switch (name.toUpperCase()) {
        case 'A': return s.A;
        case 'B': return s.B;
        case 'D': return getD(s);
        case 'X': return s.X;
        case 'Y': return s.Y;
        case 'U': return s.U;
        case 'S': return s.S;
        case 'DP': return s.DP;
        case 'PC': return s.PC;
        case 'CC': return packCc6809(s.cc);
        default: return 0;
    }
}

function setRegByName(s: M6809State, name: string, val: number) {
    const u = name.toUpperCase();
    switch (u) {
        case 'A': s.A = val & 0xff; s.lastChangedReg = 'A'; break;
        case 'B': s.B = val & 0xff; s.lastChangedReg = 'B'; break;
        case 'D': setD(s, val & 0xffff); break;
        case 'X': s.X = val & 0xffff; s.lastChangedReg = 'X'; break;
        case 'Y': s.Y = val & 0xffff; s.lastChangedReg = 'Y'; break;
        case 'U': s.U = val & 0xffff; s.lastChangedReg = 'U'; break;
        case 'S': s.S = val & 0xffff; s.lastChangedReg = 'S'; break;
        case 'DP': s.DP = val & 0xff; s.lastChangedReg = 'DP'; break;
        case 'PC': s.PC = val & 0xffff; break;
    }
}

function resolveEA(s: M6809State, expr: string): number {
    const t = expr.trim();
    if (t.startsWith('<')) {
        const lo = (parseNum(t, s.program.labels) ?? 0) & 0xff;
        return ((s.DP << 8) | lo) & 0xffff;
    }
    if (t.includes(',')) {
        const [offPart, regPart] = t.split(',').map(p => p.trim());
        const rUpper = regPart.toUpperCase();
        let postInc = 0;
        let preDec = 0;
        let regName = rUpper;
        if (rUpper.endsWith('++')) { postInc = 2; regName = rUpper.slice(0, -2); }
        else if (rUpper.endsWith('+')) { postInc = 1; regName = rUpper.slice(0, -1); }
        else if (rUpper.startsWith('--')) { preDec = 2; regName = rUpper.slice(2); }
        else if (rUpper.startsWith('-')) { preDec = 1; regName = rUpper.slice(1); }

        let base = getRegByName(s, regName);
        if (preDec > 0) {
            base = (base - preDec) & 0xffff;
            setRegByName(s, regName, base);
        }
        let offset = 0;
        if (offPart.toUpperCase() === 'A') offset = (s.A << 24) >> 24;
        else if (offPart.toUpperCase() === 'B') offset = (s.B << 24) >> 24;
        else if (offPart.toUpperCase() === 'D') offset = (getD(s) << 16) >> 16;
        else if (offPart) offset = parseNum(offPart, s.program.labels) ?? 0;

        const ea = (base + offset) & 0xffff;
        if (postInc > 0) setRegByName(s, regName, (base + postInc) & 0xffff);
        return ea;
    }
    return (parseNum(t, s.program.labels) ?? 0) & 0xffff;
}

function read8(s: M6809State, expr: string): number {
    if (expr.trim().startsWith('#')) return (parseNum(expr, s.program.labels) ?? 0) & 0xff;
    return s.memory[resolveEA(s, expr)];
}

function read16(s: M6809State, expr: string): number {
    if (expr.trim().startsWith('#')) return (parseNum(expr, s.program.labels) ?? 0) & 0xffff;
    const ea = resolveEA(s, expr);
    return (s.memory[ea] << 8) | s.memory[(ea + 1) & 0xffff];
}

function write8(s: M6809State, ea: number, v: number) {
    s.memory[ea & 0xffff] = v & 0xff;
    s.lastChangedMem = ea & 0xffff;
}

function write16(s: M6809State, ea: number, v: number) {
    s.memory[ea & 0xffff] = (v >> 8) & 0xff;
    s.memory[(ea + 1) & 0xffff] = v & 0xff;
    s.lastChangedMem = ea & 0xffff;
}

export function stepM6809(prev: M6809State): M6809State {
    if (prev.halted) return prev;
    const s = cloneM6809State(prev);
    s.lastChangedReg = null;
    s.lastChangedMem = null;

    const inst = s.program.addrToInst[s.PC];
    if (!inst) { s.halted = true; return s; }

    s.lastInst = inst;
    const nextPc = (s.PC + inst.size) & 0xffff;
    s.PC = nextPc;

    const { op, args } = inst;
    const a0 = args[0] ?? '';

    const setNZ8 = (v: number) => { s.cc.N = (v & 0x80) !== 0; s.cc.Z = (v & 0xff) === 0; s.cc.V = false; };
    const setNZ16 = (v: number) => { s.cc.N = (v & 0x8000) !== 0; s.cc.Z = (v & 0xffff) === 0; s.cc.V = false; };

    switch (op) {
        case 'NOP': break;
        case 'SWI': s.halted = true; break;

        case 'LDA': s.A = read8(s, a0); setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'LDB': s.B = read8(s, a0); setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'LDD': setD(s, read16(s, a0)); setNZ16(getD(s)); break;
        case 'LDX': s.X = read16(s, a0); setNZ16(s.X); s.lastChangedReg = 'X'; break;
        case 'LDY': s.Y = read16(s, a0); setNZ16(s.Y); s.lastChangedReg = 'Y'; break;
        case 'LDU': s.U = read16(s, a0); setNZ16(s.U); s.lastChangedReg = 'U'; break;
        case 'LDS': s.S = read16(s, a0); setNZ16(s.S); s.lastChangedReg = 'S'; break;

        case 'STA': write8(s, resolveEA(s, a0), s.A); setNZ8(s.A); break;
        case 'STB': write8(s, resolveEA(s, a0), s.B); setNZ8(s.B); break;
        case 'STD': write16(s, resolveEA(s, a0), getD(s)); setNZ16(getD(s)); break;
        case 'STX': write16(s, resolveEA(s, a0), s.X); setNZ16(s.X); break;
        case 'STY': write16(s, resolveEA(s, a0), s.Y); setNZ16(s.Y); break;
        case 'STU': write16(s, resolveEA(s, a0), s.U); setNZ16(s.U); break;
        case 'STS': write16(s, resolveEA(s, a0), s.S); setNZ16(s.S); break;

        case 'ADDA': { const b = read8(s, a0), sum = s.A + b; s.cc.H = ((s.A & 0xf) + (b & 0xf)) > 0xf; s.cc.C = sum > 0xff; const r = sum & 0xff; s.cc.V = ((~(s.A ^ b)) & (s.A ^ r) & 0x80) !== 0; s.A = r; s.cc.N = (r & 0x80) !== 0; s.cc.Z = r === 0; s.lastChangedReg = 'A'; break; }
        case 'ADDB': { const b = read8(s, a0), sum = s.B + b; s.cc.H = ((s.B & 0xf) + (b & 0xf)) > 0xf; s.cc.C = sum > 0xff; const r = sum & 0xff; s.cc.V = ((~(s.B ^ b)) & (s.B ^ r) & 0x80) !== 0; s.B = r; s.cc.N = (r & 0x80) !== 0; s.cc.Z = r === 0; s.lastChangedReg = 'B'; break; }
        case 'ADDD': { const d = getD(s), b = read16(s, a0), sum = d + b; s.cc.C = sum > 0xffff; const r = sum & 0xffff; s.cc.V = ((~(d ^ b)) & (d ^ r) & 0x8000) !== 0; setD(s, r); s.cc.N = (r & 0x8000) !== 0; s.cc.Z = r === 0; break; }
        case 'SUBA':
        case 'CMPA': { const b = read8(s, a0), diff = s.A - b, r = diff & 0xff; s.cc.C = diff < 0; s.cc.V = ((s.A ^ b) & (s.A ^ r) & 0x80) !== 0; s.cc.N = (r & 0x80) !== 0; s.cc.Z = r === 0; if (op === 'SUBA') { s.A = r; s.lastChangedReg = 'A'; } break; }
        case 'SUBB':
        case 'CMPB': { const b = read8(s, a0), diff = s.B - b, r = diff & 0xff; s.cc.C = diff < 0; s.cc.V = ((s.B ^ b) & (s.B ^ r) & 0x80) !== 0; s.cc.N = (r & 0x80) !== 0; s.cc.Z = r === 0; if (op === 'SUBB') { s.B = r; s.lastChangedReg = 'B'; } break; }
        case 'SUBD':
        case 'CMPD': { const d = getD(s), b = read16(s, a0), diff = d - b, r = diff & 0xffff; s.cc.C = diff < 0; s.cc.V = ((d ^ b) & (d ^ r) & 0x8000) !== 0; s.cc.N = (r & 0x8000) !== 0; s.cc.Z = r === 0; if (op === 'SUBD') setD(s, r); break; }
        case 'CMPX': { const b = read16(s, a0), diff = s.X - b, r = diff & 0xffff; s.cc.C = diff < 0; s.cc.V = ((s.X ^ b) & (s.X ^ r) & 0x8000) !== 0; s.cc.N = (r & 0x8000) !== 0; s.cc.Z = r === 0; break; }
        case 'CMPY': { const b = read16(s, a0), diff = s.Y - b, r = diff & 0xffff; s.cc.C = diff < 0; s.cc.V = ((s.Y ^ b) & (s.Y ^ r) & 0x8000) !== 0; s.cc.N = (r & 0x8000) !== 0; s.cc.Z = r === 0; break; }

        case 'ANDA': s.A &= read8(s, a0); setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'ANDB': s.B &= read8(s, a0); setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'ORA': s.A |= read8(s, a0); setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'ORB': s.B |= read8(s, a0); setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'EORA': s.A ^= read8(s, a0); setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'EORB': s.B ^= read8(s, a0); setNZ8(s.B); s.lastChangedReg = 'B'; break;

        case 'INCA': s.A = (s.A + 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'INCB': s.B = (s.B + 1) & 0xff; setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'DECA': s.A = (s.A - 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'DECB': s.B = (s.B - 1) & 0xff; setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'CLRA': s.A = 0; setNZ8(0); s.cc.C = false; s.lastChangedReg = 'A'; break;
        case 'CLRB': s.B = 0; setNZ8(0); s.cc.C = false; s.lastChangedReg = 'B'; break;
        case 'NEGA': s.cc.C = s.A !== 0; s.A = (-s.A) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'NEGB': s.cc.C = s.B !== 0; s.B = (-s.B) & 0xff; setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'COMA': s.A = (~s.A) & 0xff; setNZ8(s.A); s.cc.C = true; s.lastChangedReg = 'A'; break;
        case 'COMB': s.B = (~s.B) & 0xff; setNZ8(s.B); s.cc.C = true; s.lastChangedReg = 'B'; break;
        case 'ASLA': s.cc.C = (s.A & 0x80) !== 0; s.A = (s.A << 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'ASLB': s.cc.C = (s.B & 0x80) !== 0; s.B = (s.B << 1) & 0xff; setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'LSRA': s.cc.C = (s.A & 1) !== 0; s.A >>= 1; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'LSRB': s.cc.C = (s.B & 1) !== 0; s.B >>= 1; setNZ8(s.B); s.lastChangedReg = 'B'; break;
        case 'TSTA': setNZ8(s.A); break;
        case 'TSTB': setNZ8(s.B); break;

        case 'MUL': {
            const res = (s.A * s.B) & 0xffff;
            setD(s, res);
            s.cc.Z = res === 0;
            s.cc.C = (res & 0x80) !== 0;
            break;
        }
        case 'ABX':
            s.X = (s.X + s.B) & 0xffff;
            s.lastChangedReg = 'X';
            break;
        case 'SEX':
            s.A = (s.B & 0x80) ? 0xff : 0x00;
            s.cc.N = (s.B & 0x80) !== 0;
            s.cc.Z = getD(s) === 0;
            s.lastChangedReg = 'D';
            break;
        case 'TFR':
            setRegByName(s, args[1], getRegByName(s, args[0]));
            break;
        case 'EXG': {
            const v0 = getRegByName(s, args[0]);
            const v1 = getRegByName(s, args[1]);
            setRegByName(s, args[0], v1);
            setRegByName(s, args[1], v0);
            break;
        }
        case 'LEAX': s.X = resolveEA(s, a0); s.cc.Z = s.X === 0; s.lastChangedReg = 'X'; break;
        case 'LEAY': s.Y = resolveEA(s, a0); s.cc.Z = s.Y === 0; s.lastChangedReg = 'Y'; break;
        case 'LEAU': s.U = resolveEA(s, a0); s.lastChangedReg = 'U'; break;
        case 'LEAS': s.S = resolveEA(s, a0); s.lastChangedReg = 'S'; break;

        case 'PSHS':
        case 'PSHU': {
            const useU = op === 'PSHU';
            const pushByte = (v: number) => {
                if (useU) { s.U = (s.U - 1) & 0xffff; write8(s, s.U, v); }
                else { s.S = (s.S - 1) & 0xffff; write8(s, s.S, v); }
            };
            for (let i = args.length - 1; i >= 0; i--) {
                const r = args[i].toUpperCase();
                if (['D', 'X', 'Y', 'U', 'S', 'PC'].includes(r)) {
                    const v = getRegByName(s, r);
                    pushByte(v & 0xff);
                    pushByte((v >> 8) & 0xff);
                } else {
                    pushByte(getRegByName(s, r));
                }
            }
            s.lastChangedReg = useU ? 'U' : 'S';
            break;
        }
        case 'PULS':
        case 'PULU': {
            const useU = op === 'PULU';
            const pullByte = () => {
                if (useU) { const v = s.memory[s.U]; s.U = (s.U + 1) & 0xffff; return v; }
                const v = s.memory[s.S]; s.S = (s.S + 1) & 0xffff; return v;
            };
            for (const regStr of args) {
                const r = regStr.toUpperCase();
                if (['D', 'X', 'Y', 'U', 'S', 'PC'].includes(r)) {
                    const hi = pullByte();
                    const lo = pullByte();
                    setRegByName(s, r, (hi << 8) | lo);
                } else {
                    setRegByName(s, r, pullByte());
                }
            }
            break;
        }

        case 'BSR':
        case 'JSR': {
            s.S = (s.S - 1) & 0xffff; write8(s, s.S, nextPc & 0xff);
            s.S = (s.S - 1) & 0xffff; write8(s, s.S, (nextPc >> 8) & 0xff);
            s.PC = (parseNum(a0, s.program.labels) ?? nextPc) & 0xffff;
            break;
        }
        case 'RTS': {
            const hi = s.memory[s.S]; s.S = (s.S + 1) & 0xffff;
            const lo = s.memory[s.S]; s.S = (s.S + 1) & 0xffff;
            s.PC = (hi << 8) | lo;
            break;
        }
        case 'JMP':
        case 'BRA':
        case 'BEQ':
        case 'BNE':
        case 'BCS':
        case 'BLO':
        case 'BCC':
        case 'BHS':
        case 'BMI':
        case 'BPL':
        case 'BGT':
        case 'BLT':
        case 'BGE':
        case 'BLE': {
            const taken =
                op === 'JMP' || op === 'BRA' ||
                (op === 'BEQ' && s.cc.Z) ||
                (op === 'BNE' && !s.cc.Z) ||
                ((op === 'BCS' || op === 'BLO') && s.cc.C) ||
                ((op === 'BCC' || op === 'BHS') && !s.cc.C) ||
                (op === 'BMI' && s.cc.N) ||
                (op === 'BPL' && !s.cc.N) ||
                (op === 'BGE' && s.cc.N === s.cc.V) ||
                (op === 'BLT' && s.cc.N !== s.cc.V) ||
                (op === 'BGT' && !s.cc.Z && s.cc.N === s.cc.V) ||
                (op === 'BLE' && (s.cc.Z || s.cc.N !== s.cc.V));
            if (taken) s.PC = (parseNum(a0, s.program.labels) ?? nextPc) & 0xffff;
            break;
        }
    }

    s.cycles += 2;
    return s;
}
