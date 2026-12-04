export interface Esp32Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Esp32Instruction {
    addr: number;
    line: number;
    op: string;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledEsp32 {
    ok: boolean;
    instructions: Esp32Instruction[];
    addrToInst: Record<number, Esp32Instruction>;
    labels: Record<string, number>;
    diagnostics: Esp32Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface WindowFrame {
    callerPc: number;
    targetPc: number;
    windowShift: number;
    windowBase: number;
    label: string;
}

export interface Esp32State {
    // 64 physical 32-bit registers backing the sliding 16-register window A0..A15
    physRegs: Uint32Array;
    windowBase: number; // 0..15 (window starts at physRegs[(windowBase * 4 + i) & 63])
    pc: number;
    sar: number;        // 6-bit Shift Amount Register
    lbeg: number;       // Hardware Loop Begin address
    lend: number;       // Hardware Loop End address
    lcount: number;     // Hardware Loop Counter
    ccount: number;     // Cycle Counter
    dram: Uint8Array;   // 1KB DRAM mapped at 0x3FFB0000
    gpioOut: number;    // 16-bit GPIO_OUT at 0x3FF44004
    gpioIn: number;     // 8-bit GPIO_IN at 0x3FF4403C
    ledcDuty: number;   // 8-bit LEDC PWM duty (0..255) at 0x3FF59008
    uartOutput: string; // UART0 TX console at 0x3FF40000
    callStack: WindowFrame[];
    cycles: number;
    halted: boolean;
    lastInst: Esp32Instruction | null;
    lastChangedReg: number | null; // Logical A0..A15 index
    lastChangedDram: number | null;
    program: AssembledEsp32;
}

export const ESP32_DRAM_BASE = 0x3ffb0000;
export const ESP32_DRAM_SIZE = 1024;
export const ESP32_MMIO = {
    UART0_TX: 0x3ff40000,
    GPIO_OUT: 0x3ff44004,
    GPIO_IN: 0x3ff4403c,
    LEDC_DUTY: 0x3ff59008
} as const;

export const ISA_ESP32 = [
    { mnemonic: 'MOVI at, imm / =const', category: 'Data Move', flags: '—', desc: 'Load signed immediate or 32-bit constant into register at.' },
    { mnemonic: 'MOV ar, as', category: 'Data Move', flags: '—', desc: 'Copy 32-bit register as into ar.' },
    { mnemonic: 'ADD / ADDI / SUB', category: 'Arithmetic', flags: '—', desc: '32-bit addition, immediate addition, or subtraction.' },
    { mnemonic: 'ADDX2 / ADDX4 / ADDX8', category: 'Arithmetic', flags: '—', desc: 'Xtensa scaled add: ar = (as << 1/2/3) + at (ideal for array indexing).' },
    { mnemonic: 'MULL / NEG / ABS', category: 'Arithmetic', flags: '—', desc: '32-bit low multiply, two\'s complement negate, or absolute value.' },
    { mnemonic: 'AND / OR / XOR', category: 'Bitwise', flags: '—', desc: 'Bitwise 32-bit AND, OR, and XOR.' },
    { mnemonic: 'SLLI / SRLI / SRAI', category: 'Shift', flags: '—', desc: 'Immediate logical left, logical right, and arithmetic right shift.' },
    { mnemonic: 'SSL / SSR / SLL / SRL', category: 'Shift', flags: 'SAR', desc: 'Set Shift Amount Register (SAR) and shift by SAR.' },
    { mnemonic: 'EXTUI ar, at, shift, maskw', category: 'Bitwise', flags: '—', desc: 'Extract unsigned bitfield of width maskw starting at bit shift.' },
    { mnemonic: 'L32I / S32I / L8UI / S8I', category: 'Memory', flags: '—', desc: 'Load/store 32-bit word or 8-bit byte from DRAM or ESP32 MMIO.' },
    { mnemonic: 'LOOP as, end_label', category: 'Zero-Overhead Loop', flags: 'LBEG/LEND/LCOUNT', desc: 'Xtensa hardware zero-overhead loop: repeats block as times with 0 branch cycles.' },
    { mnemonic: 'BEQ / BNE / BLT / BGE / BEQZ / BNEZ', category: 'Branch', flags: '—', desc: 'Compare-and-branch in a single instruction (no condition-code flags).' },
    { mnemonic: 'CALL4 / CALL8 / ENTRY / RETW', category: 'Windowed ABI', flags: 'WINDOWBASE', desc: 'Rotate the 16-register sliding window by 4 or 8 registers on call/return.' },
    { mnemonic: 'RSR / WSR ar, sr', category: 'Special Reg', flags: '—', desc: 'Read or write special register (SAR, LCOUNT, CCOUNT, WINDOWBASE).' },
    { mnemonic: 'NOP / WAITI / BREAK', category: 'System', flags: '—', desc: 'No-op or halt execution.' }
];

export const PRESETS_ESP32: Record<string, { label: string; code: string }> = {
    gpio_pwm_blink: {
        label: 'GPIO Matrix & LEDC PWM Ramp',
        code: `; ESP32 / Xtensa LX6 — GPIO LED Chaser & LEDC PWM Ramp
; GPIO_OUT = 0x3FF44004, LEDC_DUTY = 0x3FF59008
        movi  a2, 0x3FF44004  ; GPIO_OUT MMIO base
        movi  a3, 0x3FF59008  ; LEDC PWM duty register
        movi  a4, 1           ; Active LED bitmask
        movi  a5, 0           ; PWM duty (0..255)
        movi  a6, 8           ; 8 iterations

        loop  a6, LOOP_END    ; Xtensa zero-overhead hardware loop!
        s32i  a4, a2, 0       ; Drive GPIO0..GPIO7 LEDs
        addi  a5, a5, 31      ; Ramp PWM duty
        s32i  a5, a3, 0       ; Update LEDC PWM bar
        slli  a4, a4, 1       ; Shift to next GPIO pin
LOOP_END:
        movi  a4, 0x00FF      ; Light lower 8 GPIOs on finish
        s32i  a4, a2, 0
        break 0, 0`
    },
    zero_overhead_loop: {
        label: 'Zero-Overhead Hardware LOOP',
        code: `; Xtensa LX6 Hardware LOOP — Array Sum in DRAM
; Populates 5 words in DRAM (0x3FFB0000) and sums them
; using ADDX4 scaled indexing and hardware LOOP
        movi  a2, 0x3FFB0000  ; DRAM base address
        movi  a3, 10
        s32i  a3, a2, 0
        movi  a3, 20
        s32i  a3, a2, 4
        movi  a3, 30
        s32i  a3, a2, 8
        movi  a3, 40
        s32i  a3, a2, 12
        movi  a3, 50
        s32i  a3, a2, 16

        movi  a4, 0           ; Sum = 0
        movi  a5, 0           ; Index i = 0
        movi  a6, 5           ; Count = 5
        loop  a6, SUM_END
        addx4 a7, a5, a2      ; a7 = (i * 4) + DRAM_BASE
        l32i  a8, a7, 0       ; Load element[i]
        add   a4, a4, a8      ; Sum += element[i]
        addi  a5, a5, 1       ; i++
SUM_END:
        s32i  a4, a2, 20      ; Store sum (150) at DRAM+20
        break 0, 0`
    },
    windowed_call: {
        label: 'Windowed ABI (CALL4 / ENTRY / RETW)',
        code: `; Xtensa Windowed Register ABI Demo
; CALL4 shifts the register window by +4 so caller a6 -> callee a2!
; Watch WINDOWBASE rotate during the call and restore on RETW.
        movi  a6, 12          ; Arg 0 for callee (becomes callee a2)
        movi  a7, 30          ; Arg 1 for callee (becomes callee a3)
        call4 ADD_AND_DOUBLE  ; Result returned in caller a6
        movi  a2, 0x3FFB0000
        s32i  a6, a2, 0       ; Save result (84) to DRAM[0]
        movi  a3, 0x3FF44004
        s32i  a6, a3, 0       ; Display result on GPIO LEDs
        break 0, 0

ADD_AND_DOUBLE:
        entry a1, 32          ; Rotate window & allocate 32B stack frame
        add   a4, a2, a3      ; a4 = 12 + 30 = 42
        add   a2, a4, a4      ; Return value in callee a2 = 84 (caller a6)
        retw`
    },
    uart_serial: {
        label: 'UART0 Serial Console Output',
        code: `; ESP32 UART0 Serial Monitor Output (0x3FF40000)
; Writes "ESP32 OK!" character-by-character to UART0_TX
        movi  a2, 0x3FF40000  ; UART0_TX register
        movi  a3, 69          ; 'E'
        s8i   a3, a2, 0
        movi  a3, 83          ; 'S'
        s8i   a3, a2, 0
        movi  a3, 80          ; 'P'
        s8i   a3, a2, 0
        movi  a3, 51          ; '3'
        s8i   a3, a2, 0
        movi  a3, 50          ; '2'
        s8i   a3, a2, 0
        movi  a3, 32          ; ' '
        s8i   a3, a2, 0
        movi  a3, 79          ; 'O'
        s8i   a3, a2, 0
        movi  a3, 75          ; 'K'
        s8i   a3, a2, 0
        movi  a3, 33          ; '!'
        s8i   a3, a2, 0
        break 0, 0`
    },
    bitfield_sar: {
        label: 'SAR Shift & EXTUI Bitfield',
        code: `; Xtensa SAR Shift Register & EXTUI Bitfield Extraction
; Packs RGB565 color 0xF81F and extracts Red, Green, Blue channels
        movi  a2, 0xF81F      ; RGB565 Magenta (R=31, G=0, B=31)
        extui a3, a2, 11, 5   ; Extract Red   (bits 15..11) -> 31
        extui a4, a2, 5, 6    ; Extract Green (bits 10..5)  -> 0
        extui a5, a2, 0, 5    ; Extract Blue  (bits 4..0)   -> 31

        ; Shift a3 left by 4 using SAR
        movi  a6, 4
        ssl   a6              ; SAR = 32 - 4 = 28
        sll   a7, a3          ; a7 = a3 << 4 = 496 (0x1F0)
        break 0, 0`
    }
};

const VALID_OPS = new Set([
    'MOVI', 'MOV', 'ADD', 'ADDI', 'ADDX2', 'ADDX4', 'ADDX8', 'SUB', 'SUBX2', 'SUBX4',
    'MULL', 'NEG', 'ABS', 'MIN', 'MAX',
    'AND', 'OR', 'XOR',
    'SLLI', 'SRLI', 'SRAI', 'SSL', 'SSR', 'SLL', 'SRL', 'SRA', 'EXTUI',
    'L32I', 'L16UI', 'L8UI', 'S32I', 'S16I', 'S8I',
    'J', 'JX', 'BEQ', 'BNE', 'BLT', 'BGE', 'BLTU', 'BGEU',
    'BEQZ', 'BNEZ', 'BLTZ', 'BGEZ', 'BEQI', 'BNEI', 'BBSI', 'BBCI',
    'LOOP', 'LOOPNEZ',
    'CALL0', 'CALL4', 'CALL8', 'ENTRY', 'RET', 'RETW',
    'RSR', 'WSR', 'NOP', 'WAITI', 'BREAK'
]);

function parseImm(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim().replace(/^=/, '');
    if (!s) return null;
    const upper = s.toUpperCase();
    if (upper in labels) return labels[upper];
    if (/^-?0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

function parseReg(raw: string): number | null {
    const u = raw.trim().toUpperCase();
    if (u === 'SP') return 1;
    const m = u.match(/^A(\d+)$/);
    if (!m) return null;
    const idx = parseInt(m[1], 10);
    return idx >= 0 && idx <= 15 ? idx : null;
}

export function getLogicalReg(s: Esp32State, idx: number): number {
    return s.physRegs[((s.windowBase * 4) + (idx & 15)) & 63] >>> 0;
}

function setLogicalReg(s: Esp32State, idx: number, val: number) {
    const i = idx & 15;
    s.physRegs[((s.windowBase * 4) + i) & 63] = val >>> 0;
    s.lastChangedReg = i;
}

export function assembleEsp32(source: string): AssembledEsp32 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Esp32Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const rawInsts: { line: number; addr: number; op: string; args: string[]; raw: string; size: number }[] = [];

    let pc = 0x400d0000; // ESP32 IROM flash base

    // Pass 1
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].split('#')[0].trim();
        if (!noComment) continue;

        let rest = noComment;
        const lblMatch = rest.match(/^([A-Za-z_.][A-Za-z0-9_.]*):(.*)$/);
        if (lblMatch) {
            labels[lblMatch[1].toUpperCase()] = pc;
            rest = lblMatch[2].trim();
            if (!rest) continue;
        }

        if (rest.startsWith('.')) continue; // Ignore assembler directives like .text, .global

        const tokMatch = rest.match(/^([A-Za-z][A-Za-z0-9_.]*)(?:\s+(.*))?$/);
        if (!tokMatch) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Syntax error: "${rest}"` });
            continue;
        }

        const op = tokMatch[1].toUpperCase();
        const argStr = (tokMatch[2] || '').trim();
        const args = argStr ? argStr.split(',').map(a => a.trim()).filter(Boolean) : [];

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown Xtensa opcode "${op}"` });
            continue;
        }

        const size = 3; // Standard 24-bit Xtensa instruction width
        rawInsts.push({ line: lineNum, addr: pc, op, args, raw: rest, size });
        pc = (pc + size) >>> 0;
    }

    // Pass 2: validate branch/call/loop targets
    const instructions: Esp32Instruction[] = [];
    const addrToInst: Record<number, Esp32Instruction> = {};

    const labelOps = new Set([
        'J', 'CALL0', 'CALL4', 'CALL8', 'LOOP', 'LOOPNEZ',
        'BEQ', 'BNE', 'BLT', 'BGE', 'BLTU', 'BGEU',
        'BEQZ', 'BNEZ', 'BLTZ', 'BGEZ', 'BEQI', 'BNEI', 'BBSI', 'BBCI'
    ]);

    for (const item of rawInsts) {
        if (labelOps.has(item.op)) {
            const target = item.args[item.args.length - 1] ?? '';
            if (parseImm(target, labels) === null) {
                diagnostics.push({
                    line: item.line,
                    severity: 'error',
                    message: `Undefined branch/loop label "${target}"`
                });
            }
        }
        instructions.push(item);
        addrToInst[item.addr] = item;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        diagnostics,
        startAddr: instructions[0]?.addr ?? 0x400d0000,
        totalBytes: instructions.length * 3
    };
}

export function createInitialEsp32State(program: AssembledEsp32): Esp32State {
    const physRegs = new Uint32Array(64);
    physRegs[1] = ESP32_DRAM_BASE + ESP32_DRAM_SIZE; // Initial SP (a1)
    return {
        physRegs,
        windowBase: 0,
        pc: program.startAddr,
        sar: 0,
        lbeg: 0,
        lend: 0,
        lcount: 0,
        ccount: 0,
        dram: new Uint8Array(ESP32_DRAM_SIZE),
        gpioOut: 0,
        gpioIn: 0,
        ledcDuty: 0,
        uartOutput: '',
        callStack: [],
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedDram: null,
        program
    };
}

export function cloneEsp32State(s: Esp32State): Esp32State {
    return {
        ...s,
        physRegs: new Uint32Array(s.physRegs),
        dram: new Uint8Array(s.dram),
        callStack: s.callStack.map(f => ({ ...f }))
    };
}

function read32(s: Esp32State, addr: number): number {
    const a = addr >>> 0;
    if (a === ESP32_MMIO.GPIO_OUT) return s.gpioOut >>> 0;
    if (a === ESP32_MMIO.GPIO_IN) return s.gpioIn >>> 0;
    if (a === ESP32_MMIO.LEDC_DUTY) return s.ledcDuty >>> 0;
    if (a >= ESP32_DRAM_BASE && a + 3 < ESP32_DRAM_BASE + ESP32_DRAM_SIZE) {
        const off = a - ESP32_DRAM_BASE;
        return (
            s.dram[off] |
            (s.dram[off + 1] << 8) |
            (s.dram[off + 2] << 16) |
            (s.dram[off + 3] << 24)
        ) >>> 0;
    }
    return 0;
}

function write32(s: Esp32State, addr: number, val: number) {
    const a = addr >>> 0;
    const v = val >>> 0;
    if (a === ESP32_MMIO.GPIO_OUT) {
        s.gpioOut = v & 0xffff;
        return;
    }
    if (a === ESP32_MMIO.LEDC_DUTY) {
        s.ledcDuty = v & 0xff;
        return;
    }
    if (a === ESP32_MMIO.UART0_TX) {
        s.uartOutput += String.fromCharCode(v & 0xff);
        return;
    }
    if (a >= ESP32_DRAM_BASE && a + 3 < ESP32_DRAM_BASE + ESP32_DRAM_SIZE) {
        const off = a - ESP32_DRAM_BASE;
        s.dram[off] = v & 0xff;
        s.dram[off + 1] = (v >>> 8) & 0xff;
        s.dram[off + 2] = (v >>> 16) & 0xff;
        s.dram[off + 3] = (v >>> 24) & 0xff;
        s.lastChangedDram = off;
    }
}

function read8(s: Esp32State, addr: number): number {
    const a = addr >>> 0;
    if (a === ESP32_MMIO.GPIO_IN) return s.gpioIn & 0xff;
    if (a === ESP32_MMIO.LEDC_DUTY) return s.ledcDuty & 0xff;
    if (a >= ESP32_DRAM_BASE && a < ESP32_DRAM_BASE + ESP32_DRAM_SIZE) {
        return s.dram[a - ESP32_DRAM_BASE];
    }
    return 0;
}

function write8(s: Esp32State, addr: number, val: number) {
    const a = addr >>> 0;
    const v = val & 0xff;
    if (a === ESP32_MMIO.UART0_TX) {
        s.uartOutput += String.fromCharCode(v);
        return;
    }
    if (a === ESP32_MMIO.GPIO_OUT) {
        s.gpioOut = (s.gpioOut & 0xff00) | v;
        return;
    }
    if (a === ESP32_MMIO.LEDC_DUTY) {
        s.ledcDuty = v;
        return;
    }
    if (a >= ESP32_DRAM_BASE && a < ESP32_DRAM_BASE + ESP32_DRAM_SIZE) {
        const off = a - ESP32_DRAM_BASE;
        s.dram[off] = v;
        s.lastChangedDram = off;
    }
}

export function stepEsp32(prev: Esp32State): Esp32State {
    if (prev.halted) return prev;
    const s = cloneEsp32State(prev);
    s.lastChangedReg = null;
    s.lastChangedDram = null;

    const inst = s.program.addrToInst[s.pc];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.pc + inst.size) >>> 0;
    let targetPc = nextPc;
    let jumped = false;

    const { op, args } = inst;
    const reg = (i: number) => parseReg(args[i] ?? '') ?? 0;
    const rVal = (i: number) => getLogicalReg(s, reg(i));
    const sVal = (i: number) => rVal(i) | 0;
    const imm = (i: number) => parseImm(args[i] ?? '', s.program.labels) ?? 0;

    switch (op) {
        case 'NOP':
            break;
        case 'BREAK':
        case 'WAITI':
            s.halted = true;
            break;

        case 'MOVI':
            setLogicalReg(s, reg(0), imm(1));
            break;
        case 'MOV':
            setLogicalReg(s, reg(0), rVal(1));
            break;

        case 'ADD':
            setLogicalReg(s, reg(0), (rVal(1) + rVal(2)) >>> 0);
            break;
        case 'ADDI':
            setLogicalReg(s, reg(0), (rVal(1) + imm(2)) >>> 0);
            break;
        case 'ADDX2':
            setLogicalReg(s, reg(0), (((rVal(1) << 1) >>> 0) + rVal(2)) >>> 0);
            break;
        case 'ADDX4':
            setLogicalReg(s, reg(0), (((rVal(1) << 2) >>> 0) + rVal(2)) >>> 0);
            break;
        case 'ADDX8':
            setLogicalReg(s, reg(0), (((rVal(1) << 3) >>> 0) + rVal(2)) >>> 0);
            break;
        case 'SUB':
            setLogicalReg(s, reg(0), (rVal(1) - rVal(2)) >>> 0);
            break;
        case 'SUBX2':
            setLogicalReg(s, reg(0), (((rVal(1) << 1) >>> 0) - rVal(2)) >>> 0);
            break;
        case 'SUBX4':
            setLogicalReg(s, reg(0), (((rVal(1) << 2) >>> 0) - rVal(2)) >>> 0);
            break;
        case 'MULL':
            setLogicalReg(s, reg(0), Math.imul(sVal(1), sVal(2)) >>> 0);
            break;
        case 'NEG':
            setLogicalReg(s, reg(0), (-sVal(1)) >>> 0);
            break;
        case 'ABS':
            setLogicalReg(s, reg(0), Math.abs(sVal(1)) >>> 0);
            break;
        case 'MIN':
            setLogicalReg(s, reg(0), Math.min(sVal(1), sVal(2)) >>> 0);
            break;
        case 'MAX':
            setLogicalReg(s, reg(0), Math.max(sVal(1), sVal(2)) >>> 0);
            break;

        case 'AND':
            setLogicalReg(s, reg(0), (rVal(1) & rVal(2)) >>> 0);
            break;
        case 'OR':
            setLogicalReg(s, reg(0), (rVal(1) | rVal(2)) >>> 0);
            break;
        case 'XOR':
            setLogicalReg(s, reg(0), (rVal(1) ^ rVal(2)) >>> 0);
            break;

        case 'SLLI':
            setLogicalReg(s, reg(0), (rVal(1) << (imm(2) & 31)) >>> 0);
            break;
        case 'SRLI':
            setLogicalReg(s, reg(0), (rVal(1) >>> (imm(2) & 31)) >>> 0);
            break;
        case 'SRAI':
            setLogicalReg(s, reg(0), (sVal(1) >> (imm(2) & 31)) >>> 0);
            break;
        case 'SSL':
            s.sar = (32 - (rVal(0) & 31)) & 63;
            break;
        case 'SSR':
            s.sar = rVal(0) & 31;
            break;
        case 'SLL':
            setLogicalReg(s, reg(0), (rVal(1) << ((32 - s.sar) & 31)) >>> 0);
            break;
        case 'SRL':
            setLogicalReg(s, reg(0), (rVal(1) >>> (s.sar & 31)) >>> 0);
            break;
        case 'SRA':
            setLogicalReg(s, reg(0), (sVal(1) >> (s.sar & 31)) >>> 0);
            break;
        case 'EXTUI': {
            const shift = imm(2) & 31;
            const width = Math.max(1, Math.min(16, imm(3)));
            const mask = (1 << width) - 1;
            setLogicalReg(s, reg(0), (rVal(1) >>> shift) & mask);
            break;
        }

        // Memory
        case 'L32I':
            setLogicalReg(s, reg(0), read32(s, (rVal(1) + imm(2)) >>> 0));
            break;
        case 'S32I':
            write32(s, (rVal(1) + imm(2)) >>> 0, rVal(0));
            break;
        case 'L8UI':
            setLogicalReg(s, reg(0), read8(s, (rVal(1) + imm(2)) >>> 0));
            break;
        case 'S8I':
            write8(s, (rVal(1) + imm(2)) >>> 0, rVal(0));
            break;
        case 'L16UI': {
            const addr = (rVal(1) + imm(2)) >>> 0;
            const lo = read8(s, addr);
            const hi = read8(s, addr + 1);
            setLogicalReg(s, reg(0), lo | (hi << 8));
            break;
        }
        case 'S16I': {
            const addr = (rVal(1) + imm(2)) >>> 0;
            const v = rVal(0);
            write8(s, addr, v & 0xff);
            write8(s, addr + 1, (v >>> 8) & 0xff);
            break;
        }

        // Hardware Zero-Overhead Loop
        case 'LOOP':
        case 'LOOPNEZ': {
            const count = rVal(0);
            const endAddr = imm(1) >>> 0;
            if (count === 0) {
                targetPc = endAddr;
                jumped = true;
            } else {
                s.lbeg = nextPc;
                s.lend = endAddr;
                s.lcount = (count - 1) >>> 0;
            }
            break;
        }

        // Branches
        case 'J':
            targetPc = imm(0) >>> 0;
            jumped = true;
            break;
        case 'JX':
            targetPc = rVal(0) >>> 0;
            jumped = true;
            break;
        case 'BEQ':
            if (rVal(0) === rVal(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BNE':
            if (rVal(0) !== rVal(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BLT':
            if (sVal(0) < sVal(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BGE':
            if (sVal(0) >= sVal(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BLTU':
            if (rVal(0) < rVal(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BGEU':
            if (rVal(0) >= rVal(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BEQZ':
            if (rVal(0) === 0) { targetPc = imm(1) >>> 0; jumped = true; }
            break;
        case 'BNEZ':
            if (rVal(0) !== 0) { targetPc = imm(1) >>> 0; jumped = true; }
            break;
        case 'BLTZ':
            if (sVal(0) < 0) { targetPc = imm(1) >>> 0; jumped = true; }
            break;
        case 'BGEZ':
            if (sVal(0) >= 0) { targetPc = imm(1) >>> 0; jumped = true; }
            break;
        case 'BEQI':
            if (sVal(0) === imm(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BNEI':
            if (sVal(0) !== imm(1)) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BBSI':
            if (((rVal(0) >>> (imm(1) & 31)) & 1) === 1) { targetPc = imm(2) >>> 0; jumped = true; }
            break;
        case 'BBCI':
            if (((rVal(0) >>> (imm(1) & 31)) & 1) === 0) { targetPc = imm(2) >>> 0; jumped = true; }
            break;

        // Windowed Calls & Returns
        case 'CALL0': {
            const dest = imm(0) >>> 0;
            setLogicalReg(s, 0, nextPc);
            s.callStack.push({ callerPc: s.pc, targetPc: dest, windowShift: 0, windowBase: s.windowBase, label: args[0] });
            targetPc = dest;
            jumped = true;
            break;
        }
        case 'CALL4':
        case 'CALL8': {
            const shift = op === 'CALL4' ? 1 : 2; // in units of 4 registers
            const dest = imm(0) >>> 0;
            setLogicalReg(s, shift * 4, nextPc);
            s.callStack.push({ callerPc: s.pc, targetPc: dest, windowShift: shift, windowBase: s.windowBase, label: args[0] });
            s.windowBase = (s.windowBase + shift) & 15;
            targetPc = dest;
            jumped = true;
            break;
        }
        case 'ENTRY': {
            const spIdx = reg(0);
            const frameSize = imm(1);
            // Copy caller's SP if uninitialized, then decrement by frameSize
            const prevFrame = s.callStack[s.callStack.length - 1];
            const callerBase = prevFrame ? prevFrame.windowBase : s.windowBase;
            const callerSp = s.physRegs[((callerBase * 4) + 1) & 63];
            setLogicalReg(s, spIdx, (callerSp - frameSize) >>> 0);
            break;
        }
        case 'RET': {
            targetPc = getLogicalReg(s, 0);
            s.callStack.pop();
            jumped = true;
            break;
        }
        case 'RETW': {
            const retAddr = getLogicalReg(s, 0);
            const frame = s.callStack.pop();
            if (frame) {
                s.windowBase = frame.windowBase;
            }
            targetPc = retAddr;
            jumped = true;
            break;
        }

        // Special Registers
        case 'RSR': {
            const sr = (args[1] ?? '').toUpperCase();
            const val = sr === 'SAR' ? s.sar : sr === 'LCOUNT' ? s.lcount : sr === 'CCOUNT' ? s.ccount : sr === 'WINDOWBASE' ? s.windowBase : 0;
            setLogicalReg(s, reg(0), val);
            break;
        }
        case 'WSR': {
            const sr = (args[1] ?? '').toUpperCase();
            const val = rVal(0);
            if (sr === 'SAR') s.sar = val & 63;
            else if (sr === 'LCOUNT') s.lcount = val >>> 0;
            else if (sr === 'CCOUNT') s.ccount = val >>> 0;
            break;
        }
    }

    // Hardware zero-overhead loop check: if we fell through to LEND with LCOUNT > 0
    if (!s.halted && !jumped && s.lend !== 0 && targetPc === s.lend && s.lcount > 0) {
        s.lcount = (s.lcount - 1) >>> 0;
        targetPc = s.lbeg;
    }

    s.pc = targetPc;
    s.cycles += 1;
    s.ccount = (s.ccount + 1) >>> 0;
    return s;
}
