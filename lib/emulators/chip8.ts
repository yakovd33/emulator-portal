export interface Chip8Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Chip8Instruction {
    addr: number; // 12-bit address starting at 0x200
    line: number;
    op: string;
    args: string[];
    raw: string;
    opcode: number; // 16-bit big-endian CHIP-8 opcode (informational)
}

export interface AssembledChip8 {
    ok: boolean;
    instructions: Chip8Instruction[];
    addrToInst: Record<number, Chip8Instruction>;
    labels: Record<string, number>;
    bytes: Record<number, number>;
    diagnostics: Chip8Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface Chip8State {
    V: Uint8Array;       // V0..VF (16 8-bit registers, VF = flag)
    I: number;           // 16-bit Index register
    PC: number;          // 12-bit Program Counter (starts at 0x200)
    stack: number[];     // 16-level hardware call stack
    DT: number;          // Delay Timer
    ST: number;          // Sound Timer
    memory: Uint8Array;  // 4KB (0x000..0xFFF)
    display: Uint8Array; // 64 * 32 monochrome framebuffer (0 or 1)
    keypad: Uint8Array;  // 16 keys (0x0..0xF)
    waitingKeyReg: number | null; // For LD Vx, K
    cycles: number;
    halted: boolean;
    lastInst: Chip8Instruction | null;
    lastChangedReg: number | null;
    lastChangedMem: number | null;
    program: AssembledChip8;
}

// Standard CHIP-8 4x5 pixel hexadecimal fontset loaded at 0x050..0x09F
export const CHIP8_FONTSET = [
    0xf0, 0x90, 0x90, 0x90, 0xf0, // 0
    0x20, 0x60, 0x20, 0x20, 0x70, // 1
    0xf0, 0x10, 0xf0, 0x80, 0xf0, // 2
    0xf0, 0x10, 0xf0, 0x10, 0xf0, // 3
    0x90, 0x90, 0xf0, 0x10, 0x10, // 4
    0xf0, 0x80, 0xf0, 0x10, 0xf0, // 5
    0xf0, 0x80, 0xf0, 0x90, 0xf0, // 6
    0xf0, 0x10, 0x20, 0x40, 0x40, // 7
    0xf0, 0x90, 0xf0, 0x90, 0xf0, // 8
    0xf0, 0x90, 0xf0, 0x10, 0xf0, // 9
    0xf0, 0x90, 0xf0, 0x90, 0x90, // A
    0xe0, 0x90, 0xe0, 0x90, 0xe0, // B
    0xf0, 0x80, 0x80, 0x80, 0xf0, // C
    0xe0, 0x90, 0x90, 0x90, 0xe0, // D
    0xf0, 0x80, 0xf0, 0x80, 0xf0, // E
    0xf0, 0x80, 0xf0, 0x80, 0x80  // F
];

export const ISA_CHIP8 = [
    { mnemonic: 'CLS', category: 'Display', flags: '—', desc: 'Clear the 64×32 monochrome framebuffer.' },
    { mnemonic: 'DRW Vx, Vy, n', category: 'Display', flags: 'VF=collision', desc: 'Draw an 8×n sprite from memory[I] at (Vx, Vy) using XOR; sets VF=1 on pixel erase.' },
    { mnemonic: 'LD Vx, byte / Vy', category: 'Load', flags: '—', desc: 'Load 8-bit immediate or copy Vy into Vx.' },
    { mnemonic: 'LD I, addr', category: 'Load', flags: '—', desc: 'Set 16-bit index pointer I to label or 12-bit address.' },
    { mnemonic: 'LD F, Vx', category: 'Font', flags: '—', desc: 'Point I to the built-in 5-byte hex font sprite for digit Vx (0–F).' },
    { mnemonic: 'LD B, Vx', category: 'Memory', flags: '—', desc: 'Store BCD digits (hundreds, tens, ones) of Vx at memory[I..I+2].' },
    { mnemonic: 'LD [I], Vx / LD Vx, [I]', category: 'Memory', flags: '—', desc: 'Save or load registers V0..Vx to/from memory starting at I.' },
    { mnemonic: 'ADD / SUB / SUBN Vx, Vy', category: 'Arithmetic', flags: 'VF=carry/borrow', desc: '8-bit arithmetic with VF carry or not-borrow flag.' },
    { mnemonic: 'OR / AND / XOR / SHR / SHL', category: 'Logic & Shift', flags: 'VF (shift)', desc: 'Bitwise logic and 1-bit shift on Vx.' },
    { mnemonic: 'SE / SNE Vx, byte / Vy', category: 'Skip', flags: '—', desc: 'Skip next instruction if Vx equals (SE) or differs from (SNE) operand.' },
    { mnemonic: 'JP addr / CALL addr / RET', category: 'Flow', flags: 'Stack', desc: 'Jump to address, call subroutine, or return from hardware stack.' },
    { mnemonic: 'SKP / SKNP Vx / LD Vx, K', category: 'Keypad', flags: '—', desc: 'Skip if hex key Vx is pressed/not pressed, or wait for key press.' }
];

export const PRESETS_CHIP8: Record<string, { label: string; code: string }> = {
    draw_invader: {
        label: 'Draw Space Invader Sprite',
        code: `; CHIP-8 — Draw 8x8 Space Invader Sprites on 64x32 Display
        CLS
        LD   I, INVADER
        LD   V0, 12           ; X = 12
        LD   V1, 12           ; Y = 12
        DRW  V0, V1, 8        ; Draw first invader

        LD   V0, 28           ; X = 28
        DRW  V0, V1, 8        ; Draw second invader

        LD   V0, 44           ; X = 44
        DRW  V0, V1, 8        ; Draw third invader
        HALT

INVADER:
        .DB $18, $3C, $7E, $DB, $FF, $24, $5A, $A5`
    },
    font_hex_digits: {
        label: 'Built-In Hex Font (0–7)',
        code: `; CHIP-8 Built-In 4x5 Hex Fontset Renderer (LD F, Vx)
; Draws hex digits 0 through 7 across the 64x32 display
        CLS
        LD   V0, 0            ; Current digit (0..7)
        LD   V1, 4            ; X position
        LD   V2, 13           ; Y position
NEXT_DIGIT:
        LD   F, V0            ; I = font address for digit V0
        DRW  V1, V2, 5        ; Draw 4x5 digit sprite
        ADD  V1, 7            ; Advance X by 7 pixels
        ADD  V0, 1            ; Next digit
        SE   V0, 8            ; Done when V0 == 8
        JP   NEXT_DIGIT
        HALT`
    },
    xor_collision: {
        label: 'XOR Collision Detection (VF)',
        code: `; CHIP-8 XOR Pixel Collision Demo
; Draws two overlapping 5x5 boxes and checks VF collision flag
        CLS
        LD   I, BOX
        LD   V0, 24
        LD   V1, 12
        DRW  V0, V1, 5        ; First box -> VF = 0 (no overlap)

        LD   V2, 27
        LD   V3, 14
        DRW  V2, V3, 5        ; Overlapping box -> VF = 1 (collision!)
        LD   V4, VF           ; Save collision flag into V4
        HALT

BOX:
        .DB $F8, $88, $88, $88, $F8`
    },
    bcd_memory: {
        label: 'BCD Conversion & [I] Dump',
        code: `; CHIP-8 BCD (LD B, Vx) & Register Dump (LD [I], Vx)
; Converts 239 into BCD digits [2, 3, 9] at memory[0x300..0x302]
        LD   V0, 239
        LD   I, $300
        LD   B, V0            ; Memory[$300]=2, [$301]=3, [$302]=9
        LD   V2, [I]          ; Load V0=2, V1=3, V2=9 back from [$300]

        ; Display the 3 decimal digits on screen!
        CLS
        LD   V3, 20           ; X
        LD   V4, 13           ; Y
        LD   F, V0
        DRW  V3, V4, 5
        ADD  V3, 7
        LD   F, V1
        DRW  V3, V4, 5
        ADD  V3, 7
        LD   F, V2
        DRW  V3, V4, 5
        HALT`
    },
    keypad_test: {
        label: 'Interactive Keypad & Timer',
        code: `; CHIP-8 Keypad Polling (SKP) & Delay Timer
; Press key "5" on the Hex Keypad, then Step/Run!
        CLS
        LD   V0, 5            ; Target key = 5
        LD   V1, 10
        LD   DT, V1           ; Set Delay Timer = 10
        LD   V2, 28
        LD   V3, 13
        SKP  V0               ; Skip next if key 5 is pressed
        JP   NOT_PRESSED
        LD   F, V0            ; Draw '5' when pressed
        DRW  V2, V3, 5
        LD   V5, 1
        HALT
NOT_PRESSED:
        LD   V0, 0
        LD   F, V0            ; Draw '0' when not pressed
        DRW  V2, V3, 5
        LD   V5, 0
        HALT`
    }
};

const VALID_OPS = new Set([
    'CLS', 'RET', 'JP', 'CALL', 'SE', 'SNE', 'LD', 'ADD',
    'OR', 'AND', 'XOR', 'SUB', 'SUBN', 'SHR', 'SHL', 'RND',
    'DRW', 'SKP', 'SKNP', 'NOP', 'HALT'
]);

function parseVReg(s: string): number | null {
    const m = s.trim().toUpperCase().match(/^V([0-9A-F])$/);
    if (!m) return null;
    return parseInt(m[1], 16);
}

function parseNum(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim();
    if (!s) return null;
    const u = s.toUpperCase();
    if (u in labels) return labels[u];
    if (s.startsWith('$')) {
        const v = parseInt(s.slice(1), 16);
        return Number.isNaN(v) ? null : v;
    }
    if (/^0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^0[bB][01]+$/.test(s)) return parseInt(s.slice(2), 2);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

export function assembleChip8(source: string): AssembledChip8 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Chip8Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const bytes: Record<number, number> = {};

    interface RawEntry {
        line: number;
        addr: number;
        kind: 'inst' | 'db';
        op: string;
        args: string[];
        raw: string;
    }

    const entries: RawEntry[] = [];
    let pc = 0x200;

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
        const args = argStr ? argStr.split(',').map(a => a.trim()).filter(Boolean) : [];

        if (op === 'ORG' || op === '.ORG') {
            const v = parseNum(args[0] ?? '', labels);
            if (v === null || v < 0 || v > 0xfff) {
                diagnostics.push({ line: lineNum, severity: 'error', message: `Invalid .ORG address "${argStr}"` });
            } else {
                pc = v;
            }
            continue;
        }

        if (op === 'DB' || op === '.DB' || op === 'BYTE') {
            entries.push({ line: lineNum, addr: pc, kind: 'db', op, args, raw: rest });
            pc = (pc + args.length) & 0xfff;
            continue;
        }

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown CHIP-8 opcode "${op}"` });
            continue;
        }

        entries.push({ line: lineNum, addr: pc, kind: 'inst', op, args, raw: rest });
        pc = (pc + 2) & 0xfff;
    }

    const instructions: Chip8Instruction[] = [];
    const addrToInst: Record<number, Chip8Instruction> = {};
    let totalBytes = 0;

    for (const entry of entries) {
        if (entry.kind === 'db') {
            entry.args.forEach((a, idx) => {
                const v = parseNum(a, labels);
                if (v === null) {
                    diagnostics.push({ line: entry.line, severity: 'error', message: `Invalid byte literal "${a}"` });
                } else {
                    bytes[(entry.addr + idx) & 0xfff] = v & 0xff;
                }
            });
            totalBytes += entry.args.length;
            continue;
        }

        if (entry.op === 'JP' || entry.op === 'CALL') {
            const targetArg = entry.args[entry.args.length - 1] ?? '';
            if (parseNum(targetArg, labels) === null) {
                diagnostics.push({ line: entry.line, severity: 'error', message: `Undefined target label "${targetArg}"` });
            }
        }

        const inst: Chip8Instruction = {
            addr: entry.addr,
            line: entry.line,
            op: entry.op,
            args: entry.args,
            raw: entry.raw,
            opcode: 0
        };
        instructions.push(inst);
        addrToInst[entry.addr] = inst;
        totalBytes += 2;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        bytes,
        diagnostics,
        startAddr: instructions[0]?.addr ?? 0x200,
        totalBytes
    };
}

export function createInitialChip8State(program: AssembledChip8): Chip8State {
    const memory = new Uint8Array(4096);
    // Load built-in hex fontset at 0x050
    for (let i = 0; i < CHIP8_FONTSET.length; i++) {
        memory[0x050 + i] = CHIP8_FONTSET[i];
    }
    for (const [k, v] of Object.entries(program.bytes)) {
        memory[Number(k) & 0xfff] = v & 0xff;
    }
    return {
        V: new Uint8Array(16),
        I: 0,
        PC: program.startAddr,
        stack: [],
        DT: 0,
        ST: 0,
        memory,
        display: new Uint8Array(64 * 32),
        keypad: new Uint8Array(16),
        waitingKeyReg: null,
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedMem: null,
        program
    };
}

export function cloneChip8State(s: Chip8State): Chip8State {
    return {
        ...s,
        V: new Uint8Array(s.V),
        stack: [...s.stack],
        memory: new Uint8Array(s.memory),
        display: new Uint8Array(s.display),
        keypad: new Uint8Array(s.keypad)
    };
}

export function stepChip8(prev: Chip8State): Chip8State {
    if (prev.halted) return prev;
    const s = cloneChip8State(prev);
    s.lastChangedReg = null;
    s.lastChangedMem = null;

    if (s.waitingKeyReg !== null) {
        for (let k = 0; k < 16; k++) {
            if (s.keypad[k]) {
                s.V[s.waitingKeyReg] = k;
                s.lastChangedReg = s.waitingKeyReg;
                s.waitingKeyReg = null;
                break;
            }
        }
        return s;
    }

    const inst = s.program.addrToInst[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.PC + 2) & 0xfff;
    s.PC = nextPc;

    const { op, args } = inst;
    const a0 = args[0] ?? '';
    const a1 = args[1] ?? '';
    const a2 = args[2] ?? '';
    const u0 = a0.toUpperCase();
    const u1 = a1.toUpperCase();
    const num = (expr: string) => parseNum(expr, s.program.labels) ?? 0;

    switch (op) {
        case 'NOP': break;
        case 'HALT': s.halted = true; break;
        case 'CLS': s.display.fill(0); break;

        case 'RET':
            if (s.stack.length > 0) s.PC = s.stack.pop()!;
            else s.halted = true;
            break;
        case 'JP':
            if (args.length === 2 && u0 === 'V0') s.PC = (num(a1) + s.V[0]) & 0xfff;
            else s.PC = num(a0) & 0xfff;
            break;
        case 'CALL':
            s.stack.push(nextPc);
            s.PC = num(a0) & 0xfff;
            break;

        case 'SE': {
            const vx = parseVReg(a0) ?? 0;
            const vy = parseVReg(a1);
            const rhs = vy !== null ? s.V[vy] : (num(a1) & 0xff);
            if (s.V[vx] === rhs) s.PC = (s.PC + 2) & 0xfff;
            break;
        }
        case 'SNE': {
            const vx = parseVReg(a0) ?? 0;
            const vy = parseVReg(a1);
            const rhs = vy !== null ? s.V[vy] : (num(a1) & 0xff);
            if (s.V[vx] !== rhs) s.PC = (s.PC + 2) & 0xfff;
            break;
        }

        case 'LD': {
            if (u0 === 'I') {
                s.I = num(a1) & 0xfff;
            } else if (u0 === 'DT') {
                const vx = parseVReg(a1) ?? 0;
                s.DT = s.V[vx];
            } else if (u0 === 'ST') {
                const vx = parseVReg(a1) ?? 0;
                s.ST = s.V[vx];
            } else if (u0 === 'F') {
                const vx = parseVReg(a1) ?? 0;
                s.I = 0x050 + (s.V[vx] & 0x0f) * 5;
            } else if (u0 === 'B') {
                const vx = parseVReg(a1) ?? 0;
                const val = s.V[vx];
                s.memory[s.I & 0xfff] = Math.floor(val / 100);
                s.memory[(s.I + 1) & 0xfff] = Math.floor((val % 100) / 10);
                s.memory[(s.I + 2) & 0xfff] = val % 10;
                s.lastChangedMem = s.I & 0xfff;
            } else if (u0 === '[I]') {
                const vx = parseVReg(a1) ?? 0;
                for (let r = 0; r <= vx; r++) {
                    s.memory[(s.I + r) & 0xfff] = s.V[r];
                }
                s.lastChangedMem = s.I & 0xfff;
            } else {
                const vx = parseVReg(a0) ?? 0;
                if (u1 === 'DT') s.V[vx] = s.DT;
                else if (u1 === 'K') s.waitingKeyReg = vx;
                else if (u1 === '[I]') {
                    for (let r = 0; r <= vx; r++) s.V[r] = s.memory[(s.I + r) & 0xfff];
                } else {
                    const vy = parseVReg(a1);
                    s.V[vx] = vy !== null ? s.V[vy] : (num(a1) & 0xff);
                }
                s.lastChangedReg = vx;
            }
            break;
        }

        case 'ADD': {
            if (u0 === 'I') {
                const vx = parseVReg(a1) ?? 0;
                s.I = (s.I + s.V[vx]) & 0xfff;
            } else {
                const vx = parseVReg(a0) ?? 0;
                const vy = parseVReg(a1);
                if (vy !== null) {
                    const sum = s.V[vx] + s.V[vy];
                    s.V[0xf] = sum > 0xff ? 1 : 0;
                    s.V[vx] = sum & 0xff;
                } else {
                    s.V[vx] = (s.V[vx] + (num(a1) & 0xff)) & 0xff;
                }
                s.lastChangedReg = vx;
            }
            break;
        }
        case 'SUB': {
            const vx = parseVReg(a0) ?? 0;
            const vy = parseVReg(a1) ?? 0;
            s.V[0xf] = s.V[vx] >= s.V[vy] ? 1 : 0;
            s.V[vx] = (s.V[vx] - s.V[vy]) & 0xff;
            s.lastChangedReg = vx;
            break;
        }
        case 'SUBN': {
            const vx = parseVReg(a0) ?? 0;
            const vy = parseVReg(a1) ?? 0;
            s.V[0xf] = s.V[vy] >= s.V[vx] ? 1 : 0;
            s.V[vx] = (s.V[vy] - s.V[vx]) & 0xff;
            s.lastChangedReg = vx;
            break;
        }
        case 'OR': { const x = parseVReg(a0) ?? 0, y = parseVReg(a1) ?? 0; s.V[x] |= s.V[y]; s.lastChangedReg = x; break; }
        case 'AND': { const x = parseVReg(a0) ?? 0, y = parseVReg(a1) ?? 0; s.V[x] &= s.V[y]; s.lastChangedReg = x; break; }
        case 'XOR': { const x = parseVReg(a0) ?? 0, y = parseVReg(a1) ?? 0; s.V[x] ^= s.V[y]; s.lastChangedReg = x; break; }
        case 'SHR': {
            const x = parseVReg(a0) ?? 0;
            s.V[0xf] = s.V[x] & 1;
            s.V[x] >>= 1;
            s.lastChangedReg = x;
            break;
        }
        case 'SHL': {
            const x = parseVReg(a0) ?? 0;
            s.V[0xf] = (s.V[x] >> 7) & 1;
            s.V[x] = (s.V[x] << 1) & 0xff;
            s.lastChangedReg = x;
            break;
        }
        case 'RND': {
            const x = parseVReg(a0) ?? 0;
            s.V[x] = Math.floor(Math.random() * 256) & (num(a1) & 0xff);
            s.lastChangedReg = x;
            break;
        }
        case 'DRW': {
            const vx = parseVReg(a0) ?? 0;
            const vy = parseVReg(a1) ?? 0;
            const height = num(a2) & 0x0f;
            const x0 = s.V[vx] % 64;
            const y0 = s.V[vy] % 32;
            s.V[0xf] = 0;
            for (let row = 0; row < height; row++) {
                const spriteByte = s.memory[(s.I + row) & 0xfff];
                const py = (y0 + row) % 32;
                for (let col = 0; col < 8; col++) {
                    if (((spriteByte >> (7 - col)) & 1) !== 0) {
                        const px = (x0 + col) % 64;
                        const idx = py * 64 + px;
                        if (s.display[idx] === 1) s.V[0xf] = 1;
                        s.display[idx] ^= 1;
                    }
                }
            }
            s.lastChangedReg = 0xf;
            break;
        }
        case 'SKP': {
            const vx = parseVReg(a0) ?? 0;
            if (s.keypad[s.V[vx] & 0x0f]) s.PC = (s.PC + 2) & 0xfff;
            break;
        }
        case 'SKNP': {
            const vx = parseVReg(a0) ?? 0;
            if (!s.keypad[s.V[vx] & 0x0f]) s.PC = (s.PC + 2) & 0xfff;
            break;
        }
    }

    if (s.DT > 0) s.DT -= 1;
    if (s.ST > 0) s.ST -= 1;
    s.cycles += 1;
    return s;
}
