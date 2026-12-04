export interface Stm8Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Stm8Instruction {
    addr: number; // 24-bit flash address starting at 0x008000
    line: number;
    op: string;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledStm8 {
    ok: boolean;
    instructions: Stm8Instruction[];
    addrToInst: Record<number, Stm8Instruction>;
    labels: Record<string, number>;
    diagnostics: Stm8Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface Stm8Flags {
    V: boolean;  // Overflow (bit 7)
    I1: boolean; // Interrupt mask 1 (bit 5)
    H: boolean;  // Half-carry (bit 4)
    I0: boolean; // Interrupt mask 0 (bit 3)
    N: boolean;  // Negative (bit 2)
    Z: boolean;  // Zero (bit 1)
    C: boolean;  // Carry (bit 0)
}

export interface Stm8State {
    A: number;         // 8-bit accumulator
    X: number;         // 16-bit index X
    Y: number;         // 16-bit index Y
    SP: number;        // 16-bit stack pointer (default 0x03FF)
    PC: number;        // 24-bit program counter (default 0x008000)
    cc: Stm8Flags;
    ram: Uint8Array;   // 1KB SRAM at 0x0000..0x03FF
    pbOdr: number;     // 0x5005 Port B output LEDs
    pbIdr: number;     // 0x5006 Port B input switches
    pdOdr: number;     // 0x500F Port D output LEDs
    tim1Ccr1: number;  // 0x5265 TIM1 PWM duty (0..255)
    cycles: number;
    halted: boolean;
    lastInst: Stm8Instruction | null;
    lastChangedReg: string | null;
    lastChangedRam: number | null;
    program: AssembledStm8;
}

export const STM8_RAM_SIZE = 1024;
export const STM8_MMIO: Record<string, number> = {
    PB_ODR: 0x5005,
    PB_IDR: 0x5006,
    PD_ODR: 0x500f,
    TIM1_CCR1: 0x5265
};

export const ISA_STM8 = [
    { mnemonic: 'LD dst, src / LDW X|Y, src', category: 'Load / Store', flags: 'N Z', desc: 'Load or store 8-bit A or 16-bit X/Y index registers.' },
    { mnemonic: 'MOV mem, #imm / mem', category: 'Load / Store', flags: '—', desc: 'Memory-to-memory or immediate-to-memory byte copy without using A.' },
    { mnemonic: 'ADD / ADC / SUB / SBC / CP', category: 'Arithmetic', flags: 'V H N Z C', desc: '8-bit arithmetic or compare on accumulator A.' },
    { mnemonic: 'ADDW / SUBW / CPW X|Y, #imm', category: '16-Bit Math', flags: 'V N Z C', desc: '16-bit arithmetic or compare on index register X or Y.' },
    { mnemonic: 'MUL X|Y, A / DIV X|Y, A', category: '16-Bit Math', flags: 'H=0 C=0 / Z C', desc: 'Hardware 8×8→16 multiply or 16÷8 divide (quotient in X/Y, rem in A).' },
    { mnemonic: 'INC / DEC / INCW / DECW', category: 'Arithmetic', flags: 'N Z', desc: 'Increment or decrement 8-bit A/mem or 16-bit X/Y.' },
    { mnemonic: 'AND / OR / XOR / CPL / NEG', category: 'Logic', flags: 'N Z', desc: 'Bitwise logic, complement, or two\'s complement negate.' },
    { mnemonic: 'SWAP A / SWAPW X|Y', category: 'Bit & Shift', flags: 'N Z', desc: 'Swap nibbles of A or bytes of X/Y.' },
    { mnemonic: 'SLL / SRL / SRA / RLC / RRC', category: 'Bit & Shift', flags: 'N Z C', desc: 'Shift or rotate 8-bit A through Carry.' },
    { mnemonic: 'BSET / BRES / BCPL mem, #bit', category: 'Bit Ops', flags: '—', desc: 'Atomic set, reset, or toggle of bit 0–7 in RAM or GPIO register.' },
    { mnemonic: 'JP / JRA / JREQ / JRNE / JRC / JRNC', category: 'Branch', flags: '—', desc: 'Absolute or conditional relative jump.' },
    { mnemonic: 'PUSH / POP / CALL / RET / HALT', category: 'Stack & Control', flags: '—', desc: 'Stack operations, subroutine call/return, or halt.' }
];

export const PRESETS_STM8: Record<string, { label: string; code: string }> = {
    gpio_shift: {
        label: 'Port B LED Chaser (RLC & DECW)',
        code: `; STM8S / STM8 — Port B LED Chaser
; Shifts a bit left across PB_ODR ($5005) using X as loop counter
        LD   A, #$01
        LDW  X, #$0008
LOOP:
        LD   PB_ODR, A        ; Drive Port B LEDs
        SLL  A                ; Shift LED left
        DECW X                ; 16-bit decrement X
        JRNE LOOP             ; Repeat while X != 0

        LD   A, #$FF
        LD   PB_ODR, A        ; All 8 LEDs ON
        HALT`
    },
    mul_div_16: {
        label: 'Hardware MUL & DIV (16-Bit)',
        code: `; STM8 Hardware 8x8 Multiply & 16/8 Divide
; Computes (15 * 12) = 180, then divides 180 / 7 -> Q=25, R=5
        LDW  X, #$000F        ; X_low = 15
        LD   A, #$0C          ; A = 12
        MUL  X, A             ; X = 15 * 12 = 180 (0x00B4)
        LDW  $0010, X         ; Save 180 in RAM $0010..$0011

        LD   A, #$07          ; Divisor = 7
        DIV  X, A             ; X = 25 (quotient), A = 5 (remainder)
        LD   $0012, A         ; Store remainder (5) at RAM $0012
        LD   PB_ODR, A        ; Show remainder on Port B LEDs
        HALT`
    },
    bit_ops_bset: {
        label: 'Atomic BSET / BRES / BCPL',
        code: `; STM8 Atomic Bit Manipulation on GPIO & RAM
        CLR  $0020
        BSET $0020, #0        ; Set bit 0 -> $01
        BSET $0020, #3        ; Set bit 3 -> $09
        BSET $0020, #7        ; Set bit 7 -> $89
        BCPL $0020, #3        ; Toggle bit 3 -> $81
        LD   A, $0020
        LD   PD_ODR, A        ; Display $81 on Port D LEDs
        SWAP A                ; Swap nibbles -> $18
        LD   PB_ODR, A        ; Display $18 on Port B LEDs
        HALT`
    },
    tim1_pwm: {
        label: 'TIM1 PWM Duty Ramp',
        code: `; STM8 TIM1 PWM Ramp (TIM1_CCR1 = $5265)
        LD   A, #$00
        LDW  Y, #$0008
RAMP:
        ADD  A, #$1F          ; Step duty by +31
        LD   TIM1_CCR1, A     ; Update TIM1 PWM bar
        LD   PB_ODR, A
        DECW Y
        JRNE RAMP
        HALT`
    },
    subroutine_sum: {
        label: 'Indexed RAM Sum & CALL/RET',
        code: `; STM8 Indexed Addressing (X) & Subroutine CALL
        MOV  $0000, #$0A      ; 10
        MOV  $0001, #$14      ; 20
        MOV  $0002, #$1E      ; 30
        MOV  $0003, #$28      ; 40
        CALL SUM4             ; Returns sum (100) in A
        LD   $0004, A         ; Save 100 ($64) in RAM $0004
        LD   PB_ODR, A
        HALT

SUM4:
        CLR  A
        LDW  X, #$0000
S_LOOP:
        ADD  A, (X)
        INCW X
        CPW  X, #$0004
        JRNE S_LOOP
        RET`
    }
};

export function packCc(f: Stm8Flags): number {
    return (
        (f.V ? 0x80 : 0) |
        (f.I1 ? 0x20 : 0) |
        (f.H ? 0x10 : 0) |
        (f.I0 ? 0x08 : 0) |
        (f.N ? 0x04 : 0) |
        (f.Z ? 0x02 : 0) |
        (f.C ? 0x01 : 0)
    );
}

const VALID_OPS = new Set([
    'LD', 'LDW', 'MOV', 'CLR', 'CLRW',
    'ADD', 'ADC', 'SUB', 'SBC', 'CP', 'ADDW', 'SUBW', 'CPW', 'MUL', 'DIV',
    'INC', 'DEC', 'INCW', 'DECW',
    'AND', 'OR', 'XOR', 'CPL', 'NEG', 'SWAP', 'SWAPW',
    'SLL', 'SRL', 'SRA', 'RLC', 'RRC',
    'BSET', 'BRES', 'BCPL',
    'PUSH', 'POP', 'PUSHW', 'POPW',
    'JP', 'JRA', 'JREQ', 'JRNE', 'JRC', 'JRULT', 'JRNC', 'JRUGE', 'JRMI', 'JRPL',
    'CALL', 'RET', 'NOP', 'HALT', 'WFI'
]);

function parseNum(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim().replace(/^#/, '');
    if (!s) return null;
    const u = s.toUpperCase();
    if (u in STM8_MMIO) return STM8_MMIO[u];
    if (u in labels) return labels[u];
    if (s.startsWith('$')) {
        const v = parseInt(s.slice(1), 16);
        return Number.isNaN(v) ? null : v;
    }
    if (/^0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

export function assembleStm8(source: string): AssembledStm8 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Stm8Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const rawInsts: { line: number; addr: number; op: string; args: string[]; raw: string; size: number }[] = [];

    let pc = 0x008000;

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
        if (rest.startsWith('.')) continue;

        const tokMatch = rest.match(/^([A-Za-z][A-Za-z0-9_.]*)(?:\s+(.*))?$/);
        if (!tokMatch) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Syntax error: "${rest}"` });
            continue;
        }

        const op = tokMatch[1].toUpperCase();
        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown STM8 opcode "${op}"` });
            continue;
        }

        const argStr = (tokMatch[2] || '').trim();
        const args = argStr ? argStr.split(',').map(a => a.trim()).filter(Boolean) : [];
        const size = args.length === 0 ? 1 : op.endsWith('W') || op === 'MOV' || op === 'BSET' || op === 'BRES' || op === 'BCPL' ? 3 : 2;
        rawInsts.push({ line: lineNum, addr: pc, op, args, raw: rest, size });
        pc = (pc + size) & 0xffffff;
    }

    const instructions: Stm8Instruction[] = [];
    const addrToInst: Record<number, Stm8Instruction> = {};
    const jumpOps = new Set(['JP', 'JRA', 'JREQ', 'JRNE', 'JRC', 'JRULT', 'JRNC', 'JRUGE', 'JRMI', 'JRPL', 'CALL']);
    let totalBytes = 0;

    for (const item of rawInsts) {
        if (jumpOps.has(item.op)) {
            const target = item.args[0] ?? '';
            if (parseNum(target, labels) === null) {
                diagnostics.push({ line: item.line, severity: 'error', message: `Undefined jump target "${target}"` });
            }
        }
        instructions.push(item);
        addrToInst[item.addr] = item;
        totalBytes += item.size;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        diagnostics,
        startAddr: instructions[0]?.addr ?? 0x008000,
        totalBytes
    };
}

export function createInitialStm8State(program: AssembledStm8): Stm8State {
    return {
        A: 0,
        X: 0,
        Y: 0,
        SP: 0x03ff,
        PC: program.startAddr,
        cc: { V: false, I1: true, H: false, I0: true, N: false, Z: false, C: false },
        ram: new Uint8Array(STM8_RAM_SIZE),
        pbOdr: 0,
        pbIdr: 0,
        pdOdr: 0,
        tim1Ccr1: 0,
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedRam: null,
        program
    };
}

export function cloneStm8State(s: Stm8State): Stm8State {
    return {
        ...s,
        cc: { ...s.cc },
        ram: new Uint8Array(s.ram)
    };
}

function readByte(s: Stm8State, addr: number): number {
    const a = addr & 0xffff;
    if (a === STM8_MMIO.PB_ODR) return s.pbOdr & 0xff;
    if (a === STM8_MMIO.PB_IDR) return s.pbIdr & 0xff;
    if (a === STM8_MMIO.PD_ODR) return s.pdOdr & 0xff;
    if (a === STM8_MMIO.TIM1_CCR1) return s.tim1Ccr1 & 0xff;
    if (a < STM8_RAM_SIZE) return s.ram[a];
    return 0;
}

function writeByte(s: Stm8State, addr: number, val: number) {
    const a = addr & 0xffff;
    const v = val & 0xff;
    if (a === STM8_MMIO.PB_ODR) { s.pbOdr = v; return; }
    if (a === STM8_MMIO.PD_ODR) { s.pdOdr = v; return; }
    if (a === STM8_MMIO.TIM1_CCR1) { s.tim1Ccr1 = v; return; }
    if (a < STM8_RAM_SIZE) {
        s.ram[a] = v;
        s.lastChangedRam = a;
    }
}

function resolveAddr(s: Stm8State, expr: string): number {
    const u = expr.trim().toUpperCase();
    if (u === '(X)') return s.X;
    if (u === '(Y)') return s.Y;
    return (parseNum(expr, s.program.labels) ?? 0) & 0xffff;
}

function readVal8(s: Stm8State, expr: string): number {
    const t = expr.trim();
    const u = t.toUpperCase();
    if (u === 'A') return s.A;
    if (u === '(X)') return readByte(s, s.X);
    if (u === '(Y)') return readByte(s, s.Y);
    if (t.startsWith('#')) return (parseNum(t, s.program.labels) ?? 0) & 0xff;
    return readByte(s, resolveAddr(s, t));
}

export function stepStm8(prev: Stm8State): Stm8State {
    if (prev.halted) return prev;
    const s = cloneStm8State(prev);
    s.lastChangedReg = null;
    s.lastChangedRam = null;

    const inst = s.program.addrToInst[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.PC + inst.size) & 0xffffff;
    s.PC = nextPc;

    const { op, args } = inst;
    const u0 = (args[0] ?? '').toUpperCase();
    const u1 = (args[1] ?? '').toUpperCase();

    const setNZ8 = (v: number) => {
        s.cc.Z = (v & 0xff) === 0;
        s.cc.N = (v & 0x80) !== 0;
    };
    const setNZ16 = (v: number) => {
        s.cc.Z = (v & 0xffff) === 0;
        s.cc.N = (v & 0x8000) !== 0;
    };

    switch (op) {
        case 'NOP': break;
        case 'HALT':
        case 'WFI':
            s.halted = true;
            break;

        case 'LD': {
            if (u0 === 'A') {
                s.A = readVal8(s, args[1]);
                setNZ8(s.A);
                s.lastChangedReg = 'A';
            } else {
                const v = readVal8(s, args[1]);
                writeByte(s, resolveAddr(s, args[0]), v);
                setNZ8(v);
            }
            break;
        }
        case 'LDW': {
            if (u0 === 'X' || u0 === 'Y') {
                let v: number;
                if (u1 === 'X') v = s.X;
                else if (u1 === 'Y') v = s.Y;
                else if (u1 === 'SP') v = s.SP;
                else if (args[1].trim().startsWith('#')) v = (parseNum(args[1], s.program.labels) ?? 0) & 0xffff;
                else {
                    const a = resolveAddr(s, args[1]);
                    v = (readByte(s, a) << 8) | readByte(s, a + 1); // STM8 is big-endian!
                }
                if (u0 === 'X') s.X = v; else s.Y = v;
                setNZ16(v);
                s.lastChangedReg = u0;
            } else {
                const a = resolveAddr(s, args[0]);
                const v = u1 === 'Y' ? s.Y : s.X;
                writeByte(s, a, (v >> 8) & 0xff);
                writeByte(s, a + 1, v & 0xff);
                setNZ16(v);
            }
            break;
        }
        case 'MOV': {
            const v = readVal8(s, args[1]);
            writeByte(s, resolveAddr(s, args[0]), v);
            break;
        }
        case 'CLR': {
            if (u0 === 'A') { s.A = 0; s.lastChangedReg = 'A'; }
            else writeByte(s, resolveAddr(s, args[0]), 0);
            s.cc.N = false; s.cc.Z = true;
            break;
        }
        case 'CLRW': {
            if (u0 === 'Y') { s.Y = 0; s.lastChangedReg = 'Y'; }
            else { s.X = 0; s.lastChangedReg = 'X'; }
            s.cc.N = false; s.cc.Z = true;
            break;
        }
        case 'ADD':
        case 'ADC': {
            const b = readVal8(s, args[1]);
            const c = op === 'ADC' && s.cc.C ? 1 : 0;
            const sum = s.A + b + c;
            s.cc.H = ((s.A & 0x0f) + (b & 0x0f) + c) > 0x0f;
            s.cc.C = sum > 0xff;
            const res = sum & 0xff;
            s.cc.V = ((~(s.A ^ b)) & (s.A ^ res) & 0x80) !== 0;
            s.A = res;
            setNZ8(res);
            s.lastChangedReg = 'A';
            break;
        }
        case 'SUB':
        case 'SBC':
        case 'CP': {
            const b = readVal8(s, args[1]);
            const borrow = op === 'SBC' && s.cc.C ? 1 : 0;
            const diff = s.A - b - borrow;
            const res = diff & 0xff;
            s.cc.C = diff < 0;
            s.cc.V = ((s.A ^ b) & (s.A ^ res) & 0x80) !== 0;
            setNZ8(res);
            if (op !== 'CP') { s.A = res; s.lastChangedReg = 'A'; }
            break;
        }
        case 'ADDW':
        case 'SUBW':
        case 'CPW': {
            const cur = u0 === 'Y' ? s.Y : s.X;
            const b = (parseNum(args[1], s.program.labels) ?? 0) & 0xffff;
            const resFull = op === 'ADDW' ? cur + b : cur - b;
            const res = resFull & 0xffff;
            s.cc.C = op === 'ADDW' ? resFull > 0xffff : resFull < 0;
            setNZ16(res);
            if (op !== 'CPW') {
                if (u0 === 'Y') s.Y = res; else s.X = res;
                s.lastChangedReg = u0;
            }
            break;
        }
        case 'MUL': {
            const cur = u0 === 'Y' ? (s.Y & 0xff) : (s.X & 0xff);
            const res = (cur * s.A) & 0xffff;
            if (u0 === 'Y') s.Y = res; else s.X = res;
            s.cc.H = false; s.cc.C = false;
            s.lastChangedReg = u0;
            break;
        }
        case 'DIV': {
            const dividend = u0 === 'Y' ? s.Y : s.X;
            if (s.A === 0) {
                s.cc.C = true;
            } else {
                const q = Math.floor(dividend / s.A) & 0xffff;
                const r = dividend % s.A;
                if (u0 === 'Y') s.Y = q; else s.X = q;
                s.A = r & 0xff;
                s.cc.C = false;
                s.cc.Z = q === 0;
                s.lastChangedReg = u0;
            }
            break;
        }
        case 'INC': {
            if (u0 === 'A') { s.A = (s.A + 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; }
            else { const a = resolveAddr(s, args[0]); const v = (readByte(s, a) + 1) & 0xff; writeByte(s, a, v); setNZ8(v); }
            break;
        }
        case 'DEC': {
            if (u0 === 'A') { s.A = (s.A - 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; }
            else { const a = resolveAddr(s, args[0]); const v = (readByte(s, a) - 1) & 0xff; writeByte(s, a, v); setNZ8(v); }
            break;
        }
        case 'INCW': {
            if (u0 === 'Y') { s.Y = (s.Y + 1) & 0xffff; setNZ16(s.Y); s.lastChangedReg = 'Y'; }
            else { s.X = (s.X + 1) & 0xffff; setNZ16(s.X); s.lastChangedReg = 'X'; }
            break;
        }
        case 'DECW': {
            if (u0 === 'Y') { s.Y = (s.Y - 1) & 0xffff; setNZ16(s.Y); s.lastChangedReg = 'Y'; }
            else { s.X = (s.X - 1) & 0xffff; setNZ16(s.X); s.lastChangedReg = 'X'; }
            break;
        }
        case 'AND': s.A = (s.A & readVal8(s, args[1])) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'OR': s.A = (s.A | readVal8(s, args[1])) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'XOR': s.A = (s.A ^ readVal8(s, args[1])) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'CPL': s.A = (~s.A) & 0xff; s.cc.C = true; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'NEG': s.cc.C = s.A !== 0; s.A = (-s.A) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'SWAP': s.A = ((s.A & 0x0f) << 4) | ((s.A & 0xf0) >> 4); setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'SWAPW': {
            const cur = u0 === 'Y' ? s.Y : s.X;
            const res = ((cur & 0x00ff) << 8) | ((cur & 0xff00) >> 8);
            if (u0 === 'Y') s.Y = res; else s.X = res;
            setNZ16(res);
            s.lastChangedReg = u0;
            break;
        }
        case 'SLL': s.cc.C = (s.A & 0x80) !== 0; s.A = (s.A << 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'SRL': s.cc.C = (s.A & 1) !== 0; s.A = (s.A >> 1) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'SRA': s.cc.C = (s.A & 1) !== 0; s.A = ((s.A >> 1) | (s.A & 0x80)) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break;
        case 'RLC': { const oldC = s.cc.C ? 1 : 0; s.cc.C = (s.A & 0x80) !== 0; s.A = ((s.A << 1) | oldC) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break; }
        case 'RRC': { const oldC = s.cc.C ? 0x80 : 0; s.cc.C = (s.A & 1) !== 0; s.A = ((s.A >> 1) | oldC) & 0xff; setNZ8(s.A); s.lastChangedReg = 'A'; break; }

        case 'BSET':
        case 'BRES':
        case 'BCPL': {
            const addr = resolveAddr(s, args[0]);
            const bit = (parseNum(args[1], s.program.labels) ?? 0) & 7;
            const cur = readByte(s, addr);
            const next = op === 'BSET' ? (cur | (1 << bit)) : op === 'BRES' ? (cur & ~(1 << bit)) : (cur ^ (1 << bit));
            writeByte(s, addr, next);
            break;
        }

        case 'PUSH':
            writeByte(s, s.SP, readVal8(s, args[0]));
            s.SP = (s.SP - 1) & 0xffff;
            s.lastChangedReg = 'SP';
            break;
        case 'POP':
            s.SP = (s.SP + 1) & 0xffff;
            if (u0 === 'A') { s.A = readByte(s, s.SP); s.lastChangedReg = 'A'; }
            else writeByte(s, resolveAddr(s, args[0]), readByte(s, s.SP));
            break;
        case 'CALL': {
            const target = parseNum(args[0], s.program.labels) ?? nextPc;
            writeByte(s, s.SP, nextPc & 0xff); s.SP = (s.SP - 1) & 0xffff;
            writeByte(s, s.SP, (nextPc >> 8) & 0xff); s.SP = (s.SP - 1) & 0xffff;
            s.PC = target & 0xffffff;
            break;
        }
        case 'RET': {
            s.SP = (s.SP + 1) & 0xffff; const hi = readByte(s, s.SP);
            s.SP = (s.SP + 1) & 0xffff; const lo = readByte(s, s.SP);
            s.PC = (hi << 8) | lo;
            break;
        }
        case 'JP':
        case 'JRA':
        case 'JREQ':
        case 'JRNE':
        case 'JRC':
        case 'JRULT':
        case 'JRNC':
        case 'JRUGE':
        case 'JRMI':
        case 'JRPL': {
            const taken =
                op === 'JP' || op === 'JRA' ||
                (op === 'JREQ' && s.cc.Z) ||
                (op === 'JRNE' && !s.cc.Z) ||
                ((op === 'JRC' || op === 'JRULT') && s.cc.C) ||
                ((op === 'JRNC' || op === 'JRUGE') && !s.cc.C) ||
                (op === 'JRMI' && s.cc.N) ||
                (op === 'JRPL' && !s.cc.N);
            if (taken) {
                s.PC = (parseNum(args[0], s.program.labels) ?? nextPc) & 0xffffff;
            }
            break;
        }
    }

    s.cycles += 1;
    return s;
}
