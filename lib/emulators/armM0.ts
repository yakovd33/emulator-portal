export interface ArmM0Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface ArmM0Instruction {
    addr: number; // Flash address starting at 0x08000000 (or 0x00000000)
    line: number;
    op: string;
    args: string[];
    raw: string;
    encoding: number; // 16-bit Thumb encoding (simplified/canonical)
}

export interface AssembledArmM0 {
    ok: boolean;
    instructions: ArmM0Instruction[];
    addrToInst: Record<number, ArmM0Instruction>;
    labels: Record<string, number>;
    dataInit: Record<number, number>; // SRAM / data bytes
    diagnostics: ArmM0Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface ApsrFlags {
    N: boolean; // Negative
    Z: boolean; // Zero
    C: boolean; // Carry
    V: boolean; // Overflow
}

export interface SysTickState {
    enabled: boolean;
    load: number; // 24-bit reload value
    val: number;  // 24-bit current counter
    countFlag: boolean;
    ticks: number;
}

export interface CallFrame {
    callerPc: number;
    targetPc: number;
    lr: number;
    label: string;
}

export interface ArmM0State {
    // R0-R12, R13=SP, R14=LR, R15=PC (all 32-bit unsigned)
    regs: Uint32Array;
    flags: ApsrFlags;
    // 1KB SRAM mapped at 0x20000000..0x200003FF
    sram: Uint8Array;
    gpioOut: number; // 8-bit LED output at 0x40000000
    gpioIn: number;  // 8-bit switch input at 0x40000004
    sysTick: SysTickState;
    callStack: CallFrame[];
    cycles: number;
    halted: boolean;
    lastInst: ArmM0Instruction | null;
    lastChangedReg: number | null;
    lastChangedSram: number | null;
    program: AssembledArmM0;
}

export const SRAM_BASE = 0x20000000;
export const SRAM_SIZE = 1024;
export const GPIO_OUT_ADDR = 0x40000000;
export const GPIO_IN_ADDR = 0x40000004;
export const SYSTICK_CTRL_ADDR = 0xe000e010;
export const SYSTICK_LOAD_ADDR = 0xe000e014;
export const SYSTICK_VAL_ADDR = 0xe000e018;

export const ISA_ARM_M0 = [
    { mnemonic: 'MOVS Rd, #imm8 / Rm', category: 'Data Move', flags: 'N Z', desc: 'Move 8-bit immediate or register into Rd and update N/Z flags.' },
    { mnemonic: 'MOV Rd, Rm', category: 'Data Move', flags: '—', desc: 'Move between any low or high registers (R0–R15) without updating flags.' },
    { mnemonic: 'ADDS Rd, Rn, Rm / #imm', category: 'Arithmetic', flags: 'N Z C V', desc: '32-bit addition updating APSR N, Z, C, V condition flags.' },
    { mnemonic: 'SUBS Rd, Rn, Rm / #imm', category: 'Arithmetic', flags: 'N Z C V', desc: '32-bit subtraction updating APSR N, Z, C, V flags.' },
    { mnemonic: 'MULS Rd, Rm, Rd', category: 'Arithmetic', flags: 'N Z', desc: '32-bit hardware multiply (low 32 bits of Rd * Rm).' },
    { mnemonic: 'ANDS / ORRS / EORS / BICS', category: 'Bitwise', flags: 'N Z', desc: 'Bitwise AND, OR, XOR, and Bit Clear (Rd & ~Rm).' },
    { mnemonic: 'MVNS Rd, Rm', category: 'Bitwise', flags: 'N Z', desc: 'Bitwise NOT (~Rm) into Rd.' },
    { mnemonic: 'LSLS / LSRS / ASRS / RORS', category: 'Shift', flags: 'N Z C', desc: 'Logical left/right, arithmetic right, and rotate right shifts.' },
    { mnemonic: 'CMP Rn, Rm / #imm8', category: 'Compare', flags: 'N Z C V', desc: 'Compare Rn - operand and update APSR flags without storing result.' },
    { mnemonic: 'TST Rn, Rm', category: 'Compare', flags: 'N Z', desc: 'Bitwise test Rn & Rm and update N/Z flags.' },
    { mnemonic: 'LDR / LDRB Rt, [Rn, #off]', category: 'Memory', flags: '—', desc: 'Load 32-bit word or 8-bit byte from SRAM, GPIO, or SysTick MMIO.' },
    { mnemonic: 'STR / STRB Rt, [Rn, #off]', category: 'Memory', flags: '—', desc: 'Store 32-bit word or 8-bit byte to SRAM, GPIO, or SysTick MMIO.' },
    { mnemonic: 'LDR Rt, =value', category: 'Memory', flags: '—', desc: 'Pseudo-instruction to load any 32-bit constant or address into Rt.' },
    { mnemonic: 'PUSH / POP {Rlist}', category: 'Stack', flags: '—', desc: 'Push or pop registers (including LR/PC) on full-descending SP stack.' },
    { mnemonic: 'B / Bcc label', category: 'Branch', flags: '—', desc: 'Unconditional or conditional branch (BEQ, BNE, BGT, BLT, BGE, BLE, BCS, BCC, BMI, BPL).' },
    { mnemonic: 'BL label', category: 'Branch', flags: '—', desc: 'Branch with Link: saves return address in LR (R14) and jumps to subroutine.' },
    { mnemonic: 'BX Rm', category: 'Branch', flags: '—', desc: 'Branch and Exchange (typically BX LR to return from subroutine).' },
    { mnemonic: 'BKPT / WFI / NOP', category: 'System', flags: '—', desc: 'Halt execution (BKPT/WFI) or advance one cycle (NOP).' }
];

export const PRESETS_ARM_M0: Record<string, { label: string; code: string }> = {
    gpio_knight_rider: {
        label: 'GPIO LED Chaser (MMIO)',
        code: `; ARM Cortex-M0+ GPIO LED Chaser
; GPIO_OUT is memory-mapped at 0x40000000
      LDR  R4, =0x40000000  ; GPIO output register
      MOVS R0, #1           ; Start with bit 0 LED
      MOVS R1, #8           ; 8 shift iterations

LOOP:
      STR  R0, [R4, #0]     ; Drive LEDs on GPIO_OUT
      LSLS R0, R0, #1       ; Shift LED left
      SUBS R1, R1, #1       ; Decrement counter
      BNE  LOOP             ; Repeat while Z == 0

      MOVS R0, #0xFF        ; All 8 LEDs ON
      STR  R0, [R4, #0]
      BKPT #0               ; Halt CPU`
    },
    fib_subroutine: {
        label: 'Fibonacci (BL / BX LR)',
        code: `; Compute Fibonacci(8) = 21 using BL / BX LR
; Demonstrates Link Register (LR) & Stack trace
      MOVS R0, #8           ; N = 8
      BL   FIB              ; Call FIB(R0), result in R0
      LDR  R4, =0x20000000  ; SRAM base address
      STR  R0, [R4, #0]     ; Store result in SRAM[0]
      LDR  R5, =0x40000000  ; GPIO_OUT
      STR  R0, [R5, #0]     ; Display 21 (0x15) on LEDs
      BKPT #0

FIB:
      PUSH {R1, R2, R3, LR} ; Save callee registers + LR
      MOVS R1, #0           ; a = 0
      MOVS R2, #1           ; b = 1
FIB_LOOP:
      CMP  R0, #0
      BEQ  FIB_DONE
      ADDS R3, R1, R2       ; next = a + b
      MOV  R1, R2           ; a = b
      MOV  R2, R3           ; b = next
      SUBS R0, R0, #1
      B    FIB_LOOP
FIB_DONE:
      MOV  R0, R1           ; Return value in R0
      POP  {R1, R2, R3, PC} ; Restore & return`
    },
    systick_counter: {
        label: 'SysTick Timer Reload',
        code: `; Configure Cortex-M0+ SysTick Timer & poll COUNTFLAG
; SYSTICK_CTRL = 0xE000E010, LOAD = 0xE000E014
      LDR  R4, =0xE000E010  ; SysTick base
      MOVS R0, #5           ; Reload every 5 cycles
      STR  R0, [R4, #4]     ; SYSTICK_LOAD = 5
      MOVS R0, #1           ; Bit 0 = ENABLE
      STR  R0, [R4, #0]     ; Enable SysTick

      LDR  R5, =0x40000000  ; GPIO_OUT
      MOVS R2, #0           ; Pulse counter
      MOVS R3, #4           ; Count 4 SysTick wraps

WAIT_TICK:
      LDR  R1, [R4, #0]     ; Read SYSTICK_CTRL
      LSRS R1, R1, #16      ; Bit 16 is COUNTFLAG
      CMP  R1, #0
      BEQ  WAIT_TICK        ; Wait until wrap

      ADDS R2, R2, #1       ; Increment pulse count
      STR  R2, [R5, #0]     ; Show count on GPIO LEDs
      SUBS R3, R3, #1
      BNE  WAIT_TICK
      BKPT #0`
    },
    sram_array_sum: {
        label: 'SRAM Array Sum (LDR/STR)',
        code: `; Write 5 words into SRAM (0x20000000) and sum them
      LDR  R4, =0x20000000  ; SRAM base pointer
      MOVS R0, #10
      STR  R0, [R4, #0]
      MOVS R0, #20
      STR  R0, [R4, #4]
      MOVS R0, #30
      STR  R0, [R4, #8]
      MOVS R0, #40
      STR  R0, [R4, #12]
      MOVS R0, #50
      STR  R0, [R4, #16]

      MOVS R1, #0           ; Running sum
      MOVS R2, #0           ; Byte offset (0, 4, 8, 12, 16)
SUM_LOOP:
      LDR  R3, [R4, R2]     ; Load word from SRAM[R4 + R2]
      ADDS R1, R1, R3       ; sum += word
      ADDS R2, R2, #4
      CMP  R2, #20
      BLT  SUM_LOOP

      STR  R1, [R4, #20]    ; Store sum (150 = 0x96) at 0x20000014
      LDR  R5, =0x40000000
      STR  R1, [R5, #0]
      BKPT #0`
    },
    nested_calls: {
        label: 'Nested Subroutines (MULS)',
        code: `; Compute sum of squares: 1^2 + 2^2 + 3^2 + 4^2 = 30
      MOVS R0, #4
      BL   SUM_SQ
      LDR  R4, =0x20000000
      STR  R0, [R4, #0]     ; SRAM[0] = 30 (0x1E)
      LDR  R5, =0x40000000
      STR  R0, [R5, #0]     ; LEDs = 0x1E
      BKPT #0

SUM_SQ:
      PUSH {R1, R2, LR}
      MOVS R1, #0           ; accumulator
      MOV  R2, R0           ; i = N
SQ_LOOP:
      CMP  R2, #0
      BEQ  SQ_DONE
      MOV  R0, R2
      BL   SQUARE           ; R0 = R2 * R2
      ADDS R1, R1, R0
      SUBS R2, R2, #1
      B    SQ_LOOP
SQ_DONE:
      MOV  R0, R1
      POP  {R1, R2, PC}

SQUARE:
      MULS R0, R0, R0       ; R0 = R0 * R0
      BX   LR`
    }
};

const VALID_OPS = new Set([
    'MOV', 'MOVS', 'ADD', 'ADDS', 'SUB', 'SUBS', 'MUL', 'MULS',
    'AND', 'ANDS', 'ORR', 'ORRS', 'EOR', 'EORS', 'BIC', 'BICS', 'MVN', 'MVNS',
    'LSL', 'LSLS', 'LSR', 'LSRS', 'ASR', 'ASRS', 'ROR', 'RORS',
    'CMP', 'CMN', 'TST', 'NEG', 'NEGS', 'RSBS',
    'LDR', 'LDRB', 'STR', 'STRB',
    'PUSH', 'POP',
    'B', 'BEQ', 'BNE', 'BCS', 'BHS', 'BCC', 'BLO', 'BMI', 'BPL', 'BVS', 'BVC', 'BHI', 'BLS', 'BGE', 'BLT', 'BGT', 'BLE',
    'BL', 'BX', 'BLX',
    'NOP', 'BKPT', 'WFI', 'SVC'
]);

const BRANCH_OPS = new Set([
    'B', 'BEQ', 'BNE', 'BCS', 'BHS', 'BCC', 'BLO', 'BMI', 'BPL',
    'BVS', 'BVC', 'BHI', 'BLS', 'BGE', 'BLT', 'BGT', 'BLE', 'BL'
]);

function parseReg(token: string): number | null {
    const t = token.trim().toUpperCase();
    if (t === 'SP') return 13;
    if (t === 'LR') return 14;
    if (t === 'PC') return 15;
    const m = /^R(\d+)$/.exec(t);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return n >= 0 && n <= 15 ? n : null;
}

function parseImm(raw: string, labels: Record<string, number>): number | null {
    let s = raw.trim();
    if (s.startsWith('#') || s.startsWith('=')) s = s.slice(1).trim();
    if (s === '') return null;
    if (labels[s.toUpperCase()] !== undefined) return labels[s.toUpperCase()];
    if (/^-?0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16) >>> 0;
    if (/^-?0b[01]+$/i.test(s)) return parseInt(s.replace(/0b/i, ''), 2) >>> 0;
    if (/^-?\d+$/.test(s)) return parseInt(s, 10) >>> 0;
    return null;
}

function splitArmArgs(argStr: string): string[] {
    const args: string[] = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < argStr.length; i++) {
        const ch = argStr[i];
        if (ch === '[' || ch === '{') depth++;
        else if (ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) {
            if (cur.trim()) args.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    if (cur.trim()) args.push(cur.trim());
    return args;
}

function encodeThumbMock(op: string, args: string[]): number {
    // Produce a realistic 16-bit Thumb opcode pattern for the Thumb-2 decoder view
    const r0 = args[0] ? (parseReg(args[0]) ?? 0) & 7 : 0;
    const r1 = args[1] ? (parseReg(args[1]) ?? 0) & 7 : 0;
    if (op === 'MOVS' || op === 'MOV') return (0x2000 | (r0 << 8) | (r1 & 0xff)) & 0xffff;
    if (op === 'ADDS' || op === 'ADD') return (0x1800 | (r1 << 3) | r0) & 0xffff;
    if (op === 'SUBS' || op === 'SUB') return (0x1a00 | (r1 << 3) | r0) & 0xffff;
    if (op === 'MULS' || op === 'MUL') return (0x4340 | (r1 << 3) | r0) & 0xffff;
    if (op === 'CMP') return (0x2800 | (r0 << 8)) & 0xffff;
    if (op === 'LDR' || op === 'LDRB') return (0x6800 | (r1 << 3) | r0) & 0xffff;
    if (op === 'STR' || op === 'STRB') return (0x6000 | (r1 << 3) | r0) & 0xffff;
    if (op === 'PUSH') return 0xb400 | (r0 & 0xff);
    if (op === 'POP') return 0xbc00 | (r0 & 0xff);
    if (op === 'BL') return 0xf000;
    if (op === 'BX') return 0x4700 | ((parseReg(args[0] ?? 'LR') ?? 14) << 3);
    if (op === 'BKPT') return 0xbe00;
    if (op === 'NOP') return 0xbf00;
    if (op.startsWith('B')) return 0xd000;
    return 0x4000 | (r1 << 3) | r0;
}

export function assembleArmM0(source: string): AssembledArmM0 {
    const lines = source.split(/\r?\n/);
    const labels: Record<string, number> = {};
    const diagnostics: ArmM0Diagnostic[] = [];
    const parsed: Array<{ addr: number; line: number; op: string; args: string[]; raw: string }> = [];
    const dataInit: Record<number, number> = {};

    let pc = 0x08000000;
    const startAddr = pc;

    // Pass 1: collect labels & instructions
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const raw = lines[i];
        const noComment = raw.split(/[;@]/)[0].trim();
        if (!noComment) continue;

        let rest = noComment;
        const labelMatch = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(rest);
        if (labelMatch) {
            labels[labelMatch[1].toUpperCase()] = pc;
            rest = labelMatch[2].trim();
            if (!rest) continue;
        }

        // Directives
        if (rest.startsWith('.')) {
            const parts = rest.split(/\s+/);
            const dir = parts[0].toUpperCase();
            if (dir === '.TEXT' || dir === '.GLOBAL' || dir === '.THUMB' || dir === '.SYNTAX' || dir === '.ALIGN') {
                continue;
            }
            if (dir === '.ORG' && parts[1]) {
                const v = parseImm(parts[1], labels);
                if (v !== null) pc = v;
                continue;
            }
        }

        const spaceIdx = rest.search(/\s/);
        const op = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toUpperCase();
        const argStr = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1).trim();

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, message: `Unknown ARM Thumb instruction "${op}"`, severity: 'error' });
            continue;
        }

        const args = argStr ? splitArmArgs(argStr) : [];
        parsed.push({ addr: pc, line: lineNum, op, args, raw });
        pc += op === 'BL' ? 4 : 2;
    }

    // Pass 2: validate operands & branch targets
    const instructions: ArmM0Instruction[] = [];
    const addrToInst: Record<number, ArmM0Instruction> = {};

    for (const item of parsed) {
        if (BRANCH_OPS.has(item.op)) {
            const target = item.args[0];
            if (!target) {
                diagnostics.push({ line: item.line, message: `${item.op} requires a target label`, severity: 'error' });
                continue;
            }
            const resolved = parseImm(target, labels);
            if (resolved === null) {
                diagnostics.push({ line: item.line, message: `Undefined branch target "${target}"`, severity: 'error' });
                continue;
            }
        } else if (item.op === 'PUSH' || item.op === 'POP') {
            if (!item.args[0] || !item.args[0].startsWith('{') || !item.args[0].endsWith('}')) {
                diagnostics.push({ line: item.line, message: `${item.op} expects register list like {R0, R1, LR}`, severity: 'error' });
                continue;
            }
        }

        const inst: ArmM0Instruction = {
            ...item,
            encoding: encodeThumbMock(item.op, item.args)
        };
        instructions.push(inst);
        addrToInst[inst.addr] = inst;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        dataInit,
        diagnostics,
        startAddr: instructions.length > 0 ? instructions[0].addr : startAddr,
        totalBytes: pc - startAddr
    };
}

export function createInitialArmM0State(program: AssembledArmM0): ArmM0State {
    const regs = new Uint32Array(16);
    regs[13] = SRAM_BASE + SRAM_SIZE; // SP = top of 1KB SRAM (0x20000400)
    regs[14] = 0xffffffff;            // LR = reset sentinel
    regs[15] = program.startAddr;     // PC

    const sram = new Uint8Array(SRAM_SIZE);
    for (const [addrStr, val] of Object.entries(program.dataInit)) {
        const off = Number(addrStr) - SRAM_BASE;
        if (off >= 0 && off < SRAM_SIZE) sram[off] = val & 0xff;
    }

    return {
        regs,
        flags: { N: false, Z: false, C: false, V: false },
        sram,
        gpioOut: 0,
        gpioIn: 0,
        sysTick: { enabled: false, load: 0, val: 0, countFlag: false, ticks: 0 },
        callStack: [],
        cycles: 0,
        halted: !program.ok || program.instructions.length === 0,
        lastInst: null,
        lastChangedReg: null,
        lastChangedSram: null,
        program
    };
}

export function cloneArmM0State(s: ArmM0State): ArmM0State {
    return {
        ...s,
        regs: new Uint32Array(s.regs),
        flags: { ...s.flags },
        sram: new Uint8Array(s.sram),
        sysTick: { ...s.sysTick },
        callStack: s.callStack.map(f => ({ ...f }))
    };
}

function setNZ(s: ArmM0State, val: number) {
    const v = val >>> 0;
    s.flags.N = (v & 0x80000000) !== 0;
    s.flags.Z = v === 0;
}

function addWithFlags(a: number, b: number): { res: number; C: boolean; V: boolean } {
    const ua = a >>> 0;
    const ub = b >>> 0;
    const sum = ua + ub;
    const res = sum >>> 0;
    const C = sum > 0xffffffff;
    const sa = a | 0;
    const sb = b | 0;
    const sr = res | 0;
    const V = ((sa >= 0 && sb >= 0 && sr < 0) || (sa < 0 && sb < 0 && sr >= 0));
    return { res, C, V };
}

function subWithFlags(a: number, b: number): { res: number; C: boolean; V: boolean } {
    const ua = a >>> 0;
    const ub = b >>> 0;
    const res = (ua - ub) >>> 0;
    const C = ua >= ub; // ARM borrow is inverted: C=1 means no borrow
    const sa = a | 0;
    const sb = b | 0;
    const sr = res | 0;
    const V = ((sa >= 0 && sb < 0 && sr < 0) || (sa < 0 && sb >= 0 && sr >= 0));
    return { res, C, V };
}

function readMem32(s: ArmM0State, addr: number): number {
    const a = addr >>> 0;
    if (a === GPIO_OUT_ADDR) return s.gpioOut >>> 0;
    if (a === GPIO_IN_ADDR) return s.gpioIn >>> 0;
    if (a === SYSTICK_CTRL_ADDR) {
        const val = (s.sysTick.enabled ? 1 : 0) | (s.sysTick.countFlag ? (1 << 16) : 0);
        s.sysTick.countFlag = false; // Reading CTRL clears COUNTFLAG
        return val >>> 0;
    }
    if (a === SYSTICK_LOAD_ADDR) return s.sysTick.load >>> 0;
    if (a === SYSTICK_VAL_ADDR) return s.sysTick.val >>> 0;

    const off = a - SRAM_BASE;
    if (off >= 0 && off + 3 < SRAM_SIZE) {
        return (
            s.sram[off] |
            (s.sram[off + 1] << 8) |
            (s.sram[off + 2] << 16) |
            (s.sram[off + 3] << 24)
        ) >>> 0;
    }
    return 0;
}

function writeMem32(s: ArmM0State, addr: number, val: number) {
    const a = addr >>> 0;
    const v = val >>> 0;
    if (a === GPIO_OUT_ADDR) {
        s.gpioOut = v & 0xff;
        return;
    }
    if (a === SYSTICK_CTRL_ADDR) {
        s.sysTick.enabled = (v & 1) !== 0;
        if (s.sysTick.enabled && s.sysTick.val === 0) {
            s.sysTick.val = s.sysTick.load;
        }
        return;
    }
    if (a === SYSTICK_LOAD_ADDR) {
        s.sysTick.load = v & 0xffffff;
        s.sysTick.val = s.sysTick.load;
        return;
    }
    if (a === SYSTICK_VAL_ADDR) {
        s.sysTick.val = 0;
        s.sysTick.countFlag = false;
        return;
    }

    const off = a - SRAM_BASE;
    if (off >= 0 && off + 3 < SRAM_SIZE) {
        s.sram[off] = v & 0xff;
        s.sram[off + 1] = (v >>> 8) & 0xff;
        s.sram[off + 2] = (v >>> 16) & 0xff;
        s.sram[off + 3] = (v >>> 24) & 0xff;
        s.lastChangedSram = off;
    }
}

function readMem8(s: ArmM0State, addr: number): number {
    const a = addr >>> 0;
    if (a === GPIO_OUT_ADDR) return s.gpioOut & 0xff;
    if (a === GPIO_IN_ADDR) return s.gpioIn & 0xff;
    const off = a - SRAM_BASE;
    if (off >= 0 && off < SRAM_SIZE) return s.sram[off];
    return 0;
}

function writeMem8(s: ArmM0State, addr: number, val: number) {
    const a = addr >>> 0;
    const v = val & 0xff;
    if (a === GPIO_OUT_ADDR) {
        s.gpioOut = v;
        return;
    }
    const off = a - SRAM_BASE;
    if (off >= 0 && off < SRAM_SIZE) {
        s.sram[off] = v;
        s.lastChangedSram = off;
    }
}

function parseMemAddr(s: ArmM0State, expr: string): number {
    const inner = expr.replace(/^\[/, '').replace(/\]$/, '').trim();
    const parts = inner.split(',').map(p => p.trim());
    const baseReg = parseReg(parts[0]);
    let addr = baseReg !== null ? s.regs[baseReg] : (parseImm(parts[0], s.program.labels) ?? 0);
    if (parts[1]) {
        const idxReg = parseReg(parts[1]);
        const off = idxReg !== null ? s.regs[idxReg] : (parseImm(parts[1], s.program.labels) ?? 0);
        addr = (addr + off) >>> 0;
    }
    return addr;
}

function parseRegList(listExpr: string): number[] {
    const inner = listExpr.replace(/^\{/, '').replace(/\}$/, '').trim();
    const regs: number[] = [];
    for (const part of inner.split(',').map(p => p.trim())) {
        if (part.includes('-')) {
            const [a, b] = part.split('-').map(p => parseReg(p.trim()));
            if (a !== null && b !== null) {
                for (let r = a; r <= b; r++) regs.push(r);
            }
        } else {
            const r = parseReg(part);
            if (r !== null) regs.push(r);
        }
    }
    return regs;
}

function resolveOperand(s: ArmM0State, tok: string): number {
    const r = parseReg(tok);
    if (r !== null) return s.regs[r];
    return parseImm(tok, s.program.labels) ?? 0;
}

function checkCondition(op: string, f: ApsrFlags): boolean {
    switch (op) {
        case 'B': return true;
        case 'BEQ': return f.Z;
        case 'BNE': return !f.Z;
        case 'BCS': case 'BHS': return f.C;
        case 'BCC': case 'BLO': return !f.C;
        case 'BMI': return f.N;
        case 'BPL': return !f.N;
        case 'BVS': return f.V;
        case 'BVC': return !f.V;
        case 'BHI': return f.C && !f.Z;
        case 'BLS': return !f.C || f.Z;
        case 'BGE': return f.N === f.V;
        case 'BLT': return f.N !== f.V;
        case 'BGT': return !f.Z && f.N === f.V;
        case 'BLE': return f.Z || f.N !== f.V;
        default: return false;
    }
}

function tickSysTick(s: ArmM0State, cycles: number) {
    if (!s.sysTick.enabled || s.sysTick.load === 0) return;
    for (let i = 0; i < cycles; i++) {
        if (s.sysTick.val === 0) {
            s.sysTick.val = s.sysTick.load;
        } else {
            s.sysTick.val--;
            if (s.sysTick.val === 0) {
                s.sysTick.countFlag = true;
                s.sysTick.ticks++;
                s.sysTick.val = s.sysTick.load;
            }
        }
    }
}

export function stepArmM0(prev: ArmM0State): ArmM0State {
    if (prev.halted) return prev;
    const s = cloneArmM0State(prev);
    s.lastChangedReg = null;
    s.lastChangedSram = null;

    const inst = s.program.addrToInst[s.regs[15]];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.regs[15] + (inst.op === 'BL' ? 4 : 2)) >>> 0;
    s.regs[15] = nextPc;
    let cycles = 1;

    const { op, args } = inst;
    const setReg = (r: number, val: number) => {
        s.regs[r] = val >>> 0;
        s.lastChangedReg = r;
    };

    switch (op) {
        case 'MOV':
        case 'MOVS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const v = resolveOperand(s, args[1]);
                setReg(rd, v);
                if (op === 'MOVS') setNZ(s, v);
            }
            break;
        }
        case 'ADD':
        case 'ADDS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const { res, C, V } = addWithFlags(a, b);
                setReg(rd, res);
                if (op === 'ADDS') {
                    setNZ(s, res);
                    s.flags.C = C;
                    s.flags.V = V;
                }
            }
            break;
        }
        case 'SUB':
        case 'SUBS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const { res, C, V } = subWithFlags(a, b);
                setReg(rd, res);
                if (op === 'SUBS') {
                    setNZ(s, res);
                    s.flags.C = C;
                    s.flags.V = V;
                }
            }
            break;
        }
        case 'MUL':
        case 'MULS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const res = Math.imul(a, b) >>> 0;
                setReg(rd, res);
                if (op === 'MULS') setNZ(s, res);
            }
            break;
        }
        case 'AND':
        case 'ANDS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const res = (a & b) >>> 0;
                setReg(rd, res);
                if (op === 'ANDS') setNZ(s, res);
            }
            break;
        }
        case 'ORR':
        case 'ORRS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const res = (a | b) >>> 0;
                setReg(rd, res);
                if (op === 'ORRS') setNZ(s, res);
            }
            break;
        }
        case 'EOR':
        case 'EORS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const res = (a ^ b) >>> 0;
                setReg(rd, res);
                if (op === 'EORS') setNZ(s, res);
            }
            break;
        }
        case 'BIC':
        case 'BICS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const b = args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1]);
                const res = (a & ~b) >>> 0;
                setReg(rd, res);
                if (op === 'BICS') setNZ(s, res);
            }
            break;
        }
        case 'MVN':
        case 'MVNS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const res = (~resolveOperand(s, args[1])) >>> 0;
                setReg(rd, res);
                if (op === 'MVNS') setNZ(s, res);
            }
            break;
        }
        case 'NEG':
        case 'NEGS':
        case 'RSBS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const b = resolveOperand(s, args[1]);
                const { res, C, V } = subWithFlags(0, b);
                setReg(rd, res);
                setNZ(s, res);
                s.flags.C = C;
                s.flags.V = V;
            }
            break;
        }
        case 'LSL':
        case 'LSLS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const sh = (args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1])) & 0xff;
                const res = sh >= 32 ? 0 : (a << sh) >>> 0;
                if (op === 'LSLS' && sh > 0) {
                    s.flags.C = sh <= 32 ? ((a >>> (32 - sh)) & 1) === 1 : false;
                }
                setReg(rd, res);
                if (op === 'LSLS') setNZ(s, res);
            }
            break;
        }
        case 'LSR':
        case 'LSRS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const sh = (args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1])) & 0xff;
                const res = sh >= 32 ? 0 : (a >>> sh) >>> 0;
                if (op === 'LSRS' && sh > 0) {
                    s.flags.C = sh <= 32 ? ((a >>> (sh - 1)) & 1) === 1 : false;
                }
                setReg(rd, res);
                if (op === 'LSRS') setNZ(s, res);
            }
            break;
        }
        case 'ASR':
        case 'ASRS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const sh = (args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1])) & 0xff;
                const res = sh >= 32 ? ((a & 0x80000000) ? 0xffffffff : 0) : ((a | 0) >> sh) >>> 0;
                if (op === 'ASRS' && sh > 0) {
                    s.flags.C = (((a | 0) >> Math.min(sh - 1, 31)) & 1) === 1;
                }
                setReg(rd, res);
                if (op === 'ASRS') setNZ(s, res);
            }
            break;
        }
        case 'ROR':
        case 'RORS': {
            const rd = parseReg(args[0]);
            if (rd !== null) {
                const a = args.length >= 3 ? resolveOperand(s, args[1]) : s.regs[rd];
                const sh = (args.length >= 3 ? resolveOperand(s, args[2]) : resolveOperand(s, args[1])) & 31;
                const res = sh === 0 ? a >>> 0 : ((a >>> sh) | (a << (32 - sh))) >>> 0;
                if (op === 'RORS' && sh > 0) s.flags.C = (res & 0x80000000) !== 0;
                setReg(rd, res);
                if (op === 'RORS') setNZ(s, res);
            }
            break;
        }
        case 'CMP': {
            const a = resolveOperand(s, args[0]);
            const b = resolveOperand(s, args[1]);
            const { res, C, V } = subWithFlags(a, b);
            setNZ(s, res);
            s.flags.C = C;
            s.flags.V = V;
            break;
        }
        case 'CMN': {
            const a = resolveOperand(s, args[0]);
            const b = resolveOperand(s, args[1]);
            const { res, C, V } = addWithFlags(a, b);
            setNZ(s, res);
            s.flags.C = C;
            s.flags.V = V;
            break;
        }
        case 'TST': {
            const res = (resolveOperand(s, args[0]) & resolveOperand(s, args[1])) >>> 0;
            setNZ(s, res);
            break;
        }
        case 'LDR': {
            cycles = 2;
            const rt = parseReg(args[0]);
            if (rt !== null) {
                if (args[1].startsWith('=')) {
                    const val = parseImm(args[1], s.program.labels) ?? 0;
                    setReg(rt, val);
                } else {
                    const addr = parseMemAddr(s, args[1]);
                    setReg(rt, readMem32(s, addr));
                }
            }
            break;
        }
        case 'LDRB': {
            cycles = 2;
            const rt = parseReg(args[0]);
            if (rt !== null) {
                const addr = parseMemAddr(s, args[1]);
                setReg(rt, readMem8(s, addr));
            }
            break;
        }
        case 'STR': {
            cycles = 2;
            const rt = parseReg(args[0]);
            if (rt !== null) {
                const addr = parseMemAddr(s, args[1]);
                writeMem32(s, addr, s.regs[rt]);
            }
            break;
        }
        case 'STRB': {
            cycles = 2;
            const rt = parseReg(args[0]);
            if (rt !== null) {
                const addr = parseMemAddr(s, args[1]);
                writeMem8(s, addr, s.regs[rt]);
            }
            break;
        }
        case 'PUSH': {
            const list = parseRegList(args[0]);
            cycles = 1 + list.length;
            for (let i = list.length - 1; i >= 0; i--) {
                s.regs[13] = (s.regs[13] - 4) >>> 0;
                writeMem32(s, s.regs[13], s.regs[list[i]]);
            }
            s.lastChangedReg = 13;
            break;
        }
        case 'POP': {
            const list = parseRegList(args[0]);
            cycles = 1 + list.length;
            for (let i = 0; i < list.length; i++) {
                const val = readMem32(s, s.regs[13]);
                s.regs[13] = (s.regs[13] + 4) >>> 0;
                if (list[i] === 15) {
                    s.regs[15] = val & ~1;
                    if (s.callStack.length > 0) s.callStack.pop();
                } else {
                    setReg(list[i], val);
                }
            }
            break;
        }
        case 'BL': {
            cycles = 4;
            const target = parseImm(args[0], s.program.labels);
            if (target !== null) {
                s.regs[14] = (nextPc | 1) >>> 0; // Thumb bit 0 set in LR
                s.lastChangedReg = 14;
                s.callStack.push({
                    callerPc: inst.addr,
                    targetPc: target,
                    lr: s.regs[14],
                    label: args[0]
                });
                s.regs[15] = target >>> 0;
            }
            break;
        }
        case 'BX':
        case 'BLX': {
            cycles = 3;
            const rm = parseReg(args[0]);
            if (rm !== null) {
                if (op === 'BLX') s.regs[14] = (nextPc | 1) >>> 0;
                const dest = s.regs[rm] & ~1;
                if (s.regs[rm] === 0xffffffff) {
                    s.halted = true;
                } else {
                    s.regs[15] = dest >>> 0;
                    if (rm === 14 && s.callStack.length > 0) s.callStack.pop();
                }
            }
            break;
        }
        case 'NOP':
            break;
        case 'BKPT':
        case 'WFI':
        case 'SVC':
            s.halted = true;
            break;
        default: {
            if (BRANCH_OPS.has(op) && checkCondition(op, s.flags)) {
                cycles = 3;
                const target = parseImm(args[0], s.program.labels);
                if (target !== null) s.regs[15] = target >>> 0;
            }
            break;
        }
    }

    s.cycles += cycles;
    tickSysTick(s, cycles);
    return s;
}
