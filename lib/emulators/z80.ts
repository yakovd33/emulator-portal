export interface Z80Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Z80Instruction {
    addr: number;
    line: number;
    op: string;
    args: string[];
    raw: string;
}

export interface AssembledZ80 {
    ok: boolean;
    instructions: Z80Instruction[];
    addrToInst: Record<number, Z80Instruction>;
    addrToLine: Record<number, number>;
    dataWrites: { addr: number; value: number }[];
    diagnostics: Z80Diagnostic[];
    labels: Record<string, number>;
}

export interface Z80Flags {
    S: boolean;
    Z: boolean;
    H: boolean;
    PV: boolean;
    N: boolean;
    C: boolean;
}

export interface Z80State {
    // Main register set
    A: number; F: number;
    B: number; C: number;
    D: number; E: number;
    H: number; L: number;
    // Shadow (alternate) register set
    Ap: number; Fp: number;
    Bp: number; Cp: number;
    Dp: number; Ep: number;
    Hp: number; Lp: number;
    // Index & control registers
    IX: number; IY: number;
    SP: number; PC: number;
    I: number; R: number;
    IFF: boolean;
    memory: Uint8Array; // 64KB
    ports: Uint8Array;  // 256 I/O ports
    cycles: number;
    halted: boolean;
    lastChangedRegs: string[];
    lastChangedMem: number[];
    program: AssembledZ80;
}

export const ISA_Z80 = [
    { mnemonic: 'LD dst, src', desc: 'Load 8-bit or 16-bit register, memory (HL)/(nn)/(IX+d)/(IY+d), or immediate.', flags: 'None' },
    { mnemonic: 'EX AF, AF\' / EXX', desc: 'Swap main registers with alternate shadow bank (AF↔AF\', BC/DE/HL↔BC\'/DE\'/HL\').', flags: 'F↔F\'' },
    { mnemonic: 'LDIR / LDDR', desc: 'Block copy (HL) → (DE), decrement BC until BC = 0.', flags: 'H=0, PV=0, N=0' },
    { mnemonic: 'ADD / ADC / SUB / SBC', desc: '8-bit arithmetic on A, or 16-bit ADD HL/IX/IY, rr.', flags: 'S, Z, H, PV, N, C' },
    { mnemonic: 'AND / OR / XOR / CP', desc: 'Bitwise logic or compare against A.', flags: 'S, Z, H, PV, N, C' },
    { mnemonic: 'INC / DEC r|rr', desc: 'Increment or decrement 8-bit/16-bit register or (HL)/(IX+d).', flags: 'S, Z, H, PV, N (8-bit)' },
    { mnemonic: 'RLCA / RRCA / SLA / SRL', desc: 'Rotate or shift accumulator, register, or memory.', flags: 'S, Z, H, PV, N, C' },
    { mnemonic: 'BIT / SET / RES b, r', desc: 'Test, set, or clear bit b (0..7) of register or memory.', flags: 'Z (BIT)' },
    { mnemonic: 'DJNZ label', desc: 'Decrement B and jump relative if B ≠ 0 (classic Z80 loop).', flags: 'None' },
    { mnemonic: 'JP / JR [cc,] label', desc: 'Absolute or relative jump (unconditional or NZ/Z/NC/C/PO/PE/P/M).', flags: 'None' },
    { mnemonic: 'CALL / RET / PUSH / POP', desc: 'Subroutine call/return and 16-bit stack operations.', flags: 'None' },
    { mnemonic: 'IN / OUT', desc: 'Read/write 8-bit I/O port (0x00..0xFF).', flags: 'None' },
    { mnemonic: 'HALT / NOP', desc: 'Halt CPU execution or perform no operation.', flags: 'None' }
];

export const PRESETS_Z80: Record<string, { label: string; code: string }> = {
    block_ldir: {
        label: 'LDIR Block Memory Copy',
        code: [
            '; Copy 6 bytes from 0x2000 to 0x2010 using Z80 LDIR',
            'ORG 0x0000',
            'LD HL, 0x2000      ; Source pointer',
            'LD DE, 0x2010      ; Destination pointer',
            'LD BC, 0x0006      ; Byte count = 6',
            'LDIR               ; Repeat (DE)<-(HL), HL++, DE++, BC--',
            'LD A, (0x2015)     ; Verify last copied byte (0x5A)',
            'OUT (0x00), A      ; Show on Port 00 LEDs',
            'HALT',
            '',
            'ORG 0x2000',
            'DB 0x11, 0x22, 0x33, 0x44, 0x55, 0x5A'
        ].join('\n')
    },
    shadow_exx: {
        label: 'Shadow Register Bank Swap (EXX)',
        code: [
            '; Demonstrate Z80 main & shadow (alternate) register banks',
            'ORG 0x0000',
            'LD A, 0x42',
            'LD BC, 0x1122',
            'LD DE, 0x3344',
            'LD HL, 0x5566',
            'EX AF, AF\'         ; Park AF in AF\'',
            'EXX                ; Swap BC/DE/HL with BC\'/DE\'/HL\'',
            'LD A, 0x99',
            'LD BC, 0xAABB',
            'LD HL, 0xCCDD',
            'OUT (0x00), A      ; Output 0x99 from shadow A',
            'EX AF, AF\'         ; Restore original A (0x42)',
            'OUT (0x01), A      ; Output 0x42 on Port 01',
            'HALT'
        ].join('\n')
    },
    ix_struct: {
        label: 'IX Indexed Struct Access',
        code: [
            '; Sum struct fields using (IX+d) displacement addressing',
            'ORG 0x0000',
            'LD IX, 0x2000      ; Struct base pointer',
            'LD A, (IX+0)       ; Field 0 = 0x10',
            'ADD A, (IX+1)      ; + Field 1 (0x25) = 0x35',
            'ADD A, (IX+2)      ; + Field 2 (0x1B) = 0x50',
            'LD (IX+3), A       ; Store sum at 0x2003',
            'OUT (0x00), A',
            'HALT',
            '',
            'ORG 0x2000',
            'DB 0x10, 0x25, 0x1B, 0x00'
        ].join('\n')
    },
    djnz_chaser: {
        label: 'DJNZ Rotate LED Chaser',
        code: [
            '; Rotate bit left 7 times using DJNZ loop',
            'ORG 0x0000',
            'LD A, 0x01',
            'LD B, 0x07',
            'LOOP:',
            'OUT (0x00), A',
            'RLCA',
            'DJNZ LOOP',
            'OUT (0x00), A      ; Final value 0x80',
            'HALT'
        ].join('\n')
    },
    subroutine_sum: {
        label: 'CALL/RET Array Sum',
        code: [
            '; Sum 4 bytes via subroutine + stack',
            'ORG 0x0000',
            'LD SP, 0x3000',
            'LD HL, 0x2000',
            'LD B, 0x04',
            'CALL SUM_BYTES',
            'LD (0x2010), A     ; Store 0x64 (100)',
            'OUT (0x00), A',
            'HALT',
            '',
            'SUM_BYTES:',
            'XOR A',
            'NEXT:',
            'ADD A, (HL)',
            'INC HL',
            'DJNZ NEXT',
            'RET',
            '',
            'ORG 0x2000',
            'DB 10, 20, 30, 40'
        ].join('\n')
    }
};

export function packZ80Flags(f: Z80Flags): number {
    return (
        (f.S ? 0x80 : 0) |
        (f.Z ? 0x40 : 0) |
        (f.H ? 0x10 : 0) |
        (f.PV ? 0x04 : 0) |
        (f.N ? 0x02 : 0) |
        (f.C ? 0x01 : 0)
    );
}

export function unpackZ80Flags(byte: number): Z80Flags {
    return {
        S: Boolean(byte & 0x80),
        Z: Boolean(byte & 0x40),
        H: Boolean(byte & 0x10),
        PV: Boolean(byte & 0x04),
        N: Boolean(byte & 0x02),
        C: Boolean(byte & 0x01)
    };
}

function parityEven(v: number): boolean {
    let x = v & 0xff;
    let bits = 0;
    while (x) {
        bits += x & 1;
        x >>= 1;
    }
    return bits % 2 === 0;
}

function parseZ80Num(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim();
    if (!s) return null;
    const up = s.toUpperCase();
    if (up in labels) return labels[up];
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
    if (/^\$[0-9a-f]+$/i.test(s)) return parseInt(s.slice(1), 16);
    if (/^0b[01]+$/i.test(s)) return parseInt(s.slice(2), 2);
    if (/^[0-9][0-9a-f]*h$/i.test(s)) return parseInt(s.slice(0, -1), 16);
    if (/^'(.)'$/.test(s)) return s.charCodeAt(1);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

const VALID_Z80_OPS = new Set([
    'LD', 'EX', 'EXX', 'LDI', 'LDIR', 'LDD', 'LDDR', 'CPI', 'CPIR',
    'ADD', 'ADC', 'SUB', 'SBC', 'AND', 'OR', 'XOR', 'CP', 'INC', 'DEC',
    'DAA', 'CPL', 'NEG', 'CCF', 'SCF', 'RLCA', 'RRCA', 'RLA', 'RRA',
    'RLC', 'RRC', 'RL', 'RR', 'SLA', 'SRA', 'SRL', 'BIT', 'SET', 'RES',
    'JP', 'JR', 'DJNZ', 'CALL', 'RET', 'RST', 'PUSH', 'POP',
    'IN', 'OUT', 'NOP', 'HALT', 'DI', 'EI'
]);

export function assembleZ80(source: string): AssembledZ80 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Z80Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const dataWrites: { addr: number; value: number }[] = [];
    const rawInsts: { addr: number; line: number; op: string; args: string[]; raw: string }[] = [];
    let pc = 0;

    // Pass 1: Labels, EQU, ORG, DB/DW, and instruction addresses
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].trim();
        if (!noComment) continue;

        const equ = noComment.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+EQU\s+(.+)$/i);
        if (equ) {
            const val = parseZ80Num(equ[2], labels);
            if (val === null) diagnostics.push({ line: lineNum, message: `Invalid EQU value "${equ[2]}"`, severity: 'error' });
            else labels[equ[1].toUpperCase()] = val;
            continue;
        }

        let rest = noComment;
        const lbl = rest.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
        if (lbl) {
            labels[lbl[1].toUpperCase()] = pc;
            rest = lbl[2].trim();
            if (!rest) continue;
        }

        const m = rest.match(/^([A-Za-z]+)(?:\s+(.*))?$/);
        if (!m) {
            diagnostics.push({ line: lineNum, message: `Syntax error: ${rest}`, severity: 'error' });
            continue;
        }
        const op = m[1].toUpperCase();
        const argText = (m[2] ?? '').trim();
        const args = argText ? argText.split(',').map(a => a.trim()).filter(Boolean) : [];

        if (op === 'ORG') {
            const val = parseZ80Num(argText, labels);
            if (val === null || val < 0 || val > 0xffff) {
                diagnostics.push({ line: lineNum, message: `Invalid ORG address "${argText}"`, severity: 'error' });
            } else {
                pc = val;
            }
            continue;
        }
        if (op === 'END') continue;
        if (op === 'DB' || op === 'DEFB') {
            for (const a of args) {
                const v = parseZ80Num(a, labels);
                if (v === null) diagnostics.push({ line: lineNum, message: `Invalid DB byte "${a}"`, severity: 'error' });
                else {
                    dataWrites.push({ addr: pc & 0xffff, value: v & 0xff });
                    pc = (pc + 1) & 0xffff;
                }
            }
            continue;
        }
        if (op === 'DW' || op === 'DEFW') {
            for (const a of args) {
                const v = parseZ80Num(a, labels);
                if (v === null) diagnostics.push({ line: lineNum, message: `Invalid DW word "${a}"`, severity: 'error' });
                else {
                    dataWrites.push({ addr: pc & 0xffff, value: v & 0xff });
                    dataWrites.push({ addr: (pc + 1) & 0xffff, value: (v >> 8) & 0xff });
                    pc = (pc + 2) & 0xffff;
                }
            }
            continue;
        }

        if (!VALID_Z80_OPS.has(op)) {
            diagnostics.push({ line: lineNum, message: `Unknown Z80 instruction "${op}"`, severity: 'error' });
            continue;
        }

        rawInsts.push({ addr: pc, line: lineNum, op, args, raw: rest });
        pc = (pc + 1) & 0xffff;
    }

    const instructions: Z80Instruction[] = [];
    const addrToInst: Record<number, Z80Instruction> = {};
    const addrToLine: Record<number, number> = {};

    for (const inst of rawInsts) {
        // Basic target validation for jumps/calls
        if (inst.op === 'JP' || inst.op === 'JR' || inst.op === 'CALL' || inst.op === 'DJNZ') {
            const targetArg = inst.args[inst.args.length - 1];
            if (targetArg && targetArg.toUpperCase() !== '(HL)' && targetArg.toUpperCase() !== '(IX)' && targetArg.toUpperCase() !== '(IY)') {
                if (parseZ80Num(targetArg, labels) === null) {
                    diagnostics.push({ line: inst.line, message: `Undefined jump target "${targetArg}"`, severity: 'error' });
                }
            }
        }
        instructions.push(inst);
        addrToInst[inst.addr] = inst;
        addrToLine[inst.addr] = inst.line;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        addrToLine,
        dataWrites,
        diagnostics,
        labels
    };
}

export function createInitialZ80State(program: AssembledZ80): Z80State {
    const memory = new Uint8Array(65536);
    for (const w of program.dataWrites) {
        memory[w.addr & 0xffff] = w.value & 0xff;
    }
    const startAddr = program.instructions[0]?.addr ?? 0;
    return {
        A: 0, F: 0, B: 0, C: 0, D: 0, E: 0, H: 0, L: 0,
        Ap: 0, Fp: 0, Bp: 0, Cp: 0, Dp: 0, Ep: 0, Hp: 0, Lp: 0,
        IX: 0, IY: 0, SP: 0xfffe, PC: startAddr, I: 0, R: 0,
        IFF: true,
        memory,
        ports: new Uint8Array(256),
        cycles: 0,
        halted: false,
        lastChangedRegs: [],
        lastChangedMem: [],
        program
    };
}

export function cloneZ80State(s: Z80State): Z80State {
    return {
        ...s,
        memory: new Uint8Array(s.memory),
        ports: new Uint8Array(s.ports),
        lastChangedRegs: [],
        lastChangedMem: []
    };
}

const getBC = (s: Z80State) => ((s.B << 8) | s.C) & 0xffff;
const getDE = (s: Z80State) => ((s.D << 8) | s.E) & 0xffff;
const getHL = (s: Z80State) => ((s.H << 8) | s.L) & 0xffff;
const getAF = (s: Z80State) => ((s.A << 8) | s.F) & 0xffff;

function setPair(s: Z80State, name: string, val: number) {
    const v = val & 0xffff;
    const hi = (v >> 8) & 0xff;
    const lo = v & 0xff;
    switch (name.toUpperCase()) {
        case 'BC': s.B = hi; s.C = lo; s.lastChangedRegs.push('BC'); break;
        case 'DE': s.D = hi; s.E = lo; s.lastChangedRegs.push('DE'); break;
        case 'HL': s.H = hi; s.L = lo; s.lastChangedRegs.push('HL'); break;
        case 'AF': s.A = hi; s.F = lo; s.lastChangedRegs.push('AF'); break;
        case 'IX': s.IX = v; s.lastChangedRegs.push('IX'); break;
        case 'IY': s.IY = v; s.lastChangedRegs.push('IY'); break;
        case 'SP': s.SP = v; s.lastChangedRegs.push('SP'); break;
    }
}

function getPair(s: Z80State, name: string): number | null {
    switch (name.toUpperCase()) {
        case 'BC': return getBC(s);
        case 'DE': return getDE(s);
        case 'HL': return getHL(s);
        case 'AF': return getAF(s);
        case 'IX': return s.IX;
        case 'IY': return s.IY;
        case 'SP': return s.SP;
        default: return null;
    }
}

function resolveIndirectAddr(s: Z80State, tok: string): number | null {
    const m = tok.trim().match(/^\((.+)\)$/);
    if (!m) return null;
    const inner = m[1].trim().toUpperCase();
    if (inner === 'HL') return getHL(s);
    if (inner === 'BC') return getBC(s);
    if (inner === 'DE') return getDE(s);
    if (inner === 'IX') return s.IX;
    if (inner === 'IY') return s.IY;
    const idxMatch = inner.match(/^(IX|IY)\s*([+-])\s*(.+)$/);
    if (idxMatch) {
        const base = idxMatch[1] === 'IX' ? s.IX : s.IY;
        const off = parseZ80Num(idxMatch[3], s.program.labels) ?? 0;
        const signedOff = idxMatch[2] === '+' ? off : -off;
        return (base + signedOff) & 0xffff;
    }
    const addr = parseZ80Num(m[1], s.program.labels);
    return addr !== null ? addr & 0xffff : null;
}

function read8(s: Z80State, tok: string): number {
    const up = tok.trim().toUpperCase();
    switch (up) {
        case 'A': return s.A;
        case 'B': return s.B;
        case 'C': return s.C;
        case 'D': return s.D;
        case 'E': return s.E;
        case 'H': return s.H;
        case 'L': return s.L;
        case 'I': return s.I;
        case 'R': return s.R;
    }
    const addr = resolveIndirectAddr(s, tok);
    if (addr !== null) return s.memory[addr];
    return (parseZ80Num(tok, s.program.labels) ?? 0) & 0xff;
}

function write8(s: Z80State, tok: string, val: number) {
    const v = val & 0xff;
    const up = tok.trim().toUpperCase();
    switch (up) {
        case 'A': s.A = v; s.lastChangedRegs.push('AF'); return;
        case 'B': s.B = v; s.lastChangedRegs.push('BC'); return;
        case 'C': s.C = v; s.lastChangedRegs.push('BC'); return;
        case 'D': s.D = v; s.lastChangedRegs.push('DE'); return;
        case 'E': s.E = v; s.lastChangedRegs.push('DE'); return;
        case 'H': s.H = v; s.lastChangedRegs.push('HL'); return;
        case 'L': s.L = v; s.lastChangedRegs.push('HL'); return;
        case 'I': s.I = v; return;
        case 'R': s.R = v; return;
    }
    const addr = resolveIndirectAddr(s, tok);
    if (addr !== null) {
        s.memory[addr] = v;
        s.lastChangedMem.push(addr);
    }
}

function checkCond(s: Z80State, cc: string): boolean {
    const f = unpackZ80Flags(s.F);
    switch (cc.toUpperCase()) {
        case 'NZ': return !f.Z;
        case 'Z': return f.Z;
        case 'NC': return !f.C;
        case 'C': return f.C;
        case 'PO': return !f.PV;
        case 'PE': return f.PV;
        case 'P': return !f.S;
        case 'M': return f.S;
        default: return true;
    }
}

export function stepZ80(prev: Z80State): Z80State {
    if (prev.halted) return prev;
    const s = cloneZ80State(prev);
    const inst = s.program.addrToInst[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.PC = (s.PC + 1) & 0xffff;
    s.R = ((s.R + 1) & 0x7f) | (s.R & 0x80);
    s.cycles += 4;

    const { op, args } = inst;
    const f = unpackZ80Flags(s.F);

    const push16 = (val: number) => {
        s.SP = (s.SP - 1) & 0xffff;
        s.memory[s.SP] = (val >> 8) & 0xff;
        s.SP = (s.SP - 1) & 0xffff;
        s.memory[s.SP] = val & 0xff;
        s.lastChangedRegs.push('SP');
    };
    const pop16 = (): number => {
        const lo = s.memory[s.SP];
        s.SP = (s.SP + 1) & 0xffff;
        const hi = s.memory[s.SP];
        s.SP = (s.SP + 1) & 0xffff;
        s.lastChangedRegs.push('SP');
        return ((hi << 8) | lo) & 0xffff;
    };

    const setAddFlags = (a: number, b: number, cIn: number) => {
        const sum = a + b + cIn;
        const res = sum & 0xff;
        const overflow = ((~(a ^ b) & (a ^ res)) & 0x80) !== 0;
        s.F = packZ80Flags({
            S: (res & 0x80) !== 0,
            Z: res === 0,
            H: ((a & 0x0f) + (b & 0x0f) + cIn) > 0x0f,
            PV: overflow,
            N: false,
            C: sum > 0xff
        });
        s.lastChangedRegs.push('AF');
        return res;
    };

    const setSubFlags = (a: number, b: number, cIn: number) => {
        const diff = a - b - cIn;
        const res = diff & 0xff;
        const overflow = (((a ^ b) & (a ^ res)) & 0x80) !== 0;
        s.F = packZ80Flags({
            S: (res & 0x80) !== 0,
            Z: res === 0,
            H: ((a & 0x0f) - (b & 0x0f) - cIn) < 0,
            PV: overflow,
            N: true,
            C: diff < 0
        });
        s.lastChangedRegs.push('AF');
        return res;
    };

    switch (op) {
        case 'NOP':
            break;
        case 'HALT':
            s.halted = true;
            break;
        case 'DI':
            s.IFF = false;
            break;
        case 'EI':
            s.IFF = true;
            break;
        case 'LD': {
            const [dst, src] = args;
            const dstPair = getPair(s, dst);
            if (dstPair !== null) {
                const srcPair = getPair(s, src);
                if (srcPair !== null) {
                    setPair(s, dst, srcPair);
                } else {
                    const addr = resolveIndirectAddr(s, src);
                    if (addr !== null) {
                        setPair(s, dst, s.memory[addr] | (s.memory[(addr + 1) & 0xffff] << 8));
                    } else {
                        setPair(s, dst, parseZ80Num(src, s.program.labels) ?? 0);
                    }
                }
            } else {
                const srcPair = getPair(s, src);
                const dstAddr = resolveIndirectAddr(s, dst);
                if (srcPair !== null && dstAddr !== null) {
                    s.memory[dstAddr] = srcPair & 0xff;
                    s.memory[(dstAddr + 1) & 0xffff] = (srcPair >> 8) & 0xff;
                    s.lastChangedMem.push(dstAddr, (dstAddr + 1) & 0xffff);
                } else {
                    write8(s, dst, read8(s, src));
                }
            }
            break;
        }
        case 'EX': {
            const a0 = args[0]?.toUpperCase();
            const a1 = args[1]?.toUpperCase();
            if (a0 === 'DE' && a1 === 'HL') {
                const td = s.D; const te = s.E;
                s.D = s.H; s.E = s.L;
                s.H = td; s.L = te;
                s.lastChangedRegs.push('DE', 'HL');
            } else if (a0 === 'AF' && a1 === "AF'") {
                const ta = s.A; const tf = s.F;
                s.A = s.Ap; s.F = s.Fp;
                s.Ap = ta; s.Fp = tf;
                s.lastChangedRegs.push('AF', "AF'");
            } else if (a0 === '(SP)' && a1 === 'HL') {
                const lo = s.memory[s.SP];
                const hi = s.memory[(s.SP + 1) & 0xffff];
                s.memory[s.SP] = s.L;
                s.memory[(s.SP + 1) & 0xffff] = s.H;
                s.L = lo; s.H = hi;
                s.lastChangedRegs.push('HL');
            }
            break;
        }
        case 'EXX': {
            [s.B, s.Bp] = [s.Bp, s.B];
            [s.C, s.Cp] = [s.Cp, s.C];
            [s.D, s.Dp] = [s.Dp, s.D];
            [s.E, s.Ep] = [s.Ep, s.E];
            [s.H, s.Hp] = [s.Hp, s.H];
            [s.L, s.Lp] = [s.Lp, s.L];
            s.lastChangedRegs.push('BC', 'DE', 'HL', "BC'", "DE'", "HL'");
            break;
        }
        case 'LDI':
        case 'LDIR':
        case 'LDD':
        case 'LDDR': {
            const dir = op === 'LDI' || op === 'LDIR' ? 1 : -1;
            const repeat = op === 'LDIR' || op === 'LDDR';
            let hl = getHL(s);
            let de = getDE(s);
            let bc = getBC(s);
            const val = s.memory[hl];
            s.memory[de] = val;
            s.lastChangedMem.push(de);
            hl = (hl + dir) & 0xffff;
            de = (de + dir) & 0xffff;
            bc = (bc - 1) & 0xffff;
            setPair(s, 'HL', hl);
            setPair(s, 'DE', de);
            setPair(s, 'BC', bc);
            s.F = packZ80Flags({ ...f, H: false, N: false, PV: bc !== 0 });
            s.cycles += repeat && bc !== 0 ? 17 : 12;
            if (repeat && bc !== 0) {
                s.PC = (s.PC - 1) & 0xffff; // Re-execute until BC == 0
            }
            break;
        }
        case 'ADD': {
            if (args.length === 2 && getPair(s, args[0]) !== null) {
                const a = getPair(s, args[0])!;
                const b = getPair(s, args[1]) ?? 0;
                const sum = a + b;
                setPair(s, args[0], sum);
                s.F = packZ80Flags({ ...f, H: ((a & 0x0fff) + (b & 0x0fff)) > 0x0fff, N: false, C: sum > 0xffff });
            } else {
                const rhs = args.length === 2 ? args[1] : args[0];
                s.A = setAddFlags(s.A, read8(s, rhs), 0);
            }
            break;
        }
        case 'ADC': {
            const rhs = args.length === 2 ? args[1] : args[0];
            s.A = setAddFlags(s.A, read8(s, rhs), f.C ? 1 : 0);
            break;
        }
        case 'SUB': {
            const rhs = args.length === 2 ? args[1] : args[0];
            s.A = setSubFlags(s.A, read8(s, rhs), 0);
            break;
        }
        case 'SBC': {
            const rhs = args.length === 2 ? args[1] : args[0];
            s.A = setSubFlags(s.A, read8(s, rhs), f.C ? 1 : 0);
            break;
        }
        case 'CP': {
            const rhs = args.length === 2 ? args[1] : args[0];
            setSubFlags(s.A, read8(s, rhs), 0);
            break;
        }
        case 'AND': {
            const rhs = args.length === 2 ? args[1] : args[0];
            s.A = (s.A & read8(s, rhs)) & 0xff;
            s.F = packZ80Flags({ S: (s.A & 0x80) !== 0, Z: s.A === 0, H: true, PV: parityEven(s.A), N: false, C: false });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'OR': {
            const rhs = args.length === 2 ? args[1] : args[0];
            s.A = (s.A | read8(s, rhs)) & 0xff;
            s.F = packZ80Flags({ S: (s.A & 0x80) !== 0, Z: s.A === 0, H: false, PV: parityEven(s.A), N: false, C: false });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'XOR': {
            const rhs = args.length === 2 ? args[1] : args[0];
            s.A = (s.A ^ read8(s, rhs)) & 0xff;
            s.F = packZ80Flags({ S: (s.A & 0x80) !== 0, Z: s.A === 0, H: false, PV: parityEven(s.A), N: false, C: false });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'INC': {
            const p = getPair(s, args[0]);
            if (p !== null) {
                setPair(s, args[0], p + 1);
            } else {
                const cur = read8(s, args[0]);
                const res = (cur + 1) & 0xff;
                write8(s, args[0], res);
                s.F = packZ80Flags({ S: (res & 0x80) !== 0, Z: res === 0, H: (cur & 0x0f) === 0x0f, PV: cur === 0x7f, N: false, C: f.C });
            }
            break;
        }
        case 'DEC': {
            const p = getPair(s, args[0]);
            if (p !== null) {
                setPair(s, args[0], p - 1);
            } else {
                const cur = read8(s, args[0]);
                const res = (cur - 1) & 0xff;
                write8(s, args[0], res);
                s.F = packZ80Flags({ S: (res & 0x80) !== 0, Z: res === 0, H: (cur & 0x0f) === 0x00, PV: cur === 0x80, N: true, C: f.C });
            }
            break;
        }
        case 'CPL':
            s.A = (~s.A) & 0xff;
            s.F = packZ80Flags({ ...f, H: true, N: true });
            s.lastChangedRegs.push('AF');
            break;
        case 'NEG':
            s.A = setSubFlags(0, s.A, 0);
            break;
        case 'SCF':
            s.F = packZ80Flags({ ...f, H: false, N: false, C: true });
            s.lastChangedRegs.push('AF');
            break;
        case 'CCF':
            s.F = packZ80Flags({ ...f, H: f.C, N: false, C: !f.C });
            s.lastChangedRegs.push('AF');
            break;
        case 'RLCA': {
            const bit7 = (s.A >> 7) & 1;
            s.A = ((s.A << 1) | bit7) & 0xff;
            s.F = packZ80Flags({ ...f, H: false, N: false, C: Boolean(bit7) });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'RRCA': {
            const bit0 = s.A & 1;
            s.A = ((s.A >> 1) | (bit0 << 7)) & 0xff;
            s.F = packZ80Flags({ ...f, H: false, N: false, C: Boolean(bit0) });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'RLA': {
            const bit7 = (s.A >> 7) & 1;
            s.A = ((s.A << 1) | (f.C ? 1 : 0)) & 0xff;
            s.F = packZ80Flags({ ...f, H: false, N: false, C: Boolean(bit7) });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'RRA': {
            const bit0 = s.A & 1;
            s.A = ((s.A >> 1) | (f.C ? 0x80 : 0)) & 0xff;
            s.F = packZ80Flags({ ...f, H: false, N: false, C: Boolean(bit0) });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'SLA':
        case 'SRA':
        case 'SRL': {
            const v = read8(s, args[0]);
            let res = 0;
            let carry = false;
            if (op === 'SLA') {
                carry = Boolean(v & 0x80);
                res = (v << 1) & 0xff;
            } else if (op === 'SRA') {
                carry = Boolean(v & 0x01);
                res = ((v >> 1) | (v & 0x80)) & 0xff;
            } else {
                carry = Boolean(v & 0x01);
                res = (v >> 1) & 0xff;
            }
            write8(s, args[0], res);
            s.F = packZ80Flags({ S: (res & 0x80) !== 0, Z: res === 0, H: false, PV: parityEven(res), N: false, C: carry });
            break;
        }
        case 'BIT': {
            const b = parseZ80Num(args[0], s.program.labels) ?? 0;
            const v = read8(s, args[1]);
            const bitSet = Boolean((v >> (b & 7)) & 1);
            s.F = packZ80Flags({ ...f, Z: !bitSet, H: true, N: false });
            s.lastChangedRegs.push('AF');
            break;
        }
        case 'SET': {
            const b = parseZ80Num(args[0], s.program.labels) ?? 0;
            write8(s, args[1], read8(s, args[1]) | (1 << (b & 7)));
            break;
        }
        case 'RES': {
            const b = parseZ80Num(args[0], s.program.labels) ?? 0;
            write8(s, args[1], read8(s, args[1]) & ~(1 << (b & 7)));
            break;
        }
        case 'JP':
        case 'JR': {
            const condOk = args.length === 2 ? checkCond(s, args[0]) : true;
            const target = args[args.length - 1];
            if (condOk) {
                const up = target.toUpperCase();
                if (up === '(HL)') s.PC = getHL(s);
                else if (up === '(IX)') s.PC = s.IX;
                else if (up === '(IY)') s.PC = s.IY;
                else s.PC = (parseZ80Num(target, s.program.labels) ?? s.PC) & 0xffff;
                s.cycles += 6;
            }
            break;
        }
        case 'DJNZ': {
            s.B = (s.B - 1) & 0xff;
            s.lastChangedRegs.push('BC');
            if (s.B !== 0) {
                s.PC = (parseZ80Num(args[0], s.program.labels) ?? s.PC) & 0xffff;
                s.cycles += 9;
            }
            break;
        }
        case 'CALL': {
            const condOk = args.length === 2 ? checkCond(s, args[0]) : true;
            if (condOk) {
                push16(s.PC);
                s.PC = (parseZ80Num(args[args.length - 1], s.program.labels) ?? s.PC) & 0xffff;
                s.cycles += 13;
            }
            break;
        }
        case 'RET': {
            const condOk = args.length === 1 ? checkCond(s, args[0]) : true;
            if (condOk) {
                s.PC = pop16();
                s.cycles += 6;
            }
            break;
        }
        case 'PUSH':
            push16(getPair(s, args[0]) ?? 0);
            s.cycles += 7;
            break;
        case 'POP':
            setPair(s, args[0], pop16());
            s.cycles += 6;
            break;
        case 'OUT': {
            const portAddr = args[0].toUpperCase() === '(C)'
                ? s.C
                : (resolveIndirectAddr(s, args[0]) ?? 0) & 0xff;
            s.ports[portAddr] = read8(s, args[1]);
            s.cycles += 7;
            break;
        }
        case 'IN': {
            const portAddr = args[1].toUpperCase() === '(C)'
                ? s.C
                : (resolveIndirectAddr(s, args[1]) ?? 0) & 0xff;
            write8(s, args[0], s.ports[portAddr]);
            s.cycles += 7;
            break;
        }
    }

    return s;
}
