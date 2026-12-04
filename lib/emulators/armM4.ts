export interface ArmM4Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface ArmM4Instruction {
    addr: number;
    line: number;
    op: string;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledArmM4 {
    ok: boolean;
    instructions: ArmM4Instruction[];
    addrToInst: Record<number, ArmM4Instruction>;
    labels: Record<string, number>;
    diagnostics: ArmM4Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface ArmM4Flags {
    N: boolean; // Negative
    Z: boolean; // Zero
    C: boolean; // Carry
    V: boolean; // Overflow
    Q: boolean; // DSP Saturation flag
}

export interface FpscrFlags {
    N: boolean;
    Z: boolean;
    C: boolean;
    V: boolean;
}

export interface ArmM4CallFrame {
    callerPc: number;
    targetPc: number;
    lr: number;
    label: string;
}

export interface ArmM4State {
    regs: Uint32Array;   // R0-R12, SP(13), LR(14), PC(15)
    fpu: Float32Array;   // S0-S31 single-precision FPU registers
    flags: ArmM4Flags;   // APSR N/Z/C/V/Q
    fpscr: FpscrFlags;   // FPSCR N/Z/C/V
    sram: Uint8Array;    // 1KB SRAM at 0x20000000
    gpioaOdr: number;    // STM32 GPIOA_ODR at 0x40020014
    gpioaIdr: number;    // STM32 GPIOA_IDR at 0x40020010
    rccAhb1Enr: number;  // STM32 RCC_AHB1ENR at 0x40023830
    nvicIser0: number;   // NVIC_ISER0 at 0xE000E100
    nvicIspr0: number;   // NVIC_ISPR0 at 0xE000E200
    callStack: ArmM4CallFrame[];
    cycles: number;
    halted: boolean;
    lastInst: ArmM4Instruction | null;
    lastChangedReg: number | null;
    lastChangedFpu: number | null;
    lastChangedSram: number | null;
    program: AssembledArmM4;
}

export const ARM_M4_SRAM_BASE = 0x20000000;
export const ARM_M4_SRAM_SIZE = 1024;
export const STM32_MMIO = {
    GPIOA_IDR: 0x40020010,
    GPIOA_ODR: 0x40020014,
    RCC_AHB1ENR: 0x40023830,
    NVIC_ISER0: 0xe000e100,
    NVIC_ISPR0: 0xe000e200
} as const;

export const ISA_ARM_M4 = [
    { mnemonic: 'MOV / MOVS / MOVW Rd, #imm / Rm', category: 'Core', flags: 'N Z (S)', desc: 'Move immediate or register into Rd.' },
    { mnemonic: 'ADD / SUB / MUL / SDIV / UDIV', category: 'Core', flags: 'N Z C V (S)', desc: '32-bit integer arithmetic including hardware divide.' },
    { mnemonic: 'AND / ORR / EOR / BIC / MVN', category: 'Bitwise', flags: 'N Z (S)', desc: '32-bit bitwise logic operations.' },
    { mnemonic: 'LSL / LSR / ASR / ROR', category: 'Shift', flags: 'N Z C (S)', desc: 'Logical/arithmetic shift and rotate right.' },
    { mnemonic: 'MLA / MLS Rd, Rn, Rm, Ra', category: 'DSP / SIMD', flags: '—', desc: 'Single-cycle Multiply-Accumulate (Ra + Rn*Rm) or Multiply-Subtract.' },
    { mnemonic: 'SADD16 / QADD16 / SSUB16 / UADD8', category: 'DSP / SIMD', flags: '—', desc: 'Dual 16-bit or quad 8-bit parallel SIMD addition/subtraction (QADD16 saturates).' },
    { mnemonic: 'SSAT Rd, #bit, Rn', category: 'DSP / SIMD', flags: 'Q', desc: 'Signed saturate Rn to [-2^(bit-1), 2^(bit-1)-1]; sets APSR Q flag on clamp.' },
    { mnemonic: 'CLZ / RBIT / REV', category: 'DSP / SIMD', flags: '—', desc: 'Count Leading Zeros, Reverse Bits, or Byte-Swap 32-bit word.' },
    { mnemonic: 'VMOV.F32 Sd, #float / Sm / Rn', category: 'FPU (VFPv4-SP)', flags: '—', desc: 'Load float literal, copy S-register, or transfer bits between R and S banks.' },
    { mnemonic: 'VADD / VSUB / VMUL / VDIV.F32', category: 'FPU (VFPv4-SP)', flags: '—', desc: 'Single-precision IEEE-754 floating-point arithmetic.' },
    { mnemonic: 'VFMA.F32 Sd, Sn, Sm', category: 'FPU (VFPv4-SP)', flags: '—', desc: 'Fused Multiply-Accumulate: Sd = Sd + Sn * Sm.' },
    { mnemonic: 'VSQRT / VABS / VNEG.F32', category: 'FPU (VFPv4-SP)', flags: '—', desc: 'Hardware single-precision square root, absolute value, and negate.' },
    { mnemonic: 'VCMP.F32 + VMRS APSR_nzcv, FPSCR', category: 'FPU (VFPv4-SP)', flags: 'FPSCR → APSR', desc: 'Compare floats in FPSCR and copy flags into APSR for Bcc branches.' },
    { mnemonic: 'VCVT.F32.S32 / VCVT.S32.F32', category: 'FPU (VFPv4-SP)', flags: '—', desc: 'Convert between signed 32-bit integer and IEEE-754 float.' },
    { mnemonic: 'LDR / STR / VLDR.F32 / VSTR.F32', category: 'Memory', flags: '—', desc: 'Load/store 32-bit integer or float words to SRAM or STM32 MMIO.' },
    { mnemonic: 'PUSH / POP / B / Bcc / BL / BX', category: 'Branch & Stack', flags: '—', desc: 'Full-descending stack and conditional/subroutine branching.' }
];

export const PRESETS_ARM_M4: Record<string, { label: string; code: string }> = {
    fpu_vector_norm: {
        label: 'FPU 3D Vector Norm (VFMA + VSQRT)',
        code: `; STM32 / ARM Cortex-M4F — Single-Precision FPU (VFPv4-SP)
; Computes ||v|| = sqrt(3.0^2 + 4.0^2 + 12.0^2) = 13.0
        VMOV.F32 S0, #3.0     ; x = 3.0
        VMOV.F32 S1, #4.0     ; y = 4.0
        VMOV.F32 S2, #12.0    ; z = 12.0

        VMUL.F32 S3, S0, S0   ; S3 = x^2 = 9.0
        VFMA.F32 S3, S1, S1   ; S3 += y^2 = 25.0
        VFMA.F32 S3, S2, S2   ; S3 += z^2 = 169.0
        VSQRT.F32 S4, S3      ; S4 = sqrt(169.0) = 13.0

        ; Store float result in SRAM and integer part on GPIOA LEDs
        LDR      R0, =0x20000000
        VSTR.F32 S4, [R0, #0]
        VCVT.S32.F32 S5, S4
        VMOV     R1, S5       ; R1 = 13
        LDR      R2, =0x40020014
        STR      R1, [R2, #0] ; Drive GPIOA_ODR = 13 (0x0D)
        BKPT     #0`
    },
    dsp_fir_mac: {
        label: 'DSP MLA & SSAT Saturating Filter',
        code: `; Cortex-M4 DSP Extensions — MLA Multiply-Accumulate & SSAT
; Computes weighted dot product and clamps to signed 8-bit [-128, 127]
        MOVW R0, #0           ; Accumulator
        MOVW R1, #40          ; Sample 0
        MOVW R2, #2           ; Tap 0
        MLA  R0, R1, R2, R0   ; R0 = 0 + 80 = 80

        MOVW R1, #35          ; Sample 1
        MOVW R2, #3           ; Tap 1
        MLA  R0, R1, R2, R0   ; R0 = 80 + 105 = 185

        SSAT R3, #8, R0       ; Clamp 185 -> +127 (sets APSR Q flag!)
        LDR  R4, =0x20000000
        STR  R0, [R4, #0]     ; Raw MAC result (185)
        STR  R3, [R4, #4]     ; Saturated result (127)
        LDR  R5, =0x40020014
        STR  R3, [R5, #0]     ; Output clamped value on GPIOA LEDs
        BKPT #0`
    },
    simd_sadd16: {
        label: 'SIMD Packed 16-Bit Audio Mix',
        code: `; Cortex-M4 SIMD — Dual 16-bit Parallel Arithmetic
; Packs two stereo 16-bit samples per 32-bit register
        LDR    R0, =0x00100020 ; [Left=16, Right=32]
        LDR    R1, =0x00050008 ; [Left=5,  Right=8]
        SADD16 R2, R0, R1      ; R2 = 0x00150028 [L=21, R=40]

        ; Test saturating QADD16 on near-overflow positive 16-bit lanes
        LDR    R3, =0x7FF07000
        LDR    R4, =0x01001000
        QADD16 R5, R3, R4      ; High lane clamps to 0x7FFF, low -> 0x7FFF

        LDR    R6, =0x20000000
        STR    R2, [R6, #0]
        STR    R5, [R6, #4]
        BKPT   #0`
    },
    fpu_threshold: {
        label: 'FPU Compare (VCMP + VMRS)',
        code: `; Floating-Point Threshold Comparison using VCMP.F32 & VMRS
; Sums 0.5 + 0.75 + 1.25 = 2.5 and compares against threshold 2.0
        VMOV.F32 S0, #0.5
        VMOV.F32 S1, #0.75
        VMOV.F32 S2, #1.25
        VMOV.F32 S3, #2.0      ; Threshold

        VADD.F32 S4, S0, S1    ; 1.25
        VADD.F32 S4, S4, S2    ; 2.50
        VCMP.F32 S4, S3        ; Compare 2.50 vs 2.0 -> FPSCR
        VMRS     APSR_nzcv, FPSCR

        LDR      R4, =0x40020014
        BGT      ABOVE_THRESH
        MOVS     R0, #0x0F
        B        DONE
ABOVE_THRESH:
        MOVS     R0, #0xF0     ; Upper 4 LEDs indicate threshold exceeded
DONE:
        STR      R0, [R4, #0]
        BKPT     #0`
    },
    stm32_rcc_nvic: {
        label: 'STM32 RCC, NVIC & GPIOA Init',
        code: `; STM32F4 Peripheral Init — Enable GPIOA Clock & NVIC IRQ
        LDR  R0, =0x40023830  ; RCC_AHB1ENR
        MOVS R1, #0x01        ; Bit 0 = GPIOAEN
        STR  R1, [R0, #0]

        LDR  R2, =0xE000E100  ; NVIC_ISER0
        MOVS R3, #0x40        ; Enable EXTI0 (IRQ6)
        STR  R3, [R2, #0]

        LDR  R4, =0x40020014  ; GPIOA_ODR
        MOVS R5, #0x55        ; Alternating LED pattern
        STR  R5, [R4, #0]
        CLZ  R6, R5           ; Count leading zeros of 0x55 -> 25
        BKPT #0`
    }
};

const VALID_OPS = new Set([
    'MOV', 'MOVS', 'MOVW', 'ADD', 'ADDS', 'SUB', 'SUBS', 'MUL', 'MULS', 'SDIV', 'UDIV',
    'AND', 'ANDS', 'ORR', 'ORRS', 'EOR', 'EORS', 'BIC', 'BICS', 'MVN', 'MVNS', 'NEG', 'NEGS',
    'LSL', 'LSLS', 'LSR', 'LSRS', 'ASR', 'ASRS', 'ROR', 'RORS',
    'CMP', 'TST',
    'MLA', 'MLS', 'SADD16', 'QADD16', 'SSUB16', 'UADD8', 'SSAT', 'CLZ', 'RBIT', 'REV',
    'VMOV', 'VMOV.F32', 'VADD.F32', 'VSUB.F32', 'VMUL.F32', 'VDIV.F32', 'VFMA.F32',
    'VSQRT.F32', 'VABS.F32', 'VNEG.F32', 'VCMP.F32', 'VMRS', 'VCVT.F32.S32', 'VCVT.S32.F32',
    'LDR', 'LDRB', 'LDRH', 'STR', 'STRB', 'STRH', 'VLDR.F32', 'VSTR.F32',
    'PUSH', 'POP',
    'B', 'BEQ', 'BNE', 'BCS', 'BHS', 'BCC', 'BLO', 'BMI', 'BPL', 'BVS', 'BVC', 'BHI', 'BLS', 'BGE', 'BLT', 'BGT', 'BLE',
    'BL', 'BX', 'NOP', 'BKPT', 'WFI'
]);

function splitArgs(raw: string): string[] {
    const out: string[] = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (ch === '[' || ch === '{') depth++;
        else if (ch === ']' || ch === '}') depth--;
        if (ch === ',' && depth === 0) {
            if (cur.trim()) out.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

function parseCoreReg(raw: string): number | null {
    const u = raw.trim().toUpperCase();
    if (u === 'SP') return 13;
    if (u === 'LR') return 14;
    if (u === 'PC') return 15;
    const m = u.match(/^R(\d+)$/);
    if (!m) return null;
    const idx = parseInt(m[1], 10);
    return idx >= 0 && idx <= 15 ? idx : null;
}

function parseFpuReg(raw: string): number | null {
    const m = raw.trim().toUpperCase().match(/^S(\d+)$/);
    if (!m) return null;
    const idx = parseInt(m[1], 10);
    return idx >= 0 && idx <= 31 ? idx : null;
}

function parseIntLiteral(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim().replace(/^[#=]/, '');
    if (!s) return null;
    const u = s.toUpperCase();
    if (u in labels) return labels[u];
    if (/^-?0[xX][0-9A-Fa-f]+$/.test(s)) return parseInt(s, 16);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

function parseFloatLiteral(raw: string): number | null {
    const s = raw.trim().replace(/^#/, '');
    if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
    const v = parseFloat(s);
    return Number.isNaN(v) ? null : v;
}

export function assembleArmM4(source: string): AssembledArmM4 {
    const lines = source.split(/\r?\n/);
    const diagnostics: ArmM4Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const rawInsts: { line: number; addr: number; op: string; args: string[]; raw: string; size: number }[] = [];

    let pc = 0x08000000;

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].split('@')[0].trim();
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
        const argStr = (tokMatch[2] || '').trim();
        const args = argStr ? splitArgs(argStr) : [];

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown Cortex-M4F opcode "${op}"` });
            continue;
        }

        const size = op.startsWith('V') || ['MLA', 'MLS', 'SADD16', 'QADD16', 'SSUB16', 'UADD8', 'SSAT', 'SDIV', 'UDIV', 'CLZ', 'RBIT', 'REV', 'MOVW'].includes(op) ? 4 : 2;
        rawInsts.push({ line: lineNum, addr: pc, op, args, raw: rest, size });
        pc = (pc + size) >>> 0;
    }

    const instructions: ArmM4Instruction[] = [];
    const addrToInst: Record<number, ArmM4Instruction> = {};
    const branchOps = new Set(['B', 'BEQ', 'BNE', 'BCS', 'BHS', 'BCC', 'BLO', 'BMI', 'BPL', 'BVS', 'BVC', 'BHI', 'BLS', 'BGE', 'BLT', 'BGT', 'BLE', 'BL']);
    let totalBytes = 0;

    for (const item of rawInsts) {
        if (branchOps.has(item.op)) {
            const target = item.args[0] ?? '';
            if (parseIntLiteral(target, labels) === null) {
                diagnostics.push({ line: item.line, severity: 'error', message: `Undefined branch label "${target}"` });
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
        startAddr: instructions[0]?.addr ?? 0x08000000,
        totalBytes
    };
}

export function createInitialArmM4State(program: AssembledArmM4): ArmM4State {
    const regs = new Uint32Array(16);
    regs[13] = ARM_M4_SRAM_BASE + ARM_M4_SRAM_SIZE; // SP
    regs[14] = 0xffffffff; // LR
    regs[15] = program.startAddr; // PC
    return {
        regs,
        fpu: new Float32Array(32),
        flags: { N: false, Z: false, C: false, V: false, Q: false },
        fpscr: { N: false, Z: false, C: false, V: false },
        sram: new Uint8Array(ARM_M4_SRAM_SIZE),
        gpioaOdr: 0,
        gpioaIdr: 0,
        rccAhb1Enr: 0,
        nvicIser0: 0,
        nvicIspr0: 0,
        callStack: [],
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedFpu: null,
        lastChangedSram: null,
        program
    };
}

export function cloneArmM4State(s: ArmM4State): ArmM4State {
    return {
        ...s,
        regs: new Uint32Array(s.regs),
        fpu: new Float32Array(s.fpu),
        flags: { ...s.flags },
        fpscr: { ...s.fpscr },
        sram: new Uint8Array(s.sram),
        callStack: s.callStack.map(f => ({ ...f }))
    };
}

const f32Buf = new ArrayBuffer(4);
const f32View = new Float32Array(f32Buf);
const u32View = new Uint32Array(f32Buf);

export function floatToBits(v: number): number {
    f32View[0] = v;
    return u32View[0] >>> 0;
}

export function bitsToFloat(bits: number): number {
    u32View[0] = bits >>> 0;
    return f32View[0];
}

function readWord(s: ArmM4State, addr: number): number {
    const a = addr >>> 0;
    if (a === STM32_MMIO.GPIOA_ODR) return s.gpioaOdr >>> 0;
    if (a === STM32_MMIO.GPIOA_IDR) return s.gpioaIdr >>> 0;
    if (a === STM32_MMIO.RCC_AHB1ENR) return s.rccAhb1Enr >>> 0;
    if (a === STM32_MMIO.NVIC_ISER0) return s.nvicIser0 >>> 0;
    if (a === STM32_MMIO.NVIC_ISPR0) return s.nvicIspr0 >>> 0;
    if (a >= ARM_M4_SRAM_BASE && a + 3 < ARM_M4_SRAM_BASE + ARM_M4_SRAM_SIZE) {
        const off = a - ARM_M4_SRAM_BASE;
        return (s.sram[off] | (s.sram[off + 1] << 8) | (s.sram[off + 2] << 16) | (s.sram[off + 3] << 24)) >>> 0;
    }
    return 0;
}

function writeWord(s: ArmM4State, addr: number, val: number) {
    const a = addr >>> 0;
    const v = val >>> 0;
    if (a === STM32_MMIO.GPIOA_ODR) { s.gpioaOdr = v & 0xff; return; }
    if (a === STM32_MMIO.RCC_AHB1ENR) { s.rccAhb1Enr = v; return; }
    if (a === STM32_MMIO.NVIC_ISER0) { s.nvicIser0 |= v; return; }
    if (a === STM32_MMIO.NVIC_ISPR0) { s.nvicIspr0 |= v; return; }
    if (a >= ARM_M4_SRAM_BASE && a + 3 < ARM_M4_SRAM_BASE + ARM_M4_SRAM_SIZE) {
        const off = a - ARM_M4_SRAM_BASE;
        s.sram[off] = v & 0xff;
        s.sram[off + 1] = (v >>> 8) & 0xff;
        s.sram[off + 2] = (v >>> 16) & 0xff;
        s.sram[off + 3] = (v >>> 24) & 0xff;
        s.lastChangedSram = off;
    }
}

function parseMemAddr(s: ArmM4State, expr: string): number {
    const inner = expr.trim().replace(/^\[|\]$/g, '');
    const parts = inner.split(',').map(p => p.trim());
    const baseReg = parseCoreReg(parts[0] ?? '') ?? 0;
    let addr = s.regs[baseReg] >>> 0;
    if (parts[1]) {
        const regOff = parseCoreReg(parts[1]);
        if (regOff !== null) addr = (addr + s.regs[regOff]) >>> 0;
        else addr = (addr + (parseIntLiteral(parts[1], s.program.labels) ?? 0)) >>> 0;
    }
    return addr;
}

function evalCond(f: ArmM4Flags, op: string): boolean {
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

export function stepArmM4(prev: ArmM4State): ArmM4State {
    if (prev.halted) return prev;
    const s = cloneArmM4State(prev);
    s.lastChangedReg = null;
    s.lastChangedFpu = null;
    s.lastChangedSram = null;

    const inst = s.program.addrToInst[s.regs[15]];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.regs[15] + inst.size) >>> 0;
    s.regs[15] = nextPc;

    const { op, args } = inst;
    const setNZ = (val: number) => {
        s.flags.N = (val & 0x80000000) !== 0;
        s.flags.Z = (val >>> 0) === 0;
    };
    const setCore = (idx: number, val: number, updateNZ = false) => {
        s.regs[idx] = val >>> 0;
        s.lastChangedReg = idx;
        if (updateNZ) setNZ(val);
    };
    const setFpu = (idx: number, val: number) => {
        s.fpu[idx] = Math.fround(val);
        s.lastChangedFpu = idx;
    };
    const readVal = (expr: string): number => {
        const r = parseCoreReg(expr);
        if (r !== null) return s.regs[r] >>> 0;
        return (parseIntLiteral(expr, s.program.labels) ?? 0) >>> 0;
    };

    const updateFlags = op.endsWith('S') && !['MLS', 'BLS', 'BVS', 'BHS', 'BCS', 'VMRS'].includes(op);

    switch (op) {
        case 'NOP':
            break;
        case 'BKPT':
        case 'WFI':
            s.halted = true;
            break;

        case 'MOV':
        case 'MOVS':
        case 'MOVW': {
            const rd = parseCoreReg(args[0]) ?? 0;
            setCore(rd, readVal(args[1]), op === 'MOVS');
            break;
        }
        case 'ADD':
        case 'ADDS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const rnVal = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const op2 = readVal(args[args.length - 1]);
            const sum = rnVal + op2;
            const res = sum >>> 0;
            setCore(rd, res, false);
            if (updateFlags) {
                setNZ(res);
                s.flags.C = sum > 0xffffffff;
                s.flags.V = (~(rnVal ^ op2) & (rnVal ^ res) & 0x80000000) !== 0;
            }
            break;
        }
        case 'SUB':
        case 'SUBS':
        case 'CMP': {
            const isCmp = op === 'CMP';
            const rd = parseCoreReg(args[0]) ?? 0;
            const rnVal = isCmp ? s.regs[rd] : args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const op2 = readVal(args[args.length - 1]);
            const res = (rnVal - op2) >>> 0;
            if (!isCmp) setCore(rd, res, false);
            if (isCmp || updateFlags) {
                setNZ(res);
                s.flags.C = rnVal >= op2;
                s.flags.V = ((rnVal ^ op2) & (rnVal ^ res) & 0x80000000) !== 0;
            }
            break;
        }
        case 'MUL':
        case 'MULS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const b = readVal(args[args.length - 1]);
            setCore(rd, Math.imul(a | 0, b | 0) >>> 0, updateFlags);
            break;
        }
        case 'SDIV': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = readVal(args[1]) | 0;
            const b = readVal(args[2]) | 0;
            setCore(rd, b === 0 ? 0 : Math.trunc(a / b) >>> 0);
            break;
        }
        case 'UDIV': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = readVal(args[1]) >>> 0;
            const b = readVal(args[2]) >>> 0;
            setCore(rd, b === 0 ? 0 : Math.floor(a / b) >>> 0);
            break;
        }
        case 'AND':
        case 'ANDS':
        case 'TST': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = op === 'TST' ? s.regs[rd] : args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const b = readVal(args[args.length - 1]);
            const res = (a & b) >>> 0;
            if (op !== 'TST') setCore(rd, res, updateFlags);
            else setNZ(res);
            break;
        }
        case 'ORR':
        case 'ORRS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            setCore(rd, (a | readVal(args[args.length - 1])) >>> 0, updateFlags);
            break;
        }
        case 'EOR':
        case 'EORS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            setCore(rd, (a ^ readVal(args[args.length - 1])) >>> 0, updateFlags);
            break;
        }
        case 'BIC':
        case 'BICS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            setCore(rd, (a & ~readVal(args[args.length - 1])) >>> 0, updateFlags);
            break;
        }
        case 'MVN':
        case 'MVNS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            setCore(rd, (~readVal(args[1])) >>> 0, updateFlags);
            break;
        }
        case 'NEG':
        case 'NEGS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            setCore(rd, (-(readVal(args[1]) | 0)) >>> 0, updateFlags);
            break;
        }
        case 'LSL':
        case 'LSLS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const sh = readVal(args[args.length - 1]) & 31;
            setCore(rd, (a << sh) >>> 0, updateFlags);
            break;
        }
        case 'LSR':
        case 'LSRS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const sh = readVal(args[args.length - 1]) & 31;
            setCore(rd, (a >>> sh) >>> 0, updateFlags);
            break;
        }
        case 'ASR':
        case 'ASRS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = (args.length === 3 ? readVal(args[1]) : s.regs[rd]) | 0;
            const sh = readVal(args[args.length - 1]) & 31;
            setCore(rd, (a >> sh) >>> 0, updateFlags);
            break;
        }
        case 'ROR':
        case 'RORS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = args.length === 3 ? readVal(args[1]) : s.regs[rd];
            const sh = readVal(args[args.length - 1]) & 31;
            setCore(rd, sh === 0 ? a : ((a >>> sh) | (a << (32 - sh))) >>> 0, updateFlags);
            break;
        }

        // Cortex-M4 DSP & SIMD
        case 'MLA': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const rn = readVal(args[1]) | 0;
            const rm = readVal(args[2]) | 0;
            const ra = readVal(args[3]) | 0;
            setCore(rd, (Math.imul(rn, rm) + ra) >>> 0);
            break;
        }
        case 'MLS': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const rn = readVal(args[1]) | 0;
            const rm = readVal(args[2]) | 0;
            const ra = readVal(args[3]) | 0;
            setCore(rd, (ra - Math.imul(rn, rm)) >>> 0);
            break;
        }
        case 'SADD16':
        case 'QADD16':
        case 'SSUB16': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = readVal(args[1]);
            const b = readVal(args[2]);
            const aLo = (a << 16) >> 16;
            const aHi = a >> 16;
            const bLo = (b << 16) >> 16;
            const bHi = b >> 16;
            let rLo = op === 'SSUB16' ? aLo - bLo : aLo + bLo;
            let rHi = op === 'SSUB16' ? aHi - bHi : aHi + bHi;
            if (op === 'QADD16') {
                rLo = Math.max(-32768, Math.min(32767, rLo));
                rHi = Math.max(-32768, Math.min(32767, rHi));
            }
            setCore(rd, (((rHi & 0xffff) << 16) | (rLo & 0xffff)) >>> 0);
            break;
        }
        case 'UADD8': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const a = readVal(args[1]);
            const b = readVal(args[2]);
            let out = 0;
            for (let lane = 0; lane < 4; lane++) {
                const shift = lane * 8;
                out |= ((((a >>> shift) & 0xff) + ((b >>> shift) & 0xff)) & 0xff) << shift;
            }
            setCore(rd, out >>> 0);
            break;
        }
        case 'SSAT': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const bits = Math.max(1, Math.min(32, parseIntLiteral(args[1], s.program.labels) ?? 16));
            const val = readVal(args[2]) | 0;
            const max = (1 << (bits - 1)) - 1;
            const min = -(1 << (bits - 1));
            let res = val;
            if (val > max) { res = max; s.flags.Q = true; }
            else if (val < min) { res = min; s.flags.Q = true; }
            setCore(rd, res >>> 0);
            break;
        }
        case 'CLZ': {
            const rd = parseCoreReg(args[0]) ?? 0;
            setCore(rd, Math.clz32(readVal(args[1])));
            break;
        }
        case 'RBIT': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const v = readVal(args[1]);
            let rev = 0;
            for (let b = 0; b < 32; b++) {
                if ((v >>> b) & 1) rev |= (1 << (31 - b));
            }
            setCore(rd, rev >>> 0);
            break;
        }
        case 'REV': {
            const rd = parseCoreReg(args[0]) ?? 0;
            const v = readVal(args[1]);
            const swapped = ((v & 0xff) << 24) | ((v & 0xff00) << 8) | ((v >>> 8) & 0xff00) | ((v >>> 24) & 0xff);
            setCore(rd, swapped >>> 0);
            break;
        }

        // FPU (VFPv4-SP)
        case 'VMOV':
        case 'VMOV.F32': {
            const sd = parseFpuReg(args[0]);
            const rd = parseCoreReg(args[0]);
            if (sd !== null) {
                const sm = parseFpuReg(args[1]);
                const rm = parseCoreReg(args[1]);
                if (sm !== null) setFpu(sd, s.fpu[sm]);
                else if (rm !== null) setFpu(sd, bitsToFloat(s.regs[rm]));
                else {
                    const fl = parseFloatLiteral(args[1]);
                    setFpu(sd, fl ?? 0);
                }
            } else if (rd !== null) {
                const sm = parseFpuReg(args[1]);
                if (sm !== null) setCore(rd, floatToBits(s.fpu[sm]));
            }
            break;
        }
        case 'VADD.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sn = parseFpuReg(args[1]) ?? 0;
            const sm = parseFpuReg(args[2]) ?? 0;
            setFpu(sd, s.fpu[sn] + s.fpu[sm]);
            break;
        }
        case 'VSUB.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sn = parseFpuReg(args[1]) ?? 0;
            const sm = parseFpuReg(args[2]) ?? 0;
            setFpu(sd, s.fpu[sn] - s.fpu[sm]);
            break;
        }
        case 'VMUL.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sn = parseFpuReg(args[1]) ?? 0;
            const sm = parseFpuReg(args[2]) ?? 0;
            setFpu(sd, s.fpu[sn] * s.fpu[sm]);
            break;
        }
        case 'VDIV.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sn = parseFpuReg(args[1]) ?? 0;
            const sm = parseFpuReg(args[2]) ?? 0;
            setFpu(sd, s.fpu[sn] / s.fpu[sm]);
            break;
        }
        case 'VFMA.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sn = parseFpuReg(args[1]) ?? 0;
            const sm = parseFpuReg(args[2]) ?? 0;
            setFpu(sd, s.fpu[sd] + s.fpu[sn] * s.fpu[sm]);
            break;
        }
        case 'VSQRT.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sm = parseFpuReg(args[1]) ?? 0;
            setFpu(sd, Math.sqrt(s.fpu[sm]));
            break;
        }
        case 'VABS.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sm = parseFpuReg(args[1]) ?? 0;
            setFpu(sd, Math.abs(s.fpu[sm]));
            break;
        }
        case 'VNEG.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sm = parseFpuReg(args[1]) ?? 0;
            setFpu(sd, -s.fpu[sm]);
            break;
        }
        case 'VCMP.F32': {
            const sn = parseFpuReg(args[0]) ?? 0;
            const sm = parseFpuReg(args[1]);
            const a = s.fpu[sn];
            const b = sm !== null ? s.fpu[sm] : (parseFloatLiteral(args[1]) ?? 0);
            if (Number.isNaN(a) || Number.isNaN(b)) {
                s.fpscr = { N: false, Z: false, C: true, V: true };
            } else if (a === b) {
                s.fpscr = { N: false, Z: true, C: true, V: false };
            } else if (a < b) {
                s.fpscr = { N: true, Z: false, C: false, V: false };
            } else {
                s.fpscr = { N: false, Z: false, C: true, V: false };
            }
            break;
        }
        case 'VMRS': {
            s.flags.N = s.fpscr.N;
            s.flags.Z = s.fpscr.Z;
            s.flags.C = s.fpscr.C;
            s.flags.V = s.fpscr.V;
            break;
        }
        case 'VCVT.F32.S32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sm = parseFpuReg(args[1]) ?? 0;
            const intVal = floatToBits(s.fpu[sm]) | 0;
            setFpu(sd, intVal);
            break;
        }
        case 'VCVT.S32.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            const sm = parseFpuReg(args[1]) ?? 0;
            const truncated = Math.trunc(s.fpu[sm]) | 0;
            setFpu(sd, bitsToFloat(truncated >>> 0));
            break;
        }

        // Memory
        case 'LDR': {
            const rt = parseCoreReg(args[0]) ?? 0;
            if ((args[1] ?? '').trim().startsWith('=')) {
                setCore(rt, (parseIntLiteral(args[1], s.program.labels) ?? 0) >>> 0);
            } else {
                setCore(rt, readWord(s, parseMemAddr(s, args[1])));
            }
            break;
        }
        case 'LDRB': {
            const rt = parseCoreReg(args[0]) ?? 0;
            const addr = parseMemAddr(s, args[1]);
            if (addr >= ARM_M4_SRAM_BASE && addr < ARM_M4_SRAM_BASE + ARM_M4_SRAM_SIZE) {
                setCore(rt, s.sram[addr - ARM_M4_SRAM_BASE]);
            } else {
                setCore(rt, readWord(s, addr) & 0xff);
            }
            break;
        }
        case 'LDRH': {
            const rt = parseCoreReg(args[0]) ?? 0;
            const addr = parseMemAddr(s, args[1]);
            setCore(rt, readWord(s, addr) & 0xffff);
            break;
        }
        case 'STR': {
            const rt = parseCoreReg(args[0]) ?? 0;
            writeWord(s, parseMemAddr(s, args[1]), s.regs[rt]);
            break;
        }
        case 'STRB': {
            const rt = parseCoreReg(args[0]) ?? 0;
            const addr = parseMemAddr(s, args[1]);
            if (addr >= ARM_M4_SRAM_BASE && addr < ARM_M4_SRAM_BASE + ARM_M4_SRAM_SIZE) {
                const off = addr - ARM_M4_SRAM_BASE;
                s.sram[off] = s.regs[rt] & 0xff;
                s.lastChangedSram = off;
            } else {
                writeWord(s, addr, s.regs[rt] & 0xff);
            }
            break;
        }
        case 'STRH': {
            const rt = parseCoreReg(args[0]) ?? 0;
            writeWord(s, parseMemAddr(s, args[1]), s.regs[rt] & 0xffff);
            break;
        }
        case 'VLDR.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            setFpu(sd, bitsToFloat(readWord(s, parseMemAddr(s, args[1]))));
            break;
        }
        case 'VSTR.F32': {
            const sd = parseFpuReg(args[0]) ?? 0;
            writeWord(s, parseMemAddr(s, args[1]), floatToBits(s.fpu[sd]));
            break;
        }

        // Stack & Branch
        case 'PUSH': {
            const list = args[0].replace(/^\{|\}$/g, '').split(',').map(x => parseCoreReg(x)).filter((x): x is number => x !== null);
            for (let i = list.length - 1; i >= 0; i--) {
                s.regs[13] = (s.regs[13] - 4) >>> 0;
                writeWord(s, s.regs[13], s.regs[list[i]]);
            }
            s.lastChangedReg = 13;
            break;
        }
        case 'POP': {
            const list = args[0].replace(/^\{|\}$/g, '').split(',').map(x => parseCoreReg(x)).filter((x): x is number => x !== null);
            for (const r of list) {
                const v = readWord(s, s.regs[13]);
                s.regs[13] = (s.regs[13] + 4) >>> 0;
                setCore(r, v);
            }
            break;
        }
        case 'BL': {
            const target = (parseIntLiteral(args[0], s.program.labels) ?? nextPc) >>> 0;
            s.regs[14] = nextPc;
            s.callStack.push({ callerPc: inst.addr, targetPc: target, lr: nextPc, label: args[0] });
            s.regs[15] = target;
            break;
        }
        case 'BX': {
            const rm = parseCoreReg(args[0]) ?? 14;
            const dest = s.regs[rm] >>> 0;
            if (dest === 0xffffffff) {
                s.halted = true;
            } else {
                s.regs[15] = dest;
                s.callStack.pop();
            }
            break;
        }
        default: {
            if (op.startsWith('B') && evalCond(s.flags, op)) {
                s.regs[15] = (parseIntLiteral(args[0], s.program.labels) ?? nextPc) >>> 0;
            }
            break;
        }
    }

    s.cycles += 1;
    return s;
}
