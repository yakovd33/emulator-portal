export interface MipsDiagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface MipsInstruction {
    addr: number; // Text segment starting at 0x00400000
    line: number;
    op: string;
    args: string[];
    raw: string;
}

export interface AssembledMips {
    ok: boolean;
    instructions: MipsInstruction[];
    addrToInst: Record<number, MipsInstruction>;
    labels: Record<string, number>;
    dataInit: Record<number, number>; // Data segment bytes starting at 0x10010000
    diagnostics: MipsDiagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface MipsPipelineStages {
    IF: string;
    ID: string;
    EX: string;
    MEM: string;
    WB: string;
}

export interface MipsState {
    regs: Uint32Array;     // $0-$31 ($zero..$ra)
    hi: number;            // HI register (multiply/divide)
    lo: number;            // LO register (multiply/divide)
    pc: number;            // Text segment PC (0x00400000+)
    dataMem: Uint8Array;   // 4KB data segment mapped at 0x10010000..0x10010FFF
    stackMem: Uint8Array;  // 1KB stack mapped at 0x7FFFE000..0x7FFFE3FF (SP starts at 0x7FFFE400)
    consoleOut: string;
    branchDelaySlot: boolean;
    pendingBranchTarget: number | null;
    pipeline: MipsPipelineStages;
    cycles: number;
    halted: boolean;
    lastChangedReg: number | null;
    lastChangedMem: number | null;
    program: AssembledMips;
}

export const MIPS_TEXT_BASE = 0x00400000;
export const MIPS_DATA_BASE = 0x10010000;
export const MIPS_DATA_SIZE = 4096;
export const MIPS_STACK_BASE = 0x7fffe000;
export const MIPS_STACK_SIZE = 1024;

export const MIPS_REG_NAMES = [
    '$zero', '$at', '$v0', '$v1', '$a0', '$a1', '$a2', '$a3',
    '$t0', '$t1', '$t2', '$t3', '$t4', '$t5', '$t6', '$t7',
    '$s0', '$s1', '$s2', '$s3', '$s4', '$s5', '$s6', '$s7',
    '$t8', '$t9', '$k0', '$k1', '$gp', '$sp', '$fp', '$ra'
] as const;

export const ISA_MIPS32 = [
    { mnemonic: 'add / addu / sub / subu rd, rs, rt', category: 'R-Type ALU', flags: '—', desc: '32-bit register arithmetic ($zero is hardwired to 0).' },
    { mnemonic: 'addi / addiu rt, rs, imm', category: 'I-Type ALU', flags: '—', desc: 'Add sign-extended 16-bit immediate to rs and store in rt.' },
    { mnemonic: 'mult / div rs, rt & mflo / mfhi rd', category: 'Multiply/Div', flags: 'HI/LO', desc: '32×32→64-bit multiply or 32÷32 divide into HI/LO; move result via MFHI/MFLO.' },
    { mnemonic: 'and / or / xor / nor / andi / ori / xori', category: 'Bitwise', flags: '—', desc: 'Bitwise logical operations.' },
    { mnemonic: 'sll / srl / sra rd, rt, shamt', category: 'Shift', flags: '—', desc: 'Logical left/right and arithmetic right bit shifts.' },
    { mnemonic: 'slt / slti rd, rs, rt/imm', category: 'Compare', flags: '—', desc: 'Set rd = 1 if rs < rt (signed), else 0.' },
    { mnemonic: 'lw / sw / lb / sb rt, off(rs)', category: 'Memory', flags: '—', desc: 'Load/store 32-bit word or 8-bit byte in Data or Stack segment.' },
    { mnemonic: 'li / la / move (pseudo)', category: 'Pseudo', flags: '—', desc: 'Load immediate, load label address, or copy register.' },
    { mnemonic: 'beq / bne / blt / bgt / ble / bge / j / jal / jr', category: 'Branch/Jump', flags: '—', desc: 'Conditional branches, jumps, and subroutine calls ($ra = PC+4).' },
    { mnemonic: 'syscall', category: 'System', flags: '$v0', desc: 'SPIM/MARS syscalls: $v0=1 print int ($a0), 4 print string ($a0), 10 exit, 11 print char ($a0).' }
];

export const PRESETS_MIPS32: Record<string, { label: string; code: string }> = {
    hello_syscall: {
        label: 'Hello MIPS32 (Syscall I/O)',
        code: `; MIPS32 R2000 Hello World & Arithmetic Syscalls
.data
msg:    .asciiz "Hello MIPS32! 42 + 8 = "

.text
main:
        li   $v0, 4          ; syscall 4 = print_string
        la   $a0, msg
        syscall

        li   $t0, 42
        li   $t1, 8
        add  $a0, $t0, $t1   ; $a0 = 50
        li   $v0, 1          ; syscall 1 = print_int
        syscall

        li   $v0, 10         ; syscall 10 = exit
        syscall`
    },
    fib_jal: {
        label: 'Fibonacci via JAL / JR $ra',
        code: `; Compute Fibonacci(10) = 55 using JAL / JR $ra
.data
label:  .asciiz "Fib(10) = "

.text
main:
        li   $a0, 10
        jal  fib             ; returns result in $v0
        move $s0, $v0        ; save 55 in $s0

        li   $v0, 4
        la   $a0, label
        syscall

        move $a0, $s0
        li   $v0, 1
        syscall

        li   $v0, 10
        syscall

fib:
        li   $t0, 0          ; a = 0
        li   $t1, 1          ; b = 1
        move $t2, $a0        ; counter = n
fib_loop:
        beq  $t2, $zero, fib_done
        add  $t3, $t0, $t1   ; next = a + b
        move $t0, $t1
        move $t1, $t3
        addi $t2, $t2, -1
        j    fib_loop
fib_done:
        move $v0, $t0
        jr   $ra`
    },
    mult_div_hilo: {
        label: 'HI / LO Multiply & Divide',
        code: `; Demonstrate MIPS32 HI and LO registers with MULT & DIV
.data
txt1:   .asciiz "123 * 45 = "
txt2:   .asciiz " | 100 / 7 = "
txt3:   .asciiz " rem "

.text
main:
        li   $t0, 123
        li   $t1, 45
        mult $t0, $t1        ; LO = 5535, HI = 0
        mflo $s0             ; $s0 = 5535

        li   $v0, 4
        la   $a0, txt1
        syscall
        move $a0, $s0
        li   $v0, 1
        syscall

        li   $t2, 100
        li   $t3, 7
        div  $t2, $t3        ; LO = 14 (quot), HI = 2 (rem)
        mflo $s1             ; $s1 = 14
        mfhi $s2             ; $s2 = 2

        li   $v0, 4
        la   $a0, txt2
        syscall
        move $a0, $s1
        li   $v0, 1
        syscall

        li   $v0, 4
        la   $a0, txt3
        syscall
        move $a0, $s2
        li   $v0, 1
        syscall

        li   $v0, 10
        syscall`
    },
    data_array_sum: {
        label: 'Data Segment Array Sum (LW/SW)',
        code: `; Sum 5 words from .data segment and store result
.data
arr:    .word 10, 20, 30, 40, 50
result: .word 0

.text
main:
        la   $s0, arr        ; pointer to array
        li   $t0, 5          ; element count
        li   $s1, 0          ; running sum
loop:
        beq  $t0, $zero, done
        lw   $t1, 0($s0)     ; load word
        add  $s1, $s1, $t1   ; sum += word
        addi $s0, $s0, 4     ; advance 4 bytes
        addi $t0, $t0, -1
        j    loop
done:
        la   $s2, result
        sw   $s1, 0($s2)     ; store 150 into result
        move $a0, $s1
        li   $v0, 1
        syscall
        li   $v0, 10
        syscall`
    },
    stack_swap: {
        label: 'Stack Push / Pop ($sp)',
        code: `; Push $t0 & $t1 onto stack ($sp) and pop in reverse
.text
main:
        li   $t0, 111
        li   $t1, 222
        addi $sp, $sp, -8
        sw   $t0, 0($sp)
        sw   $t1, 4($sp)

        lw   $s0, 4($sp)     ; $s0 = 222
        lw   $s1, 0($sp)     ; $s1 = 111
        addi $sp, $sp, 8

        add  $a0, $s0, $s1   ; 333
        li   $v0, 1
        syscall
        li   $v0, 10
        syscall`
    }
};

const VALID_MIPS_OPS = new Set([
    'ADD', 'ADDU', 'SUB', 'SUBU', 'ADDI', 'ADDIU',
    'MULT', 'MULTU', 'MUL', 'DIV', 'DIVU', 'MFHI', 'MFLO', 'MTHI', 'MTLO',
    'AND', 'OR', 'XOR', 'NOR', 'ANDI', 'ORI', 'XORI',
    'SLL', 'SRL', 'SRA', 'SLT', 'SLTU', 'SLTI', 'SLTIU',
    'LW', 'SW', 'LB', 'LBU', 'SB',
    'LI', 'LA', 'LUI', 'MOVE',
    'BEQ', 'BNE', 'BLT', 'BGT', 'BLE', 'BGE', 'BLEZ', 'BGTZ',
    'J', 'JAL', 'JR', 'JALR', 'B',
    'SYSCALL', 'NOP'
]);

const BRANCH_MIPS_OPS = new Set(['BEQ', 'BNE', 'BLT', 'BGT', 'BLE', 'BGE', 'BLEZ', 'BGTZ', 'J', 'JAL', 'B']);

const REG_ALIAS_MAP: Record<string, number> = {
    '$ZERO': 0, '$AT': 1, '$V0': 2, '$V1': 3,
    '$A0': 4, '$A1': 5, '$A2': 6, '$A3': 7,
    '$T0': 8, '$T1': 9, '$T2': 10, '$T3': 11, '$T4': 12, '$T5': 13, '$T6': 14, '$T7': 15,
    '$S0': 16, '$S1': 17, '$S2': 18, '$S3': 19, '$S4': 20, '$S5': 21, '$S6': 22, '$S7': 23,
    '$T8': 24, '$T9': 25, '$K0': 26, '$K1': 27,
    '$GP': 28, '$SP': 29, '$FP': 30, '$RA': 31
};

function parseMipsReg(tok: string): number | null {
    const t = tok.trim().toUpperCase();
    if (REG_ALIAS_MAP[t] !== undefined) return REG_ALIAS_MAP[t];
    const m = /^\$(\d+)$/.exec(t);
    if (m) {
        const n = parseInt(m[1], 10);
        return n >= 0 && n <= 31 ? n : null;
    }
    return null;
}

function parseMipsNum(raw: string, labels: Record<string, number>): number | null {
    const s = raw.trim();
    if (!s) return null;
    if (labels[s.toUpperCase()] !== undefined) return labels[s.toUpperCase()];
    if (/^-?0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

function splitMipsArgs(argStr: string): string[] {
    return argStr.split(',').map(s => s.trim()).filter(Boolean);
}

export function assembleMips32(source: string): AssembledMips {
    const lines = source.split(/\r?\n/);
    const labels: Record<string, number> = {};
    const diagnostics: MipsDiagnostic[] = [];
    const dataInit: Record<number, number> = {};
    const parsed: Array<{ addr: number; line: number; op: string; args: string[]; raw: string }> = [];

    let section: 'text' | 'data' = 'text';
    let textPc = MIPS_TEXT_BASE;
    let dataPc = MIPS_DATA_BASE;

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const raw = lines[i];

        // Strip comments (# or ;) outside quotes
        let inQuotes = false;
        let commentIdx = -1;
        for (let c = 0; c < raw.length; c++) {
            if (raw[c] === '"' && raw[c - 1] !== '\\') inQuotes = !inQuotes;
            else if ((raw[c] === ';' || raw[c] === '#') && !inQuotes) {
                commentIdx = c;
                break;
            }
        }
        let rest = (commentIdx === -1 ? raw : raw.slice(0, commentIdx)).trim();
        if (!rest) continue;

        const labelMatch = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(rest);
        if (labelMatch) {
            labels[labelMatch[1].toUpperCase()] = section === 'data' ? dataPc : textPc;
            rest = labelMatch[2].trim();
            if (!rest) continue;
        }

        const spaceIdx = rest.search(/\s/);
        const head = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toUpperCase();
        const argStr = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1).trim();

        if (head === '.TEXT') { section = 'text'; continue; }
        if (head === '.DATA') { section = 'data'; continue; }
        if (head === '.GLOBL' || head === '.GLOBAL' || head === '.ALIGN') continue;

        if (head === '.ASCIIZ' || head === '.ASCII') {
            const m = /^"(.*)"$/.exec(argStr);
            if (!m) {
                diagnostics.push({ line: lineNum, message: `${head} requires a double-quoted string`, severity: 'error' });
                continue;
            }
            const str = m[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t');
            for (let k = 0; k < str.length; k++) {
                dataInit[dataPc++] = str.charCodeAt(k) & 0xff;
            }
            if (head === '.ASCIIZ') dataInit[dataPc++] = 0;
            while (dataPc % 4 !== 0) dataPc++;
            continue;
        }

        if (head === '.WORD') {
            while (dataPc % 4 !== 0) dataPc++;
            for (const item of splitMipsArgs(argStr)) {
                const v = (parseMipsNum(item, labels) ?? 0) >>> 0;
                dataInit[dataPc++] = v & 0xff;
                dataInit[dataPc++] = (v >>> 8) & 0xff;
                dataInit[dataPc++] = (v >>> 16) & 0xff;
                dataInit[dataPc++] = (v >>> 24) & 0xff;
            }
            continue;
        }

        if (head === '.SPACE') {
            const n = parseMipsNum(argStr, labels) ?? 0;
            for (let k = 0; k < n; k++) dataInit[dataPc++] = 0;
            while (dataPc % 4 !== 0) dataPc++;
            continue;
        }

        if (!VALID_MIPS_OPS.has(head)) {
            diagnostics.push({ line: lineNum, message: `Unknown MIPS32 instruction "${head}"`, severity: 'error' });
            continue;
        }

        const args = argStr ? splitMipsArgs(argStr) : [];
        parsed.push({ addr: textPc, line: lineNum, op: head, args, raw });
        textPc += 4;
    }

    const instructions: MipsInstruction[] = [];
    const addrToInst: Record<number, MipsInstruction> = {};

    for (const item of parsed) {
        if (BRANCH_MIPS_OPS.has(item.op)) {
            const targetIdx = (item.op === 'J' || item.op === 'JAL' || item.op === 'B') ? 0
                : (item.op === 'BLEZ' || item.op === 'BGTZ') ? 1 : 2;
            const target = item.args[targetIdx];
            if (!target || parseMipsNum(target, labels) === null) {
                diagnostics.push({ line: item.line, message: `Undefined branch/jump target "${target ?? ''}"`, severity: 'error' });
                continue;
            }
        }
        instructions.push(item);
        addrToInst[item.addr] = item;
    }

    const startAddr = labels.MAIN ?? (instructions[0]?.addr ?? MIPS_TEXT_BASE);
    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        dataInit,
        diagnostics,
        startAddr,
        totalBytes: instructions.length * 4
    };
}

export function createInitialMipsState(program: AssembledMips, branchDelaySlot = false): MipsState {
    const regs = new Uint32Array(32);
    regs[28] = MIPS_DATA_BASE;
    regs[29] = MIPS_STACK_BASE + MIPS_STACK_SIZE; // $sp
    regs[30] = regs[29];                          // $fp

    const dataMem = new Uint8Array(MIPS_DATA_SIZE);
    for (const [addrStr, byte] of Object.entries(program.dataInit)) {
        const off = Number(addrStr) - MIPS_DATA_BASE;
        if (off >= 0 && off < MIPS_DATA_SIZE) dataMem[off] = byte & 0xff;
    }

    const firstInst = program.addrToInst[program.startAddr];
    return {
        regs,
        hi: 0,
        lo: 0,
        pc: program.startAddr,
        dataMem,
        stackMem: new Uint8Array(MIPS_STACK_SIZE),
        consoleOut: '',
        branchDelaySlot,
        pendingBranchTarget: null,
        pipeline: {
            IF: firstInst ? `${firstInst.op} ${firstInst.args.join(', ')}`.trim() : '—',
            ID: '—',
            EX: '—',
            MEM: '—',
            WB: '—'
        },
        cycles: 0,
        halted: !program.ok || program.instructions.length === 0,
        lastChangedReg: null,
        lastChangedMem: null,
        program
    };
}

export function cloneMipsState(s: MipsState): MipsState {
    return {
        ...s,
        regs: new Uint32Array(s.regs),
        dataMem: new Uint8Array(s.dataMem),
        stackMem: new Uint8Array(s.stackMem),
        pipeline: { ...s.pipeline }
    };
}

function readMem8(s: MipsState, addr: number): number {
    const a = addr >>> 0;
    if (a >= MIPS_DATA_BASE && a < MIPS_DATA_BASE + MIPS_DATA_SIZE) {
        return s.dataMem[a - MIPS_DATA_BASE];
    }
    if (a >= MIPS_STACK_BASE && a < MIPS_STACK_BASE + MIPS_STACK_SIZE) {
        return s.stackMem[a - MIPS_STACK_BASE];
    }
    return 0;
}

function writeMem8(s: MipsState, addr: number, val: number) {
    const a = addr >>> 0;
    if (a >= MIPS_DATA_BASE && a < MIPS_DATA_BASE + MIPS_DATA_SIZE) {
        s.dataMem[a - MIPS_DATA_BASE] = val & 0xff;
        s.lastChangedMem = a;
    } else if (a >= MIPS_STACK_BASE && a < MIPS_STACK_BASE + MIPS_STACK_SIZE) {
        s.stackMem[a - MIPS_STACK_BASE] = val & 0xff;
        s.lastChangedMem = a;
    }
}

function readMem32(s: MipsState, addr: number): number {
    return (
        readMem8(s, addr) |
        (readMem8(s, addr + 1) << 8) |
        (readMem8(s, addr + 2) << 16) |
        (readMem8(s, addr + 3) << 24)
    ) >>> 0;
}

function writeMem32(s: MipsState, addr: number, val: number) {
    writeMem8(s, addr, val & 0xff);
    writeMem8(s, addr + 1, (val >>> 8) & 0xff);
    writeMem8(s, addr + 2, (val >>> 16) & 0xff);
    writeMem8(s, addr + 3, (val >>> 24) & 0xff);
    s.lastChangedMem = addr >>> 0;
}

function parseMemOperand(s: MipsState, expr: string): number {
    const m = /^(-?(?:0x[0-9a-f]+|\d+))?\(([^)]+)\)$/i.exec(expr.trim());
    if (m) {
        const off = m[1] ? parseInt(m[1], m[1].toLowerCase().includes('0x') ? 16 : 10) : 0;
        const base = parseMipsReg(m[2]) ?? 0;
        return (s.regs[base] + off) >>> 0;
    }
    return (parseMipsNum(expr, s.program.labels) ?? 0) >>> 0;
}

export function stepMips32(prev: MipsState): MipsState {
    if (prev.halted) return prev;
    const s = cloneMipsState(prev);
    s.lastChangedReg = null;
    s.lastChangedMem = null;

    const inst = s.program.addrToInst[s.pc];
    if (!inst) {
        s.halted = true;
        return s;
    }

    const instLabel = `${inst.op} ${inst.args.join(', ')}`.trim();
    const fallthroughPc = (s.pc + 4) >>> 0;
    let nextPc = s.pendingBranchTarget !== null ? s.pendingBranchTarget : fallthroughPc;
    s.pendingBranchTarget = null;

    const setReg = (r: number | null, val: number) => {
        if (r === null || r === 0) return; // $zero is always 0
        s.regs[r] = val >>> 0;
        s.lastChangedReg = r;
    };
    const regVal = (tok: string) => {
        const r = parseMipsReg(tok);
        return r !== null ? s.regs[r] : 0;
    };
    const immVal = (tok: string) => parseMipsNum(tok, s.program.labels) ?? 0;

    const scheduleBranch = (target: number) => {
        if (s.branchDelaySlot) {
            s.pendingBranchTarget = target >>> 0;
            nextPc = fallthroughPc;
        } else {
            nextPc = target >>> 0;
        }
    };

    const { op, args } = inst;
    switch (op) {
        case 'ADD': case 'ADDU':
            setReg(parseMipsReg(args[0]), (regVal(args[1]) + regVal(args[2])) >>> 0);
            break;
        case 'SUB': case 'SUBU':
            setReg(parseMipsReg(args[0]), (regVal(args[1]) - regVal(args[2])) >>> 0);
            break;
        case 'ADDI': case 'ADDIU':
            setReg(parseMipsReg(args[0]), (regVal(args[1]) + immVal(args[2])) >>> 0);
            break;
        case 'MUL':
            setReg(parseMipsReg(args[0]), Math.imul(regVal(args[1]), regVal(args[2])) >>> 0);
            break;
        case 'MULT': case 'MULTU': {
            const a = BigInt(op === 'MULT' ? (regVal(args[0]) | 0) : (regVal(args[0]) >>> 0));
            const b = BigInt(op === 'MULT' ? (regVal(args[1]) | 0) : (regVal(args[1]) >>> 0));
            const prod = a * b;
            s.lo = Number(prod & 0xffffffffn) >>> 0;
            s.hi = Number((prod >> 32n) & 0xffffffffn) >>> 0;
            break;
        }
        case 'DIV': case 'DIVU': {
            const divisor = op === 'DIV' ? (regVal(args[1]) | 0) : (regVal(args[1]) >>> 0);
            if (divisor !== 0) {
                const dividend = op === 'DIV' ? (regVal(args[0]) | 0) : (regVal(args[0]) >>> 0);
                s.lo = Math.trunc(dividend / divisor) >>> 0;
                s.hi = (dividend % divisor) >>> 0;
            }
            break;
        }
        case 'MFHI': setReg(parseMipsReg(args[0]), s.hi); break;
        case 'MFLO': setReg(parseMipsReg(args[0]), s.lo); break;
        case 'MTHI': s.hi = regVal(args[0]); break;
        case 'MTLO': s.lo = regVal(args[0]); break;
        case 'AND': setReg(parseMipsReg(args[0]), regVal(args[1]) & regVal(args[2])); break;
        case 'OR': setReg(parseMipsReg(args[0]), regVal(args[1]) | regVal(args[2])); break;
        case 'XOR': setReg(parseMipsReg(args[0]), regVal(args[1]) ^ regVal(args[2])); break;
        case 'NOR': setReg(parseMipsReg(args[0]), ~(regVal(args[1]) | regVal(args[2]))); break;
        case 'ANDI': setReg(parseMipsReg(args[0]), regVal(args[1]) & (immVal(args[2]) & 0xffff)); break;
        case 'ORI': setReg(parseMipsReg(args[0]), regVal(args[1]) | (immVal(args[2]) & 0xffff)); break;
        case 'XORI': setReg(parseMipsReg(args[0]), regVal(args[1]) ^ (immVal(args[2]) & 0xffff)); break;
        case 'SLL': setReg(parseMipsReg(args[0]), regVal(args[1]) << (immVal(args[2]) & 31)); break;
        case 'SRL': setReg(parseMipsReg(args[0]), regVal(args[1]) >>> (immVal(args[2]) & 31)); break;
        case 'SRA': setReg(parseMipsReg(args[0]), (regVal(args[1]) | 0) >> (immVal(args[2]) & 31)); break;
        case 'SLT': setReg(parseMipsReg(args[0]), (regVal(args[1]) | 0) < (regVal(args[2]) | 0) ? 1 : 0); break;
        case 'SLTU': setReg(parseMipsReg(args[0]), (regVal(args[1]) >>> 0) < (regVal(args[2]) >>> 0) ? 1 : 0); break;
        case 'SLTI': setReg(parseMipsReg(args[0]), (regVal(args[1]) | 0) < immVal(args[2]) ? 1 : 0); break;
        case 'SLTIU': setReg(parseMipsReg(args[0]), (regVal(args[1]) >>> 0) < (immVal(args[2]) >>> 0) ? 1 : 0); break;
        case 'LI': case 'LA': setReg(parseMipsReg(args[0]), immVal(args[1]) >>> 0); break;
        case 'LUI': setReg(parseMipsReg(args[0]), (immVal(args[1]) & 0xffff) << 16); break;
        case 'MOVE': setReg(parseMipsReg(args[0]), regVal(args[1])); break;
        case 'LW': setReg(parseMipsReg(args[0]), readMem32(s, parseMemOperand(s, args[1]))); break;
        case 'SW': writeMem32(s, parseMemOperand(s, args[1]), regVal(args[0])); break;
        case 'LB': {
            const b = readMem8(s, parseMemOperand(s, args[1]));
            setReg(parseMipsReg(args[0]), (b >= 0x80 ? b - 0x100 : b) >>> 0);
            break;
        }
        case 'LBU': setReg(parseMipsReg(args[0]), readMem8(s, parseMemOperand(s, args[1]))); break;
        case 'SB': writeMem8(s, parseMemOperand(s, args[1]), regVal(args[0])); break;
        case 'BEQ': if (regVal(args[0]) === regVal(args[1])) scheduleBranch(immVal(args[2])); break;
        case 'BNE': if (regVal(args[0]) !== regVal(args[1])) scheduleBranch(immVal(args[2])); break;
        case 'BLT': if ((regVal(args[0]) | 0) < (regVal(args[1]) | 0)) scheduleBranch(immVal(args[2])); break;
        case 'BGT': if ((regVal(args[0]) | 0) > (regVal(args[1]) | 0)) scheduleBranch(immVal(args[2])); break;
        case 'BLE': if ((regVal(args[0]) | 0) <= (regVal(args[1]) | 0)) scheduleBranch(immVal(args[2])); break;
        case 'BGE': if ((regVal(args[0]) | 0) >= (regVal(args[1]) | 0)) scheduleBranch(immVal(args[2])); break;
        case 'BLEZ': if ((regVal(args[0]) | 0) <= 0) scheduleBranch(immVal(args[1])); break;
        case 'BGTZ': if ((regVal(args[0]) | 0) > 0) scheduleBranch(immVal(args[1])); break;
        case 'J': case 'B': scheduleBranch(immVal(args[0])); break;
        case 'JAL':
            setReg(31, (s.pc + (s.branchDelaySlot ? 8 : 4)) >>> 0);
            scheduleBranch(immVal(args[0]));
            break;
        case 'JR': scheduleBranch(regVal(args[0])); break;
        case 'JALR':
            setReg(31, (s.pc + (s.branchDelaySlot ? 8 : 4)) >>> 0);
            scheduleBranch(regVal(args[0]));
            break;
        case 'SYSCALL': {
            const v0 = s.regs[2] | 0;
            if (v0 === 1) {
                s.consoleOut += String(s.regs[4] | 0);
            } else if (v0 === 4) {
                let addr = s.regs[4] >>> 0;
                let guard = 0;
                let ch = readMem8(s, addr);
                while (ch !== 0 && guard < 1024) {
                    s.consoleOut += String.fromCharCode(ch);
                    addr++;
                    ch = readMem8(s, addr);
                    guard++;
                }
            } else if (v0 === 10) {
                s.halted = true;
            } else if (v0 === 11) {
                s.consoleOut += String.fromCharCode(s.regs[4] & 0xff);
            }
            break;
        }
        case 'NOP':
            break;
    }

    s.regs[0] = 0;
    s.pc = nextPc;
    s.cycles += 1;

    const upcoming = s.program.addrToInst[s.pc];
    s.pipeline = {
        WB: s.pipeline.MEM,
        MEM: s.pipeline.EX,
        EX: s.pipeline.ID,
        ID: instLabel,
        IF: upcoming ? `${upcoming.op} ${upcoming.args.join(', ')}`.trim() : '—'
    };

    return s;
}
