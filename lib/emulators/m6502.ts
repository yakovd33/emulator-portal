export interface M6502Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export type AddrMode6502 =
    | 'IMP' | 'ACC' | 'IMM' | 'ZP' | 'ZPX' | 'ZPY'
    | 'ABS' | 'ABSX' | 'ABSY' | 'IND' | 'INDX' | 'INDY' | 'REL';

export interface M6502Instruction {
    addr: number;
    line: number;
    op: string;
    mode: AddrMode6502;
    operand: number;
    raw: string;
}

export interface Assembled6502 {
    ok: boolean;
    instructions: M6502Instruction[];
    addrToInst: Record<number, M6502Instruction>;
    addrToLine: Record<number, number>;
    dataWrites: { addr: number; value: number }[];
    diagnostics: M6502Diagnostic[];
    labels: Record<string, number>;
}

export interface Flags6502 {
    N: boolean;
    V: boolean;
    B: boolean;
    D: boolean;
    I: boolean;
    Z: boolean;
    C: boolean;
}

export interface M6502State {
    A: number;
    X: number;
    Y: number;
    SP: number;        // 8-bit stack pointer ($0100 + SP)
    PC: number;        // 16-bit program counter (default $0600)
    P: number;         // NV-BDIZC status register
    memory: Uint8Array; // 64KB ($0200-$05FF = 32x32 pixel screen)
    lastKey: number;   // Mapped to $FF
    rngSeed: number;   // Deterministic PRNG mapped to $FE
    cycles: number;
    halted: boolean;
    lastChangedRegs: string[];
    lastChangedMem: number[];
    program: Assembled6502;
}

// Classic Easy6502 / C64-inspired 16-color palette for $0200-$05FF framebuffer
export const PALETTE_6502: readonly string[] = [
    '#000000', // 0: Black
    '#ffffff', // 1: White
    '#992222', // 2: Red
    '#55cccc', // 3: Cyan
    '#aa44cc', // 4: Purple
    '#33aa44', // 5: Green
    '#2233aa', // 6: Blue
    '#eeee55', // 7: Yellow
    '#dd8833', // 8: Orange
    '#664411', // 9: Brown
    '#ff7777', // A: Light Red
    '#444444', // B: Dark Grey
    '#888888', // C: Grey
    '#88ff88', // D: Light Green
    '#6688ff', // E: Light Blue
    '#cccccc'  // F: Light Grey
];

export const ISA_6502 = [
    { mnemonic: 'LDA / LDX / LDY', desc: 'Load A, X, or Y from immediate (#$nn), zero-page, absolute, or indexed memory.', flags: 'N, Z' },
    { mnemonic: 'STA / STX / STY', desc: 'Store A, X, or Y into memory (including $0200–$05FF framebuffer).', flags: 'None' },
    { mnemonic: 'TAX / TAY / TXA / TYA', desc: 'Transfer between A, X, and Y registers (plus TSX / TXS for stack).', flags: 'N, Z' },
    { mnemonic: 'PHA / PLA / PHP / PLP', desc: 'Push or pull Accumulator / Processor Status on Page $01 stack.', flags: 'N, Z (PLA)' },
    { mnemonic: 'ADC / SBC', desc: 'Add or subtract with Carry (C=1 means no borrow in SBC).', flags: 'N, V, Z, C' },
    { mnemonic: 'AND / ORA / EOR / BIT', desc: 'Bitwise logic operations against Accumulator.', flags: 'N, Z (BIT: N,V,Z)' },
    { mnemonic: 'CMP / CPX / CPY', desc: 'Compare register with memory/immediate (sets C if reg >= operand).', flags: 'N, Z, C' },
    { mnemonic: 'INC / DEC / INX / DEX / INY / DEY', desc: 'Increment or decrement memory or X/Y index registers.', flags: 'N, Z' },
    { mnemonic: 'ASL / LSR / ROL / ROR', desc: 'Shift or rotate Accumulator or memory left/right.', flags: 'N, Z, C' },
    { mnemonic: 'BNE / BEQ / BCC / BCS / BPL / BMI', desc: 'Conditional relative branches based on Z, C, N, V flags.', flags: 'None' },
    { mnemonic: 'JMP / JSR / RTS', desc: 'Jump, call subroutine (push PC-1 to Page $01), and return.', flags: 'None' },
    { mnemonic: 'CLC / SEC / CLD / SED / BRK / NOP', desc: 'Flag controls, software break (halt), and no-op.', flags: 'C/D/I/V' }
];

export const PRESETS_6502: Record<string, { label: string; code: string }> = {
    rainbow_bars: {
        label: '32×32 Rainbow Color Stripes',
        code: [
            '; Paint colorful horizontal stripes on the 32x32 screen ($0200-$05FF)',
            '.ORG $0600',
            'LDA #$00',
            'STA $00         ; Low byte of screen pointer = $00',
            'LDA #$02',
            'STA $01         ; High byte = $02 ($0200)',
            'LDX #$04        ; 4 pages ($0200..$05FF = 1024 pixels)',
            'LDY #$00',
            'LDA #$01        ; Start with White',
            'FILL_PAGE:',
            'STA ($00),Y     ; Plot pixel at ($00)+Y',
            'INY',
            'TYA',
            'AND #$1F        ; Every 32 pixels (1 row), change color',
            'BNE SAME_COL',
            'CLC',
            'ADC #$00',
            'INC $02         ; Next color in Zero-Page $02',
            'SAME_COL:',
            'LDA $02',
            'AND #$0F',
            'ORA #$01        ; Keep non-black',
            'CPY #$00',
            'BNE FILL_PAGE',
            'INC $01         ; Next page ($0300, $0400, $0500)',
            'DEX',
            'BNE FILL_PAGE',
            'BRK'
        ].join('\n')
    },
    pixel_cross: {
        label: '32×32 Glowing Crosshair',
        code: [
            '; Draw a bright Cyan/Yellow crosshair on the 32x32 framebuffer',
            '.ORG $0600',
            '; Horizontal bar at row 15 ($03E0..$03FF)',
            'LDX #$00',
            'LDA #$03        ; Cyan',
            'HBAR:',
            'STA $03E0,X',
            'INX',
            'CPX #$20',
            'BNE HBAR',
            '; Vertical bar at column 16 using Zero-Page pointer',
            'LDA #$10',
            'STA $00',
            'LDA #$02',
            'STA $01',
            'LDX #$20        ; 32 rows',
            'LDY #$00',
            'VBAR:',
            'LDA #$07        ; Yellow',
            'STA ($00),Y',
            'CLC',
            'LDA $00',
            'ADC #$20        ; Advance 1 row (+32 bytes)',
            'STA $00',
            'BCC NO_CARRY',
            'INC $01',
            'NO_CARRY:',
            'DEX',
            'BNE VBAR',
            '; Bright White center pixel',
            'LDA #$01',
            'STA $03F0',
            'BRK'
        ].join('\n')
    },
    zero_page_sum: {
        label: 'Zero-Page Array Sum (1..10)',
        code: [
            '; Sum integers 1..10 using Zero-Page ($00-$0F) and Page $01 stack',
            '.ORG $0600',
            'LDA #$00',
            'STA $10         ; Running total in Zero-Page $10',
            'LDX #$0A        ; Counter = 10',
            'LOOP:',
            'TXA',
            'CLC',
            'ADC $10',
            'STA $10',
            'DEX',
            'BNE LOOP',
            'LDA $10         ; A = $37 (55 decimal)',
            'PHA             ; Push result onto Page $01 stack',
            'STA $0200       ; Plot pixel at top-left',
            'BRK'
        ].join('\n')
    },
    stack_subroutine: {
        label: 'JSR/RTS Stack & Pixel Box',
        code: [
            '; Use JSR/RTS subroutines to draw a 4x4 red square at $0244',
            '.ORG $0600',
            'LDA #$02        ; Color: Red',
            'JSR DRAW_ROW',
            'LDA #$0D        ; Color: Light Green',
            'STA $0264',
            'STA $0265',
            'STA $0266',
            'STA $0267',
            'BRK',
            '',
            'DRAW_ROW:',
            'PHA',
            'LDX #$00',
            'R_LOOP:',
            'STA $0244,X',
            'INX',
            'CPX #$04',
            'BNE R_LOOP',
            'PLA',
            'RTS'
        ].join('\n')
    },
    random_stars: {
        label: 'PRNG ($FE) Starfield',
        code: [
            '; Read hardware PRNG at $FE to scatter 128 colored stars',
            '.ORG $0600',
            'LDX #$80        ; 128 stars',
            'STAR_LOOP:',
            'LDA $FE         ; Random low byte',
            'STA $00',
            'LDA $FE         ; Random page $02..$05',
            'AND #$03',
            'CLC',
            'ADC #$02',
            'STA $01',
            'LDA $FE         ; Random color',
            'AND #$0F',
            'ORA #$01',
            'LDY #$00',
            'STA ($00),Y',
            'DEX',
            'BNE STAR_LOOP',
            'BRK'
        ].join('\n')
    }
};

export function pack6502Flags(f: Flags6502): number {
    return (
        (f.N ? 0x80 : 0) |
        (f.V ? 0x40 : 0) |
        0x20 | // Unused bit 5 always 1
        (f.B ? 0x10 : 0) |
        (f.D ? 0x08 : 0) |
        (f.I ? 0x04 : 0) |
        (f.Z ? 0x02 : 0) |
        (f.C ? 0x01 : 0)
    );
}

export function unpack6502Flags(p: number): Flags6502 {
    return {
        N: Boolean(p & 0x80),
        V: Boolean(p & 0x40),
        B: Boolean(p & 0x10),
        D: Boolean(p & 0x08),
        I: Boolean(p & 0x04),
        Z: Boolean(p & 0x02),
        C: Boolean(p & 0x01)
    };
}

function parse6502Val(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim();
    if (!s) return null;
    const up = s.toUpperCase();
    if (up in labels) return labels[up];
    if (/^\$[0-9a-f]+$/i.test(s)) return parseInt(s.slice(1), 16);
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
    if (/^%[01]+$/.test(s)) return parseInt(s.slice(1), 2);
    if (/^0b[01]+$/i.test(s)) return parseInt(s.slice(2), 2);
    if (/^'(.)'$/.test(s)) return s.charCodeAt(1);
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

const VALID_6502_OPS = new Set([
    'LDA', 'LDX', 'LDY', 'STA', 'STX', 'STY',
    'TAX', 'TAY', 'TXA', 'TYA', 'TSX', 'TXS',
    'PHA', 'PHP', 'PLA', 'PLP',
    'AND', 'EOR', 'ORA', 'BIT',
    'ADC', 'SBC', 'CMP', 'CPX', 'CPY',
    'INC', 'INX', 'INY', 'DEC', 'DEX', 'DEY',
    'ASL', 'LSR', 'ROL', 'ROR',
    'JMP', 'JSR', 'RTS', 'RTI',
    'BCC', 'BCS', 'BEQ', 'BMI', 'BNE', 'BPL', 'BVC', 'BVS',
    'CLC', 'CLD', 'CLI', 'CLV', 'SEC', 'SED', 'SEI',
    'BRK', 'NOP'
]);

const BRANCH_6502_OPS = new Set(['BCC', 'BCS', 'BEQ', 'BMI', 'BNE', 'BPL', 'BVC', 'BVS']);

export function assemble6502(source: string): Assembled6502 {
    const lines = source.split(/\r?\n/);
    const diagnostics: M6502Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const dataWrites: { addr: number; value: number }[] = [];
    const rawItems: { addr: number; line: number; op: string; arg: string; raw: string }[] = [];
    let pc = 0x0600;

    // Pass 1: Labels, directives, instruction addresses
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].trim();
        if (!noComment) continue;

        // Constant assignment: FOO = $10 or FOO EQU $10
        const eqMatch = noComment.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(?:=|EQU)\s*(.+)$/i);
        if (eqMatch) {
            const val = parse6502Val(eqMatch[2], labels);
            if (val === null) diagnostics.push({ line: lineNum, message: `Invalid constant "${eqMatch[2]}"`, severity: 'error' });
            else labels[eqMatch[1].toUpperCase()] = val;
            continue;
        }

        let rest = noComment;
        const lblMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
        if (lblMatch) {
            labels[lblMatch[1].toUpperCase()] = pc;
            rest = lblMatch[2].trim();
            if (!rest) continue;
        }

        const m = rest.match(/^(\.?[A-Za-z]+)(?:\s+(.*))?$/);
        if (!m) {
            diagnostics.push({ line: lineNum, message: `Syntax error: ${rest}`, severity: 'error' });
            continue;
        }

        const op = m[1].toUpperCase();
        const arg = (m[2] ?? '').trim();

        if (op === '.ORG' || op === 'ORG' || op === '*=') {
            const v = parse6502Val(arg, labels);
            if (v === null || v < 0 || v > 0xffff) {
                diagnostics.push({ line: lineNum, message: `Invalid ORG address "${arg}"`, severity: 'error' });
            } else {
                pc = v;
            }
            continue;
        }
        if (op === '.BYTE' || op === 'DB' || op === 'DCB') {
            for (const tok of arg.split(',').map(t => t.trim()).filter(Boolean)) {
                const v = parse6502Val(tok, labels);
                if (v === null) diagnostics.push({ line: lineNum, message: `Invalid byte "${tok}"`, severity: 'error' });
                else {
                    dataWrites.push({ addr: pc & 0xffff, value: v & 0xff });
                    pc = (pc + 1) & 0xffff;
                }
            }
            continue;
        }
        if (op === '.WORD' || op === 'DW') {
            for (const tok of arg.split(',').map(t => t.trim()).filter(Boolean)) {
                const v = parse6502Val(tok, labels);
                if (v === null) diagnostics.push({ line: lineNum, message: `Invalid word "${tok}"`, severity: 'error' });
                else {
                    dataWrites.push({ addr: pc & 0xffff, value: v & 0xff });
                    dataWrites.push({ addr: (pc + 1) & 0xffff, value: (v >> 8) & 0xff });
                    pc = (pc + 2) & 0xffff;
                }
            }
            continue;
        }

        if (!VALID_6502_OPS.has(op)) {
            diagnostics.push({ line: lineNum, message: `Unknown 6502 instruction "${op}"`, severity: 'error' });
            continue;
        }

        rawItems.push({ addr: pc, line: lineNum, op, arg, raw: rest });
        // Estimate instruction byte length (1, 2, or 3)
        let size = 1;
        if (arg) {
            if (arg.toUpperCase() === 'A') size = 1;
            else if (BRANCH_6502_OPS.has(op) || arg.startsWith('#') || arg.startsWith('(')) size = 2;
            else size = 3;
        }
        pc = (pc + size) & 0xffff;
    }

    // Pass 2: Parse addressing modes & resolve labels
    const instructions: M6502Instruction[] = [];
    const addrToInst: Record<number, M6502Instruction> = {};
    const addrToLine: Record<number, number> = {};

    for (const item of rawItems) {
        const { addr, line, op, arg, raw } = item;
        let mode: AddrMode6502 = 'IMP';
        let operand = 0;
        let bad = false;

        if (!arg) {
            mode = 'IMP';
        } else if (arg.toUpperCase() === 'A') {
            mode = 'ACC';
        } else if (arg.startsWith('#')) {
            const v = parse6502Val(arg.slice(1), labels);
            if (v === null) {
                diagnostics.push({ line, message: `Invalid immediate value "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = 'IMM';
                operand = v & 0xff;
            }
        } else if (BRANCH_6502_OPS.has(op)) {
            const v = parse6502Val(arg, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Undefined branch label "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = 'REL';
                operand = v & 0xffff;
            }
        } else if (/^\((.+),\s*X\)$/i.test(arg)) {
            const inner = arg.match(/^\((.+),\s*X\)$/i)![1];
            const v = parse6502Val(inner, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Invalid indexed-indirect operand "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = 'INDX';
                operand = v & 0xff;
            }
        } else if (/^\((.+)\),\s*Y$/i.test(arg)) {
            const inner = arg.match(/^\((.+)\),\s*Y$/i)![1];
            const v = parse6502Val(inner, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Invalid indirect-indexed operand "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = 'INDY';
                operand = v & 0xff;
            }
        } else if (/^\((.+)\)$/.test(arg)) {
            const inner = arg.match(/^\((.+)\)$/)![1];
            const v = parse6502Val(inner, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Invalid indirect address "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = 'IND';
                operand = v & 0xffff;
            }
        } else if (/^(.+),\s*X$/i.test(arg)) {
            const inner = arg.match(/^(.+),\s*X$/i)![1];
            const v = parse6502Val(inner, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Invalid X-indexed operand "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = v <= 0xff ? 'ZPX' : 'ABSX';
                operand = v & 0xffff;
            }
        } else if (/^(.+),\s*Y$/i.test(arg)) {
            const inner = arg.match(/^(.+),\s*Y$/i)![1];
            const v = parse6502Val(inner, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Invalid Y-indexed operand "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = v <= 0xff ? 'ZPY' : 'ABSY';
                operand = v & 0xffff;
            }
        } else {
            const v = parse6502Val(arg, labels);
            if (v === null) {
                diagnostics.push({ line, message: `Undefined symbol or address "${arg}"`, severity: 'error' });
                bad = true;
            } else {
                mode = v <= 0xff && op !== 'JMP' && op !== 'JSR' ? 'ZP' : 'ABS';
                operand = v & 0xffff;
            }
        }

        if (!bad) {
            const inst: M6502Instruction = { addr, line, op, mode, operand, raw };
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
        dataWrites,
        diagnostics,
        labels
    };
}

export function createInitial6502State(program: Assembled6502): M6502State {
    const memory = new Uint8Array(65536);
    for (const w of program.dataWrites) {
        memory[w.addr & 0xffff] = w.value & 0xff;
    }
    const startAddr = program.instructions[0]?.addr ?? 0x0600;
    return {
        A: 0,
        X: 0,
        Y: 0,
        SP: 0xff,
        PC: startAddr,
        P: 0x24, // Unused bit5=1, I=1
        memory,
        lastKey: 0,
        rngSeed: 0x5a3c,
        cycles: 0,
        halted: false,
        lastChangedRegs: [],
        lastChangedMem: [],
        program
    };
}

export function clone6502State(s: M6502State): M6502State {
    return {
        ...s,
        memory: new Uint8Array(s.memory),
        lastChangedRegs: [],
        lastChangedMem: []
    };
}

function nextRandomByte(s: M6502State): number {
    // 16-bit xorshift PRNG for $FE
    let x = s.rngSeed & 0xffff;
    if (x === 0) x = 0xace1;
    x ^= (x << 7) & 0xffff;
    x ^= x >> 9;
    x ^= (x << 8) & 0xffff;
    s.rngSeed = x & 0xffff;
    return x & 0xff;
}

export function step6502(prev: M6502State): M6502State {
    if (prev.halted) return prev;
    const s = clone6502State(prev);
    const inst = s.program.addrToInst[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    // Find next sequential instruction address
    const idx = s.program.instructions.indexOf(inst);
    const nextInstAddr = idx >= 0 && idx + 1 < s.program.instructions.length
        ? s.program.instructions[idx + 1].addr
        : (s.PC + 1) & 0xffff;

    s.PC = nextInstAddr;
    s.cycles += inst.mode === 'IMP' || inst.mode === 'ACC' || inst.mode === 'IMM' ? 2 : inst.mode === 'ZP' ? 3 : 4;

    const flags = unpack6502Flags(s.P);
    const setNZ = (v: number) => {
        const b = v & 0xff;
        flags.N = (b & 0x80) !== 0;
        flags.Z = b === 0;
        s.P = pack6502Flags(flags);
    };

    const readMem = (addr: number): number => {
        const a = addr & 0xffff;
        if (a === 0xfe) return nextRandomByte(s);
        if (a === 0xff) return s.lastKey & 0xff;
        return s.memory[a];
    };

    const writeMem = (addr: number, val: number) => {
        const a = addr & 0xffff;
        s.memory[a] = val & 0xff;
        s.lastChangedMem.push(a);
    };

    const push8 = (val: number) => {
        writeMem(0x0100 | (s.SP & 0xff), val & 0xff);
        s.SP = (s.SP - 1) & 0xff;
        s.lastChangedRegs.push('SP');
    };
    const pop8 = (): number => {
        s.SP = (s.SP + 1) & 0xff;
        s.lastChangedRegs.push('SP');
        return s.memory[0x0100 | (s.SP & 0xff)];
    };

    const resolveAddr = (): number => {
        const op = inst.operand;
        switch (inst.mode) {
            case 'ZP': return op & 0xff;
            case 'ZPX': return (op + s.X) & 0xff;
            case 'ZPY': return (op + s.Y) & 0xff;
            case 'ABS': return op & 0xffff;
            case 'ABSX': return (op + s.X) & 0xffff;
            case 'ABSY': return (op + s.Y) & 0xffff;
            case 'IND': {
                const lo = s.memory[op & 0xffff];
                const hi = s.memory[(op + 1) & 0xffff];
                return ((hi << 8) | lo) & 0xffff;
            }
            case 'INDX': {
                const zp = (op + s.X) & 0xff;
                return (s.memory[zp] | (s.memory[(zp + 1) & 0xff] << 8)) & 0xffff;
            }
            case 'INDY': {
                const base = (s.memory[op & 0xff] | (s.memory[(op + 1) & 0xff] << 8)) & 0xffff;
                return (base + s.Y) & 0xffff;
            }
            default: return op & 0xffff;
        }
    };

    const readOperand = (): number => (inst.mode === 'IMM' ? inst.operand & 0xff : readMem(resolveAddr()));

    switch (inst.op) {
        case 'NOP':
            break;
        case 'BRK':
            flags.B = true;
            s.P = pack6502Flags(flags);
            s.halted = true;
            break;
        case 'LDA':
            s.A = readOperand();
            setNZ(s.A);
            s.lastChangedRegs.push('A');
            break;
        case 'LDX':
            s.X = readOperand();
            setNZ(s.X);
            s.lastChangedRegs.push('X');
            break;
        case 'LDY':
            s.Y = readOperand();
            setNZ(s.Y);
            s.lastChangedRegs.push('Y');
            break;
        case 'STA':
            writeMem(resolveAddr(), s.A);
            break;
        case 'STX':
            writeMem(resolveAddr(), s.X);
            break;
        case 'STY':
            writeMem(resolveAddr(), s.Y);
            break;
        case 'TAX': s.X = s.A; setNZ(s.X); s.lastChangedRegs.push('X'); break;
        case 'TAY': s.Y = s.A; setNZ(s.Y); s.lastChangedRegs.push('Y'); break;
        case 'TXA': s.A = s.X; setNZ(s.A); s.lastChangedRegs.push('A'); break;
        case 'TYA': s.A = s.Y; setNZ(s.A); s.lastChangedRegs.push('A'); break;
        case 'TSX': s.X = s.SP; setNZ(s.X); s.lastChangedRegs.push('X'); break;
        case 'TXS': s.SP = s.X; s.lastChangedRegs.push('SP'); break;
        case 'PHA': push8(s.A); break;
        case 'PHP': push8(s.P | 0x30); break;
        case 'PLA': s.A = pop8(); setNZ(s.A); s.lastChangedRegs.push('A'); break;
        case 'PLP': s.P = (pop8() & 0xef) | 0x20; s.lastChangedRegs.push('P'); break;
        case 'AND': s.A = (s.A & readOperand()) & 0xff; setNZ(s.A); s.lastChangedRegs.push('A'); break;
        case 'ORA': s.A = (s.A | readOperand()) & 0xff; setNZ(s.A); s.lastChangedRegs.push('A'); break;
        case 'EOR': s.A = (s.A ^ readOperand()) & 0xff; setNZ(s.A); s.lastChangedRegs.push('A'); break;
        case 'BIT': {
            const v = readOperand();
            flags.N = (v & 0x80) !== 0;
            flags.V = (v & 0x40) !== 0;
            flags.Z = (s.A & v) === 0;
            s.P = pack6502Flags(flags);
            break;
        }
        case 'ADC': {
            const v = readOperand();
            const sum = s.A + v + (flags.C ? 1 : 0);
            const res = sum & 0xff;
            flags.C = sum > 0xff;
            flags.V = ((~(s.A ^ v) & (s.A ^ res)) & 0x80) !== 0;
            s.A = res;
            setNZ(s.A);
            s.lastChangedRegs.push('A');
            break;
        }
        case 'SBC': {
            const v = readOperand() ^ 0xff;
            const sum = s.A + v + (flags.C ? 1 : 0);
            const res = sum & 0xff;
            flags.C = sum > 0xff;
            flags.V = ((~(s.A ^ v) & (s.A ^ res)) & 0x80) !== 0;
            s.A = res;
            setNZ(s.A);
            s.lastChangedRegs.push('A');
            break;
        }
        case 'CMP':
        case 'CPX':
        case 'CPY': {
            const reg = inst.op === 'CMP' ? s.A : inst.op === 'CPX' ? s.X : s.Y;
            const v = readOperand();
            const diff = reg - v;
            flags.C = reg >= v;
            setNZ(diff & 0xff);
            break;
        }
        case 'INC': {
            const a = resolveAddr();
            const r = (readMem(a) + 1) & 0xff;
            writeMem(a, r);
            setNZ(r);
            break;
        }
        case 'DEC': {
            const a = resolveAddr();
            const r = (readMem(a) - 1) & 0xff;
            writeMem(a, r);
            setNZ(r);
            break;
        }
        case 'INX': s.X = (s.X + 1) & 0xff; setNZ(s.X); s.lastChangedRegs.push('X'); break;
        case 'DEX': s.X = (s.X - 1) & 0xff; setNZ(s.X); s.lastChangedRegs.push('X'); break;
        case 'INY': s.Y = (s.Y + 1) & 0xff; setNZ(s.Y); s.lastChangedRegs.push('Y'); break;
        case 'DEY': s.Y = (s.Y - 1) & 0xff; setNZ(s.Y); s.lastChangedRegs.push('Y'); break;
        case 'ASL':
        case 'LSR':
        case 'ROL':
        case 'ROR': {
            const isAcc = inst.mode === 'ACC' || inst.mode === 'IMP';
            const addr = isAcc ? 0 : resolveAddr();
            const v = isAcc ? s.A : readMem(addr);
            let res = 0;
            if (inst.op === 'ASL') {
                flags.C = Boolean(v & 0x80);
                res = (v << 1) & 0xff;
            } else if (inst.op === 'LSR') {
                flags.C = Boolean(v & 0x01);
                res = (v >> 1) & 0xff;
            } else if (inst.op === 'ROL') {
                const oldC = flags.C ? 1 : 0;
                flags.C = Boolean(v & 0x80);
                res = ((v << 1) | oldC) & 0xff;
            } else {
                const oldC = flags.C ? 0x80 : 0;
                flags.C = Boolean(v & 0x01);
                res = ((v >> 1) | oldC) & 0xff;
            }
            if (isAcc) {
                s.A = res;
                s.lastChangedRegs.push('A');
            } else {
                writeMem(addr, res);
            }
            setNZ(res);
            break;
        }
        case 'JMP':
            s.PC = resolveAddr();
            break;
        case 'JSR': {
            const retAddr = (s.PC - 1) & 0xffff;
            push8((retAddr >> 8) & 0xff);
            push8(retAddr & 0xff);
            s.PC = resolveAddr();
            s.cycles += 2;
            break;
        }
        case 'RTS': {
            const lo = pop8();
            const hi = pop8();
            s.PC = (((hi << 8) | lo) + 1) & 0xffff;
            s.cycles += 4;
            break;
        }
        case 'RTI': {
            s.P = (pop8() & 0xef) | 0x20;
            const lo = pop8();
            const hi = pop8();
            s.PC = ((hi << 8) | lo) & 0xffff;
            s.cycles += 4;
            break;
        }
        case 'BCC': if (!flags.C) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BCS': if (flags.C) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BEQ': if (flags.Z) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BNE': if (!flags.Z) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BPL': if (!flags.N) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BMI': if (flags.N) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BVC': if (!flags.V) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'BVS': if (flags.V) { s.PC = inst.operand; s.cycles += 1; } break;
        case 'CLC': flags.C = false; s.P = pack6502Flags(flags); break;
        case 'SEC': flags.C = true; s.P = pack6502Flags(flags); break;
        case 'CLD': flags.D = false; s.P = pack6502Flags(flags); break;
        case 'SED': flags.D = true; s.P = pack6502Flags(flags); break;
        case 'CLI': flags.I = false; s.P = pack6502Flags(flags); break;
        case 'SEI': flags.I = true; s.P = pack6502Flags(flags); break;
        case 'CLV': flags.V = false; s.P = pack6502Flags(flags); break;
    }

    return s;
}
