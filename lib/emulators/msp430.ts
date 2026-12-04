export interface Msp430Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Msp430Instruction {
    addr: number;
    line: number;
    op: string;
    byteMode: boolean;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledMsp430 {
    ok: boolean;
    instructions: Msp430Instruction[];
    addrToInst: Record<number, Msp430Instruction>;
    labels: Record<string, number>;
    diagnostics: Msp430Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface Msp430Flags {
    C: boolean;      // Bit 0: Carry
    Z: boolean;      // Bit 1: Zero
    N: boolean;      // Bit 2: Negative
    GIE: boolean;    // Bit 3: General Interrupt Enable
    CPUOFF: boolean; // Bit 4: CPU Off (LPM0+)
    OSCOFF: boolean; // Bit 5: Oscillator Off (LPM4)
    SCG0: boolean;   // Bit 6: System Clock Generator 0
    SCG1: boolean;   // Bit 7: System Clock Generator 1
    V: boolean;      // Bit 8: Overflow
}

export interface Msp430State {
    // R0=PC, R1=SP, R2=SR, R3=CG2, R4..R15 general purpose
    regs: Uint16Array;
    flags: Msp430Flags;
    ram: Uint8Array;    // 512B RAM mapped at 0x0200..0x03FF
    p1Dir: number;      // 0x0022
    p1Out: number;      // 0x0021
    p1In: number;       // 0x0020
    p2Out: number;      // 0x0029
    tactl: number;      // 0x0160 Timer_A control
    tar: number;        // 0x0170 Timer_A counter
    taccr0: number;     // 0x0172 Timer_A CCR0
    timerTicks: number;
    cycles: number;
    halted: boolean;
    lpmMode: string;    // 'ACTIVE' | 'LPM0' | 'LPM1' | 'LPM2' | 'LPM3' | 'LPM4'
    lastInst: Msp430Instruction | null;
    lastChangedReg: number | null;
    lastChangedRam: number | null;
    program: AssembledMsp430;
}

export const MSP430_RAM_BASE = 0x0200;
export const MSP430_RAM_SIZE = 512;
export const MSP430_MMIO: Record<string, number> = {
    P1IN: 0x0020,
    P1OUT: 0x0021,
    P1DIR: 0x0022,
    P2OUT: 0x0029,
    TACTL: 0x0160,
    TAR: 0x0170,
    TACCR0: 0x0172
};

const LPM_CONSTS: Record<string, number> = {
    LPM0: 0x0010,
    LPM1: 0x0050,
    LPM2: 0x0090,
    LPM3: 0x00d0,
    LPM4: 0x00f0,
    GIE: 0x0008
};

export const ISA_MSP430 = [
    { mnemonic: 'MOV[.W/.B] src, dst', category: 'Data Move', flags: '—', desc: 'Move 16-bit word or 8-bit byte from src to dst.' },
    { mnemonic: 'ADD / ADDC / SUB / SUBC', category: 'Arithmetic', flags: 'V N Z C', desc: '16-bit or 8-bit addition/subtraction with or without Carry.' },
    { mnemonic: 'INC / INCD / DEC / DECD', category: 'Arithmetic', flags: 'V N Z C', desc: 'Increment or decrement by 1 or 2 (word pointer step).' },
    { mnemonic: 'CMP / BIT / TST', category: 'Compare', flags: 'V N Z C', desc: 'Compare dst - src or test dst & src without modifying dst.' },
    { mnemonic: 'BIS / BIC / XOR / AND', category: 'Bitwise', flags: 'V N Z C (XOR/AND)', desc: 'Bit Set (OR), Bit Clear (AND ~src), XOR, and AND.' },
    { mnemonic: 'RLA / RLC / RRA / RRC', category: 'Shift', flags: 'V N Z C', desc: 'Rotate/shift left or right through Carry.' },
    { mnemonic: 'SWPB / SXT dst', category: 'Byte Ops', flags: 'V N Z C (SXT)', desc: 'Swap high/low bytes of 16-bit word, or sign-extend low byte.' },
    { mnemonic: 'PUSH / POP / CALL / RET', category: 'Stack & Call', flags: '—', desc: 'Push/pop 16-bit word on SP (R1) or call/return subroutine.' },
    { mnemonic: 'JMP / JZ / JNZ / JC / JNC / JN / JGE / JL', category: 'Branch', flags: '—', desc: 'Unconditional or flag-conditional jump.' },
    { mnemonic: 'BIS #LPM0..LPM4, SR', category: 'Low Power', flags: 'SR', desc: 'Enter MSP430 ultra-low-power sleep mode (halts CPU clock).' }
];

export const PRESETS_MSP430: Record<string, { label: string; code: string }> = {
    p1_led_chaser: {
        label: 'Port 1 LED Chaser (&P1OUT)',
        code: `; TI MSP430 — Port 1 LED Chaser
; Configures P1DIR = 0xFF and shifts a lit LED across P1OUT
        MOV.B #0xFF, &P1DIR   ; All 8 pins of Port 1 as output
        MOV.W #0x0001, R4     ; Start LED at bit 0
        MOV.W #8, R5          ; 8 iterations

LOOP:
        MOV.B R4, &P1OUT      ; Drive Port 1 LEDs
        RLA.W R4              ; Shift LED left
        DEC.W R5              ; Decrement counter
        JNZ   LOOP            ; Loop while Z == 0

        MOV.B #0xFF, &P1OUT   ; All LEDs ON at finish
        BIS.W #LPM4, SR       ; Enter LPM4 ultra-low-power sleep`
    },
    ram_array_sum: {
        label: 'RAM Array Sum (@R4+ Autoincrement)',
        code: `; MSP430 Autoincrement Addressing (@R4+)
; Populates 5 words in RAM (0x0200) and sums them into R6
        MOV.W #0x0200, R4     ; Array base pointer
        MOV.W #10, 0(R4)
        MOV.W #20, 2(R4)
        MOV.W #30, 4(R4)
        MOV.W #40, 6(R4)
        MOV.W #50, 8(R4)

        MOV.W #0, R6          ; Sum = 0
        MOV.W #5, R5          ; Count = 5
SUM_LOOP:
        ADD.W @R4+, R6        ; Add *R4++ to R6 (post-increment by 2)
        DEC.W R5
        JNZ   SUM_LOOP

        MOV.W R6, &0x0210     ; Save sum (150) at RAM 0x0210
        MOV.B R6, &P1OUT      ; Mirror low byte to P1OUT LEDs
        BIS.W #LPM0, SR`
    },
    timer_a_counter: {
        label: 'Timer_A Up-Mode Counter',
        code: `; MSP430 Timer_A Up-Mode Demo
; Sets TACCR0 = 12, enables Timer_A (TACTL = 0x0210) and polls TAR
        MOV.W #12, &TACCR0    ; Compare threshold = 12
        MOV.W #0x0210, &TACTL ; SMCLK, Up Mode
        MOV.W #0, R4          ; Overflow/poll counter

WAIT:
        INC.W R4
        CMP.W #8, R4
        JL    WAIT

        MOV.W &TAR, R5        ; Read current Timer_A counter
        MOV.B R5, &P2OUT      ; Display TAR on Port 2 LEDs
        BIS.W #LPM3, SR`
    },
    swpb_sxt_bits: {
        label: 'SWPB, SXT & BIS/BIC Bit Ops',
        code: `; MSP430 Byte Swap (SWPB), Sign Extend (SXT) & Bit Masking
        MOV.W #0x1234, R4
        SWPB  R4              ; R4 = 0x3412

        MOV.W #0x0085, R5     ; Signed byte -123
        SXT   R5              ; R5 = 0xFF85 (sign-extended)

        MOV.W #0x00F0, R6
        BIC.W #0x0030, R6     ; Clear bits 4 & 5 -> 0x00C0
        BIS.W #0x0005, R6     ; Set bits 0 & 2   -> 0x00C5
        MOV.B R6, &P1OUT
        BIS.W #LPM4, SR`
    },
    subroutine_call: {
        label: 'Subroutine CALL / RET & Stack',
        code: `; MSP430 Subroutine Call computing 7 * 6 = 42 via repeated add
        MOV.W #7, R12         ; Arg 1 = 7
        MOV.W #6, R13         ; Arg 2 = 6
        CALL  #MULT           ; Result returned in R14
        MOV.W R14, &0x0200    ; Store 42 in RAM
        MOV.B R14, &P1OUT     ; Display 42 (0x2A) on Port 1 LEDs
        BIS.W #LPM0, SR

MULT:
        CLR.W R14
M_LOOP:
        TST.W R13
        JZ    M_DONE
        ADD.W R12, R14
        DEC.W R13
        JMP   M_LOOP
M_DONE:
        RET`
    }
};

export function packSr(f: Msp430Flags): number {
    return (
        (f.C ? 0x0001 : 0) |
        (f.Z ? 0x0002 : 0) |
        (f.N ? 0x0004 : 0) |
        (f.GIE ? 0x0008 : 0) |
        (f.CPUOFF ? 0x0010 : 0) |
        (f.OSCOFF ? 0x0020 : 0) |
        (f.SCG0 ? 0x0040 : 0) |
        (f.SCG1 ? 0x0080 : 0) |
        (f.V ? 0x0100 : 0)
    );
}

export function unpackSr(sr: number): Msp430Flags {
    return {
        C: (sr & 0x0001) !== 0,
        Z: (sr & 0x0002) !== 0,
        N: (sr & 0x0004) !== 0,
        GIE: (sr & 0x0008) !== 0,
        CPUOFF: (sr & 0x0010) !== 0,
        OSCOFF: (sr & 0x0020) !== 0,
        SCG0: (sr & 0x0040) !== 0,
        SCG1: (sr & 0x0080) !== 0,
        V: (sr & 0x0100) !== 0
    };
}

export function computeLpmMode(f: Msp430Flags): string {
    if (!f.CPUOFF) return 'ACTIVE';
    if (f.OSCOFF && f.SCG1 && f.SCG0) return 'LPM4';
    if (f.SCG1 && f.SCG0) return 'LPM3';
    if (f.SCG1) return 'LPM2';
    if (f.SCG0) return 'LPM1';
    return 'LPM0';
}

const VALID_OPS = new Set([
    'MOV', 'ADD', 'ADDC', 'SUB', 'SUBC', 'CMP', 'BIT', 'BIC', 'BIS', 'XOR', 'AND',
    'INC', 'INCD', 'DEC', 'DECD', 'CLR', 'TST', 'INV', 'RLA', 'RLC', 'RRA', 'RRC', 'SWPB', 'SXT',
    'PUSH', 'POP', 'CALL', 'RET', 'RETI',
    'JMP', 'JZ', 'JEQ', 'JNZ', 'JNE', 'JC', 'JHS', 'JNC', 'JLO', 'JN', 'JGE', 'JL',
    'NOP', 'DINT', 'EINT', 'SETC', 'CLRC', 'SETZ', 'CLRZ', 'SETN', 'CLRN'
]);

function parseReg(raw: string): number | null {
    const u = raw.trim().toUpperCase();
    if (u === 'PC') return 0;
    if (u === 'SP') return 1;
    if (u === 'SR') return 2;
    if (u === 'CG2') return 3;
    const m = u.match(/^R(\d+)$/);
    if (!m) return null;
    const idx = parseInt(m[1], 10);
    return idx >= 0 && idx <= 15 ? idx : null;
}

function parseSymOrNum(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim().replace(/^[#&]/, '');
    if (!s) return null;
    const u = s.toUpperCase();
    if (u in LPM_CONSTS) return LPM_CONSTS[u];
    if (u in MSP430_MMIO) return MSP430_MMIO[u];
    if (u in labels) return labels[u];
    if (/^-?0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

export function assembleMsp430(source: string): AssembledMsp430 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Msp430Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const rawInsts: { line: number; addr: number; op: string; byteMode: boolean; args: string[]; raw: string; size: number }[] = [];

    let pc = 0xc000; // Flash ROM base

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

        const fullOp = tokMatch[1].toUpperCase();
        const dotIdx = fullOp.indexOf('.');
        const op = dotIdx === -1 ? fullOp : fullOp.slice(0, dotIdx);
        const suffix = dotIdx === -1 ? 'W' : fullOp.slice(dotIdx + 1);
        const byteMode = suffix === 'B';

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown MSP430 opcode "${fullOp}"` });
            continue;
        }

        const argStr = (tokMatch[2] || '').trim();
        const args = argStr ? argStr.split(',').map(a => a.trim()).filter(Boolean) : [];
        const size = args.some(a => a.startsWith('#') || a.startsWith('&') || /\(/.test(a)) ? 4 : 2;

        rawInsts.push({ line: lineNum, addr: pc, op, byteMode, args, raw: rest, size });
        pc = (pc + size) & 0xffff;
    }

    const instructions: Msp430Instruction[] = [];
    const addrToInst: Record<number, Msp430Instruction> = {};
    const jumpOps = new Set(['JMP', 'JZ', 'JEQ', 'JNZ', 'JNE', 'JC', 'JHS', 'JNC', 'JLO', 'JN', 'JGE', 'JL', 'CALL']);
    let totalBytes = 0;

    for (const item of rawInsts) {
        if (jumpOps.has(item.op)) {
            const target = item.args[0] ?? '';
            if (parseReg(target) === null && parseSymOrNum(target, labels) === null) {
                diagnostics.push({ line: item.line, severity: 'error', message: `Undefined jump/call target "${target}"` });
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
        startAddr: instructions[0]?.addr ?? 0xc000,
        totalBytes
    };
}

export function createInitialMsp430State(program: AssembledMsp430): Msp430State {
    const regs = new Uint16Array(16);
    regs[0] = program.startAddr; // PC
    regs[1] = MSP430_RAM_BASE + MSP430_RAM_SIZE; // SP
    regs[2] = 0; // SR
    return {
        regs,
        flags: unpackSr(0),
        ram: new Uint8Array(MSP430_RAM_SIZE),
        p1Dir: 0,
        p1Out: 0,
        p1In: 0,
        p2Out: 0,
        tactl: 0,
        tar: 0,
        taccr0: 0,
        timerTicks: 0,
        cycles: 0,
        halted: false,
        lpmMode: 'ACTIVE',
        lastInst: null,
        lastChangedReg: null,
        lastChangedRam: null,
        program
    };
}

export function cloneMsp430State(s: Msp430State): Msp430State {
    return {
        ...s,
        regs: new Uint16Array(s.regs),
        flags: { ...s.flags },
        ram: new Uint8Array(s.ram)
    };
}

function readMem(s: Msp430State, addr: number, byteMode: boolean): number {
    const a = addr & 0xffff;
    if (a === MSP430_MMIO.P1IN) return s.p1In & 0xff;
    if (a === MSP430_MMIO.P1OUT) return s.p1Out & 0xff;
    if (a === MSP430_MMIO.P1DIR) return s.p1Dir & 0xff;
    if (a === MSP430_MMIO.P2OUT) return s.p2Out & 0xff;
    if (a === MSP430_MMIO.TACTL) return s.tactl & 0xffff;
    if (a === MSP430_MMIO.TAR) return s.tar & 0xffff;
    if (a === MSP430_MMIO.TACCR0) return s.taccr0 & 0xffff;
    if (a >= MSP430_RAM_BASE && a < MSP430_RAM_BASE + MSP430_RAM_SIZE) {
        const off = a - MSP430_RAM_BASE;
        if (byteMode || off + 1 >= MSP430_RAM_SIZE) return s.ram[off];
        return s.ram[off] | (s.ram[off + 1] << 8);
    }
    return 0;
}

function writeMem(s: Msp430State, addr: number, val: number, byteMode: boolean) {
    const a = addr & 0xffff;
    if (a === MSP430_MMIO.P1OUT) { s.p1Out = val & 0xff; return; }
    if (a === MSP430_MMIO.P1DIR) { s.p1Dir = val & 0xff; return; }
    if (a === MSP430_MMIO.P2OUT) { s.p2Out = val & 0xff; return; }
    if (a === MSP430_MMIO.TACTL) { s.tactl = val & 0xffff; return; }
    if (a === MSP430_MMIO.TAR) { s.tar = val & 0xffff; return; }
    if (a === MSP430_MMIO.TACCR0) { s.taccr0 = val & 0xffff; return; }
    if (a >= MSP430_RAM_BASE && a < MSP430_RAM_BASE + MSP430_RAM_SIZE) {
        const off = a - MSP430_RAM_BASE;
        s.ram[off] = val & 0xff;
        if (!byteMode && off + 1 < MSP430_RAM_SIZE) {
            s.ram[off + 1] = (val >> 8) & 0xff;
        }
        s.lastChangedRam = off;
    }
}

function readOperand(s: Msp430State, expr: string, byteMode: boolean, allowPostInc: boolean): number {
    const t = expr.trim();
    const mask = byteMode ? 0xff : 0xffff;
    if (t.startsWith('#')) {
        return (parseSymOrNum(t, s.program.labels) ?? 0) & mask;
    }
    if (t.startsWith('&')) {
        const addr = parseSymOrNum(t, s.program.labels) ?? 0;
        return readMem(s, addr, byteMode) & mask;
    }
    if (t.startsWith('@')) {
        const postInc = t.endsWith('+');
        const regName = t.slice(1, postInc ? -1 : undefined);
        const r = parseReg(regName) ?? 0;
        const addr = s.regs[r];
        const val = readMem(s, addr, byteMode) & mask;
        if (postInc && allowPostInc) {
            s.regs[r] = (s.regs[r] + (byteMode ? 1 : 2)) & 0xffff;
            s.lastChangedReg = r;
        }
        return val;
    }
    const idxMatch = t.match(/^(-?(?:0x[0-9a-fA-F]+|\d+))\(([^)]+)\)$/);
    if (idxMatch) {
        const off = parseSymOrNum(idxMatch[1], s.program.labels) ?? 0;
        const r = parseReg(idxMatch[2]) ?? 0;
        return readMem(s, (s.regs[r] + off) & 0xffff, byteMode) & mask;
    }
    const r = parseReg(t);
    if (r !== null) {
        if (r === 2) return packSr(s.flags) & mask;
        return s.regs[r] & mask;
    }
    return (parseSymOrNum(t, s.program.labels) ?? 0) & mask;
}

function writeOperand(s: Msp430State, expr: string, val: number, byteMode: boolean) {
    const t = expr.trim();
    const mask = byteMode ? 0xff : 0xffff;
    const v = val & mask;
    if (t.startsWith('&')) {
        const addr = parseSymOrNum(t, s.program.labels) ?? 0;
        writeMem(s, addr, v, byteMode);
        return;
    }
    const idxMatch = t.match(/^(-?(?:0x[0-9a-fA-F]+|\d+))\(([^)]+)\)$/);
    if (idxMatch) {
        const off = parseSymOrNum(idxMatch[1], s.program.labels) ?? 0;
        const r = parseReg(idxMatch[2]) ?? 0;
        writeMem(s, (s.regs[r] + off) & 0xffff, v, byteMode);
        return;
    }
    const r = parseReg(t);
    if (r !== null) {
        if (r === 2) {
            s.flags = unpackSr(v);
            s.regs[2] = packSr(s.flags);
            s.lpmMode = computeLpmMode(s.flags);
            if (s.flags.CPUOFF) s.halted = true;
        } else {
            s.regs[r] = v;
        }
        s.lastChangedReg = r;
    }
}

export function stepMsp430(prev: Msp430State): Msp430State {
    if (prev.halted) return prev;
    const s = cloneMsp430State(prev);
    s.lastChangedReg = null;
    s.lastChangedRam = null;

    const inst = s.program.addrToInst[s.regs[0]];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.regs[0] + inst.size) & 0xffff;
    s.regs[0] = nextPc;

    const { op, byteMode, args } = inst;
    const mask = byteMode ? 0xff : 0xffff;
    const signBit = byteMode ? 0x80 : 0x8000;

    const setNZ = (res: number) => {
        s.flags.Z = (res & mask) === 0;
        s.flags.N = (res & signBit) !== 0;
    };

    switch (op) {
        case 'NOP':
            break;
        case 'SETC': s.flags.C = true; break;
        case 'CLRC': s.flags.C = false; break;
        case 'SETZ': s.flags.Z = true; break;
        case 'CLRZ': s.flags.Z = false; break;
        case 'SETN': s.flags.N = true; break;
        case 'CLRN': s.flags.N = false; break;
        case 'EINT': s.flags.GIE = true; break;
        case 'DINT': s.flags.GIE = false; break;

        case 'MOV': {
            const v = readOperand(s, args[0], byteMode, true);
            writeOperand(s, args[1], v, byteMode);
            break;
        }
        case 'CLR':
            writeOperand(s, args[0], 0, byteMode);
            break;
        case 'ADD':
        case 'ADDC': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const c = op === 'ADDC' && s.flags.C ? 1 : 0;
            const sum = dst + src + c;
            const res = sum & mask;
            s.flags.C = sum > mask;
            s.flags.V = ((~(dst ^ src)) & (dst ^ res) & signBit) !== 0;
            setNZ(res);
            writeOperand(s, args[1], res, byteMode);
            break;
        }
        case 'SUB':
        case 'SUBC':
        case 'CMP': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const borrow = op === 'SUBC' ? (s.flags.C ? 0 : 1) : 0;
            const diff = dst - src - borrow;
            const res = diff & mask;
            s.flags.C = diff >= 0;
            s.flags.V = ((dst ^ src) & (dst ^ res) & signBit) !== 0;
            setNZ(res);
            if (op !== 'CMP') writeOperand(s, args[1], res, byteMode);
            break;
        }
        case 'INC':
        case 'INCD': {
            const delta = op === 'INCD' ? 2 : 1;
            const dst = readOperand(s, args[0], byteMode, false);
            const sum = dst + delta;
            const res = sum & mask;
            s.flags.C = sum > mask;
            s.flags.V = ((~(dst ^ delta)) & (dst ^ res) & signBit) !== 0;
            setNZ(res);
            writeOperand(s, args[0], res, byteMode);
            break;
        }
        case 'DEC':
        case 'DECD': {
            const delta = op === 'DECD' ? 2 : 1;
            const dst = readOperand(s, args[0], byteMode, false);
            const diff = dst - delta;
            const res = diff & mask;
            s.flags.C = diff >= 0;
            s.flags.V = ((dst ^ delta) & (dst ^ res) & signBit) !== 0;
            setNZ(res);
            writeOperand(s, args[0], res, byteMode);
            break;
        }
        case 'TST': {
            const v = readOperand(s, args[0], byteMode, false);
            s.flags.C = true;
            s.flags.V = false;
            setNZ(v);
            break;
        }
        case 'BIT': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const res = dst & src;
            s.flags.V = false;
            s.flags.C = res !== 0;
            setNZ(res);
            break;
        }
        case 'BIS': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            writeOperand(s, args[1], dst | src, byteMode);
            break;
        }
        case 'BIC': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            writeOperand(s, args[1], dst & (~src & mask), byteMode);
            break;
        }
        case 'AND': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const res = dst & src;
            s.flags.V = false;
            s.flags.C = res !== 0;
            setNZ(res);
            writeOperand(s, args[1], res, byteMode);
            break;
        }
        case 'XOR': {
            const src = readOperand(s, args[0], byteMode, true);
            const dst = readOperand(s, args[1], byteMode, false);
            const res = (dst ^ src) & mask;
            s.flags.C = res !== 0;
            s.flags.V = ((dst & src) & signBit) !== 0;
            setNZ(res);
            writeOperand(s, args[1], res, byteMode);
            break;
        }
        case 'INV': {
            const dst = readOperand(s, args[0], byteMode, false);
            const res = (~dst) & mask;
            s.flags.C = res !== 0;
            s.flags.V = (dst & signBit) !== 0;
            setNZ(res);
            writeOperand(s, args[0], res, byteMode);
            break;
        }
        case 'RLA':
        case 'RLC': {
            const dst = readOperand(s, args[0], byteMode, false);
            const oldC = op === 'RLC' && s.flags.C ? 1 : 0;
            s.flags.C = (dst & signBit) !== 0;
            const res = ((dst << 1) | oldC) & mask;
            s.flags.V = ((dst ^ res) & signBit) !== 0;
            setNZ(res);
            writeOperand(s, args[0], res, byteMode);
            break;
        }
        case 'RRA':
        case 'RRC': {
            const dst = readOperand(s, args[0], byteMode, false);
            const oldC = s.flags.C ? signBit : 0;
            s.flags.C = (dst & 1) !== 0;
            const res = op === 'RRC' ? ((dst >> 1) | oldC) : ((dst >> 1) | (dst & signBit));
            s.flags.V = false;
            setNZ(res);
            writeOperand(s, args[0], res, byteMode);
            break;
        }
        case 'SWPB': {
            const dst = readOperand(s, args[0], false, false);
            const res = ((dst & 0x00ff) << 8) | ((dst & 0xff00) >> 8);
            writeOperand(s, args[0], res, false);
            break;
        }
        case 'SXT': {
            const dst = readOperand(s, args[0], false, false) & 0xff;
            const res = (dst & 0x80) ? (0xff00 | dst) : dst;
            s.flags.C = res !== 0;
            s.flags.V = false;
            setNZ(res);
            writeOperand(s, args[0], res, false);
            break;
        }

        // Stack & Subroutines
        case 'PUSH': {
            const v = readOperand(s, args[0], byteMode, true);
            s.regs[1] = (s.regs[1] - 2) & 0xffff;
            writeMem(s, s.regs[1], v, false);
            s.lastChangedReg = 1;
            break;
        }
        case 'POP': {
            const v = readMem(s, s.regs[1], false);
            s.regs[1] = (s.regs[1] + 2) & 0xffff;
            writeOperand(s, args[0], v, byteMode);
            break;
        }
        case 'CALL': {
            const target = readOperand(s, args[0], false, true);
            s.regs[1] = (s.regs[1] - 2) & 0xffff;
            writeMem(s, s.regs[1], nextPc, false);
            s.regs[0] = target;
            break;
        }
        case 'RET':
        case 'RETI': {
            const retAddr = readMem(s, s.regs[1], false);
            s.regs[1] = (s.regs[1] + 2) & 0xffff;
            s.regs[0] = retAddr;
            break;
        }

        // Jumps
        case 'JMP':
        case 'JZ':
        case 'JEQ':
        case 'JNZ':
        case 'JNE':
        case 'JC':
        case 'JHS':
        case 'JNC':
        case 'JLO':
        case 'JN':
        case 'JGE':
        case 'JL': {
            const taken =
                op === 'JMP' ||
                ((op === 'JZ' || op === 'JEQ') && s.flags.Z) ||
                ((op === 'JNZ' || op === 'JNE') && !s.flags.Z) ||
                ((op === 'JC' || op === 'JHS') && s.flags.C) ||
                ((op === 'JNC' || op === 'JLO') && !s.flags.C) ||
                (op === 'JN' && s.flags.N) ||
                (op === 'JGE' && s.flags.N === s.flags.V) ||
                (op === 'JL' && s.flags.N !== s.flags.V);
            if (taken) {
                s.regs[0] = (parseSymOrNum(args[0], s.program.labels) ?? nextPc) & 0xffff;
            }
            break;
        }
    }

    s.regs[2] = packSr(s.flags);
    s.lpmMode = computeLpmMode(s.flags);
    s.cycles += 1;

    // Advance Timer_A if MCx bits (bits 5..4) are non-zero
    const mc = (s.tactl >> 4) & 3;
    if (mc !== 0) {
        s.tar = (s.tar + 1) & 0xffff;
        if (mc === 1 && s.taccr0 > 0 && s.tar > s.taccr0) {
            s.tar = 0;
            s.timerTicks += 1;
        }
    }

    return s;
}
