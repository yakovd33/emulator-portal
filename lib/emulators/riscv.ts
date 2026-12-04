export interface DiagnosticRV32 {
    line: number;
    severity: 'error' | 'warning';
    message: string;
}

export interface DecodedInstRV32 {
    address: number;
    line: number;
    source: string;
    mnemonic: string;
    operands: string[];
    rd: number | null;
    rs1: number | null;
    rs2: number | null;
    isLoad: boolean;
}

export interface ListingEntryRV32 {
    address: number;
    line: number;
    source: string;
    kind: 'code' | 'data';
}

export interface AssembleResultRV32 {
    ok: boolean;
    startPC: number;
    memory: Uint8Array;
    instructions: Record<number, DecodedInstRV32>;
    totalCodeBytes: number;
    totalDataBytes: number;
    symbols: Record<string, number>;
    lineToAddr: Record<number, number>;
    addrToLine: Record<number, number>;
    listing: ListingEntryRV32[];
    diagnostics: DiagnosticRV32[];
}

export interface PipelineSlot {
    stage: 'IF' | 'ID' | 'EX' | 'MEM' | 'WB';
    pc: number | null;
    source: string | null;
    rd: number | null;
    rs1: number | null;
    rs2: number | null;
    isLoad: boolean;
}

export interface HazardEvent {
    type: 'EX→EX Forward' | 'MEM→EX Forward' | 'Load-Use Stall';
    reg: string;
    detail: string;
}

export interface CpuStateRV32 {
    regs: Int32Array;     // x0..x31 (x0 always 0)
    memory: Uint8Array;   // 64KB RAM (0x0000..0xFFFF)
    PC: number;
    consoleOutput: string;
    halted: boolean;
    exitCode: number | null;
    cycles: number;
    instructionsExecuted: number;
    stalls: number;
    forwards: number;
    pipeline: PipelineSlot[];
    activeHazards: HazardEvent[];
    lastChangedRegs: number[];
    lastChangedMem: number[];
    runtimeError: string | null;
}

export interface IsaEntryRV32 {
    mnemonic: string;
    syntax: string;
    category: string;
    flags: string;
    cycles: string;
    summary: string;
    example: string;
}

export const ABI_NAMES_RV32 = [
    'zero', 'ra', 'sp', 'gp', 'tp', 't0', 't1', 't2',
    's0', 's1', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5',
    'a6', 'a7', 's2', 's3', 's4', 's5', 's6', 's7',
    's8', 's9', 's10', 's11', 't3', 't4', 't5', 't6'
] as const;

const REG_MAP_RV32: Record<string, number> = { fp: 8 };
for (let i = 0; i < 32; i++) {
    REG_MAP_RV32[`x${i}`] = i;
    REG_MAP_RV32[ABI_NAMES_RV32[i]] = i;
}

export const PRESETS_RV32: Record<string, { label: string; code: string }> = {
    hello_ecall: {
        label: '1) Hello World & Integer ECALL',
        code: [
            '# 1) Print string & sum via RISC-V ECALL (a7=4 string, a7=1 int, a7=10 exit)',
            '.data',
            'msg:    .asciz "Hello from RISC-V RV32I! Sum = "',
            '',
            '.text',
            'main:',
            '        la   a0, msg          # Load address of string',
            '        li   a7, 4            # ECALL 4: print string',
            '        ecall',
            '        addi t0, zero, 15     # t0 = 15',
            '        addi t1, zero, 27     # t1 = 27',
            '        add  a0, t0, t1       # a0 = 42 (triggers EX->EX forwarding)',
            '        li   a7, 1            # ECALL 1: print integer',
            '        ecall',
            '        li   a7, 10           # ECALL 10: exit',
            '        ecall'
        ].join('\n')
    },
    fibonacci: {
        label: '2) Fibonacci Sequence in RAM + Console',
        code: [
            '# 2) Generate first 8 Fibonacci numbers in RAM (fib) and print them',
            '.data',
            'fib:    .space 32             # 8 x 32-bit words',
            '',
            '.text',
            'main:',
            '        la   s0, fib          # Base pointer to fib[]',
            '        li   t0, 0            # F(0) = 0',
            '        li   t1, 1            # F(1) = 1',
            '        li   t2, 8            # Count = 8',
            'loop:',
            '        sw   t0, 0(s0)        # Store F(n) in RAM',
            '        mv   a0, t0',
            '        li   a7, 1            # Print integer',
            '        ecall',
            '        li   a0, 32           # Space char',
            '        li   a7, 11           # Print char',
            '        ecall',
            '        add  t3, t0, t1       # Next = t0 + t1',
            '        mv   t0, t1',
            '        mv   t1, t3',
            '        addi s0, s0, 4        # Advance word pointer',
            '        addi t2, t2, -1',
            '        bnez t2, loop',
            '        li   a7, 10',
            '        ecall'
        ].join('\n')
    },
    bubble_sort: {
        label: '3) Bubble Sort 32-Bit Signed Array in RAM',
        code: [
            '# 3) Sort signed 32-bit array [42, -5, 19, 0, 7] ascending in RAM',
            '.data',
            'arr:    .word 42, -5, 19, 0, 7',
            '',
            '.text',
            'main:',
            '        li   s1, 4            # Outer passes = N - 1',
            'outer:',
            '        la   t0, arr          # Pointer to arr[0]',
            '        mv   t1, s1           # Inner count',
            'inner:',
            '        lw   t2, 0(t0)        # t2 = arr[i]',
            '        lw   t3, 4(t0)        # t3 = arr[i+1]',
            '        ble  t2, t3, noswap   # If arr[i] <= arr[i+1], skip',
            '        sw   t3, 0(t0)        # Swap',
            '        sw   t2, 4(t0)',
            'noswap:',
            '        addi t0, t0, 4',
            '        addi t1, t1, -1',
            '        bnez t1, inner',
            '        addi s1, s1, -1',
            '        bnez s1, outer',
            '        la   t0, arr',
            '        lw   a0, 0(t0)        # Print smallest element (-5)',
            '        li   a7, 1',
            '        ecall',
            '        li   a7, 10',
            '        ecall'
        ].join('\n')
    },
    factorial: {
        label: '4) Recursive Factorial with Stack (jal, sp, ret)',
        code: [
            '# 4) Recursive 6! = 720 using stack frames (sp, ra, a0)',
            '.text',
            'main:',
            '        li   a0, 6            # Compute 6!',
            '        call fact             # Returns 720 in a0',
            '        mv   s0, a0           # Save in s0',
            '        li   a7, 1            # Print 720',
            '        ecall',
            '        li   a7, 10',
            '        ecall',
            '',
            'fact:',
            '        li   t0, 1',
            '        ble  a0, t0, base     # If n <= 1 return 1',
            '        addi sp, sp, -8       # Allocate stack frame',
            '        sw   ra, 4(sp)        # Save return address',
            '        sw   a0, 0(sp)        # Save n',
            '        addi a0, a0, -1       # n - 1',
            '        call fact',
            '        lw   t1, 0(sp)        # Restore n',
            '        lw   ra, 4(sp)        # Restore ra',
            '        addi sp, sp, 8        # Free stack frame',
            '        mul  a0, a0, t1       # n * fact(n-1)',
            '        ret',
            'base:',
            '        li   a0, 1',
            '        ret'
        ].join('\n')
    },
    hazards_demo: {
        label: '5) Pipeline Hazards & Forwarding Demo (LW + ALU)',
        code: [
            '# 5) Watch EX->EX Forwarding and Load-Use Stalls in the 5-Stage Pipeline!',
            '.data',
            'val:    .word 100',
            '',
            '.text',
            'main:',
            '        la   t0, val',
            '        lw   t1, 0(t0)        # Load t1 = 100 from RAM',
            '        addi t2, t1, 5        # Load-Use Hazard on t1 (1 stall cycle!)',
            '        add  t3, t2, t1       # EX->EX Forward on t2',
            '        slli t4, t3, 1        # EX->EX Forward on t3 (t4 = 410)',
            '        mv   a0, t4',
            '        li   a7, 1            # Print 410',
            '        ecall',
            '        li   a7, 10',
            '        ecall'
        ].join('\n')
    }
};

export const ISA_RV32: IsaEntryRV32[] = [
    { mnemonic: 'add / sub', syntax: 'add rd, rs1, rs2', category: 'Arithmetic', flags: 'None (RISC-V)', cycles: '1', summary: 'Add or subtract two 32-bit registers into rd.', example: 'add a0, t0, t1' },
    { mnemonic: 'addi', syntax: 'addi rd, rs1, imm', category: 'Arithmetic', flags: 'None', cycles: '1', summary: 'Add 12-bit signed immediate to rs1 and store in rd.', example: 'addi sp, sp, -8' },
    { mnemonic: 'mul / div / rem', syntax: 'mul|div|rem rd, rs1, rs2', category: 'Arithmetic', flags: 'None', cycles: '1', summary: '32-bit multiply, signed divide, and remainder (RV32M extension).', example: 'mul a0, a0, t1' },
    { mnemonic: 'and / or / xor', syntax: 'and|or|xor rd, rs1, rs2', category: 'Logical', flags: 'None', cycles: '1', summary: 'Bitwise AND, OR, XOR (andi/ori/xori for immediates).', example: 'andi t0, t1, 0xFF' },
    { mnemonic: 'sll / srl / sra', syntax: 'slli|srli|srai rd, rs1, shamt', category: 'Shift', flags: 'None', cycles: '1', summary: 'Logical left/right shift or arithmetic right shift (sign-preserving).', example: 'slli t4, t3, 1' },
    { mnemonic: 'slt / sltu', syntax: 'slt|sltu rd, rs1, rs2', category: 'Compare', flags: 'None', cycles: '1', summary: 'Set rd = 1 if rs1 < rs2 (signed / unsigned), else 0.', example: 'slt t0, a0, a1' },
    { mnemonic: 'lui / auipc', syntax: 'lui rd, imm / auipc rd, imm', category: 'Upper Imm', flags: 'None', cycles: '1', summary: 'Load upper 20-bit immediate (<< 12) or add to PC.', example: 'lui t0, 0x10' },
    { mnemonic: 'lw / lh / lb', syntax: 'lw|lh|lb|lhu|lbu rd, off(rs1)', category: 'Memory', flags: 'None', cycles: '1 (+1 stall)', summary: 'Load 32-bit word, 16-bit halfword, or 8-bit byte from RAM.', example: 'lw t2, 0(t0)' },
    { mnemonic: 'sw / sh / sb', syntax: 'sw|sh|sb rs2, off(rs1)', category: 'Memory', flags: 'None', cycles: '1', summary: 'Store word, halfword, or byte from rs2 into RAM[rs1 + off].', example: 'sw ra, 4(sp)' },
    { mnemonic: 'beq / bne / blt / bge', syntax: 'beq|bne|blt|bge|bltu|bgeu rs1, rs2, lbl', category: 'Branch', flags: 'None', cycles: '1', summary: 'Conditional branch to label on signed/unsigned register comparison.', example: 'ble t2, t3, noswap' },
    { mnemonic: 'jal / jalr', syntax: 'jal rd, lbl / jalr rd, off(rs1)', category: 'Jump', flags: 'None', cycles: '1', summary: 'Jump and link (save PC+4 into rd). Pseudo-ops: j, call, ret.', example: 'call fact ; ret' },
    { mnemonic: 'li / la / mv', syntax: 'li rd, imm / la rd, lbl / mv rd, rs', category: 'Pseudo-Ops', flags: 'None', cycles: '1', summary: 'Load 32-bit immediate, load label address, or copy register.', example: 'la a0, msg' },
    { mnemonic: 'ecall', syntax: 'ecall', category: 'System', flags: 'None', cycles: '1', summary: 'Environment call: a7=1 print int, 4 print str, 11 print char, 34 print hex, 10/93 exit.', example: 'li a7, 1 ; ecall' }
];

const ALL_OPS_RV32 = new Set([
    'add', 'sub', 'sll', 'slt', 'sltu', 'xor', 'srl', 'sra', 'or', 'and',
    'addi', 'slti', 'sltiu', 'xori', 'ori', 'andi', 'slli', 'srli', 'srai',
    'mul', 'div', 'divu', 'rem', 'remu',
    'lui', 'auipc',
    'lb', 'lh', 'lw', 'lbu', 'lhu', 'sb', 'sh', 'sw',
    'beq', 'bne', 'blt', 'bge', 'bltu', 'bgeu', 'jal', 'jalr',
    'ecall', 'ebreak',
    // Pseudo-instructions
    'nop', 'li', 'la', 'mv', 'not', 'neg', 'seqz', 'snez', 'sltz', 'sgtz',
    'beqz', 'bnez', 'blez', 'bgez', 'bltz', 'bgtz', 'bgt', 'ble', 'bgtu', 'bleu',
    'j', 'jr', 'ret', 'call'
]);

const LOAD_OPS = new Set(['lb', 'lh', 'lw', 'lbu', 'lhu']);

function emptyPipeline(): PipelineSlot[] {
    return (['IF', 'ID', 'EX', 'MEM', 'WB'] as const).map(stage => ({
        stage,
        pc: null,
        source: null,
        rd: null,
        rs1: null,
        rs2: null,
        isLoad: false
    }));
}

export function createInitialStateRV32(assembled?: AssembleResultRV32): CpuStateRV32 {
    const regs = new Int32Array(32);
    regs[2] = 0x0000fff0; // sp
    const memory = new Uint8Array(65536);
    if (assembled) memory.set(assembled.memory);
    return {
        regs,
        memory,
        PC: assembled ? assembled.startPC : 0,
        consoleOutput: '',
        halted: false,
        exitCode: null,
        cycles: 0,
        instructionsExecuted: 0,
        stalls: 0,
        forwards: 0,
        pipeline: emptyPipeline(),
        activeHazards: [],
        lastChangedRegs: [],
        lastChangedMem: [],
        runtimeError: null
    };
}

export function cloneStateRV32(s: CpuStateRV32): CpuStateRV32 {
    return {
        ...s,
        regs: new Int32Array(s.regs),
        memory: new Uint8Array(s.memory),
        pipeline: s.pipeline.map(p => ({ ...p })),
        activeHazards: s.activeHazards.map(h => ({ ...h })),
        lastChangedRegs: [...s.lastChangedRegs],
        lastChangedMem: [...s.lastChangedMem]
    };
}

function stripCommentRV32(line: string): string {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inDouble) inSingle = !inSingle;
        else if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if ((ch === '#' || ch === ';') && !inSingle && !inDouble) return line.slice(0, i);
    }
    return line;
}

function splitOperandsRV32(str: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === "'" && !inDouble) { inSingle = !inSingle; cur += ch; }
        else if (ch === '"' && !inSingle) { inDouble = !inDouble; cur += ch; }
        else if (ch === ',' && !inSingle && !inDouble) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

function parseRegRV32(tok: string): number | null {
    const k = tok.trim().toLowerCase();
    return k in REG_MAP_RV32 ? REG_MAP_RV32[k] : null;
}

function parseImmRV32(tok: string, symbols: Record<string, number>): number | null {
    const raw = tok.trim();
    if (!raw) return null;
    if (raw in symbols) return symbols[raw];
    if (raw.length === 3 && raw[0] === "'" && raw[2] === "'") return raw.charCodeAt(1);
    if (/^[+-]?0[xX][0-9a-fA-F]+$/.test(raw)) return parseInt(raw, 16);
    if (/^[+-]?0[bB][01]+$/.test(raw)) return parseInt(raw.replace(/^([+-]?)0[bB]/, '$1'), 2);
    if (/^[+-]?\d+$/.test(raw)) return parseInt(raw, 10);
    return null;
}

function parseMemOperandRV32(tok: string, symbols: Record<string, number>): { offset: number; rs1: number } | null {
    const m = tok.trim().match(/^(.+?)\(([^)]+)\)$/);
    if (!m) return null;
    const off = parseImmRV32(m[1], symbols);
    const rs1 = parseRegRV32(m[2]);
    if (off === null || rs1 === null) return null;
    return { offset: off, rs1 };
}

function extractRegUsage(mn: string, ops: string[]): { rd: number | null; rs1: number | null; rs2: number | null } {
    const r = (i: number) => (ops[i] ? parseRegRV32(ops[i]) : null);
    const memReg = (i: number) => {
        const m = (ops[i] ?? '').match(/\(([^)]+)\)/);
        return m ? parseRegRV32(m[1]) : null;
    };
    if (['add', 'sub', 'sll', 'slt', 'sltu', 'xor', 'srl', 'sra', 'or', 'and', 'mul', 'div', 'divu', 'rem', 'remu'].includes(mn)) {
        return { rd: r(0), rs1: r(1), rs2: r(2) };
    }
    if (['addi', 'slti', 'sltiu', 'xori', 'ori', 'andi', 'slli', 'srli', 'srai'].includes(mn)) {
        return { rd: r(0), rs1: r(1), rs2: null };
    }
    if (['mv', 'not', 'neg', 'seqz', 'snez', 'sltz', 'sgtz'].includes(mn)) {
        return { rd: r(0), rs1: r(1), rs2: null };
    }
    if (['li', 'la', 'lui', 'auipc'].includes(mn)) {
        return { rd: r(0), rs1: null, rs2: null };
    }
    if (LOAD_OPS.has(mn)) {
        return { rd: r(0), rs1: memReg(1), rs2: null };
    }
    if (['sb', 'sh', 'sw'].includes(mn)) {
        return { rd: null, rs1: memReg(1), rs2: r(0) };
    }
    if (['beq', 'bne', 'blt', 'bge', 'bltu', 'bgeu', 'bgt', 'ble', 'bgtu', 'bleu'].includes(mn)) {
        return { rd: null, rs1: r(0), rs2: r(1) };
    }
    if (['beqz', 'bnez', 'blez', 'bgez', 'bltz', 'bgtz', 'jr'].includes(mn)) {
        return { rd: null, rs1: r(0), rs2: null };
    }
    if (mn === 'call') return { rd: 1, rs1: null, rs2: null };
    if (mn === 'ret') return { rd: null, rs1: 1, rs2: null };
    if (mn === 'jal') return { rd: ops.length === 2 ? r(0) : 1, rs1: null, rs2: null };
    if (mn === 'jalr') return { rd: r(0), rs1: ops.length >= 2 ? (memReg(1) ?? r(1)) : null, rs2: null };
    return { rd: null, rs1: null, rs2: null };
}

function unescapeString(s: string): string {
    return s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r').replace(/\\0/g, '\0').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

export function assembleRV32(source: string): AssembleResultRV32 {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const diagnostics: DiagnosticRV32[] = [];
    const symbols: Record<string, number> = {};
    const memory = new Uint8Array(65536);
    const instructions: Record<number, DecodedInstRV32> = {};
    const lineToAddr: Record<number, number> = {};
    const addrToLine: Record<number, number> = {};
    const listing: ListingEntryRV32[] = [];

    interface ParsedItem {
        lineNum: number;
        raw: string;
        section: 'text' | 'data';
        label: string | null;
        mnemonic: string | null;
        operands: string[];
    }

    const items: ParsedItem[] = [];
    let section: 'text' | 'data' = 'text';

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const clean = stripCommentRV32(lines[i]).trim();
        if (!clean) continue;

        let rest = clean;
        let label: string | null = null;
        const colon = rest.indexOf(':');
        if (colon !== -1) {
            const cand = rest.slice(0, colon).trim();
            if (/^[A-Za-z_.][A-Za-z0-9_.]*$/.test(cand)) {
                label = cand;
                rest = rest.slice(colon + 1).trim();
            }
        }

        if (!rest) {
            items.push({ lineNum, raw: lines[i], section, label, mnemonic: null, operands: [] });
            continue;
        }

        const sp = rest.search(/\s/);
        const mn = (sp === -1 ? rest : rest.slice(0, sp)).toLowerCase();
        const opStr = sp === -1 ? '' : rest.slice(sp + 1).trim();

        if (mn === '.text') { section = 'text'; continue; }
        if (mn === '.data') { section = 'data'; continue; }
        if (mn === '.globl' || mn === '.global' || mn === '.align') continue;

        const operands = opStr ? splitOperandsRV32(opStr) : [];
        items.push({ lineNum, raw: lines[i], section, label, mnemonic: mn, operands });
    }

    // Pass 1: assign addresses
    let textPC = 0x0000;
    let dataPC = 0x1000;
    let startPC: number | null = null;

    for (const item of items) {
        if (item.mnemonic === '.equ') {
            if (item.operands.length !== 2) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: '.equ requires symbol and value.' });
            } else {
                const v = parseImmRV32(item.operands[1], symbols);
                if (v === null) diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid .equ value "${item.operands[1]}".` });
                else symbols[item.operands[0]] = v;
            }
            continue;
        }

        if (item.label) {
            if (item.label in symbols) {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Duplicate label "${item.label}".` });
            } else {
                symbols[item.label] = item.section === 'text' ? textPC : dataPC;
            }
        }
        if (!item.mnemonic) continue;

        if (item.section === 'data' || item.mnemonic.startsWith('.')) {
            if (item.mnemonic === '.word') dataPC += item.operands.length * 4;
            else if (item.mnemonic === '.half') dataPC += item.operands.length * 2;
            else if (item.mnemonic === '.byte') dataPC += item.operands.length;
            else if (item.mnemonic === '.space' || item.mnemonic === '.zero') {
                const n = parseImmRV32(item.operands[0] ?? '', symbols);
                if (n === null || n < 0) diagnostics.push({ line: item.lineNum, severity: 'error', message: `Invalid ${item.mnemonic} size.` });
                else dataPC += n;
            } else if (item.mnemonic === '.asciz' || item.mnemonic === '.string' || item.mnemonic === '.ascii') {
                const rawStr = item.operands[0] ?? '';
                if (!rawStr.startsWith('"') || !rawStr.endsWith('"')) {
                    diagnostics.push({ line: item.lineNum, severity: 'error', message: `${item.mnemonic} requires a double-quoted string.` });
                } else {
                    const str = unescapeString(rawStr.slice(1, -1));
                    dataPC += str.length + (item.mnemonic === '.ascii' ? 0 : 1);
                }
            } else {
                diagnostics.push({ line: item.lineNum, severity: 'error', message: `Unknown directive "${item.mnemonic}".` });
            }
            continue;
        }

        if (!ALL_OPS_RV32.has(item.mnemonic)) {
            diagnostics.push({ line: item.lineNum, severity: 'error', message: `Unknown RISC-V instruction "${item.mnemonic}".` });
            continue;
        }

        if (startPC === null) startPC = textPC;
        textPC += 4;
    }

    if ('main' in symbols) startPC = symbols.main;

    // Pass 2: emit data & decoded instructions
    textPC = 0x0000;
    dataPC = 0x1000;
    let totalCodeBytes = 0;
    let totalDataBytes = 0;

    for (const item of items) {
        if (!item.mnemonic || item.mnemonic === '.equ') continue;

        if (item.section === 'data' || item.mnemonic.startsWith('.')) {
            const start = dataPC;
            if (item.mnemonic === '.word') {
                for (const op of item.operands) {
                    const v = parseImmRV32(op, symbols) ?? 0;
                    memory[dataPC] = v & 0xff;
                    memory[dataPC + 1] = (v >> 8) & 0xff;
                    memory[dataPC + 2] = (v >> 16) & 0xff;
                    memory[dataPC + 3] = (v >> 24) & 0xff;
                    dataPC += 4;
                }
            } else if (item.mnemonic === '.half') {
                for (const op of item.operands) {
                    const v = parseImmRV32(op, symbols) ?? 0;
                    memory[dataPC] = v & 0xff;
                    memory[dataPC + 1] = (v >> 8) & 0xff;
                    dataPC += 2;
                }
            } else if (item.mnemonic === '.byte') {
                for (const op of item.operands) {
                    const v = parseImmRV32(op, symbols) ?? 0;
                    memory[dataPC++] = v & 0xff;
                }
            } else if (item.mnemonic === '.space' || item.mnemonic === '.zero') {
                const n = parseImmRV32(item.operands[0] ?? '', symbols) ?? 0;
                dataPC += Math.max(0, n);
            } else if (item.mnemonic === '.asciz' || item.mnemonic === '.string' || item.mnemonic === '.ascii') {
                const rawStr = item.operands[0] ?? '';
                if (rawStr.startsWith('"') && rawStr.endsWith('"')) {
                    const str = unescapeString(rawStr.slice(1, -1));
                    for (let k = 0; k < str.length; k++) memory[dataPC++] = str.charCodeAt(k) & 0xff;
                    if (item.mnemonic !== '.ascii') memory[dataPC++] = 0;
                }
            }
            listing.push({ address: start, line: item.lineNum, source: item.raw.trim(), kind: 'data' });
            totalDataBytes += dataPC - start;
            continue;
        }

        if (!ALL_OPS_RV32.has(item.mnemonic)) continue;

        const usage = extractRegUsage(item.mnemonic, item.operands);
        instructions[textPC] = {
            address: textPC,
            line: item.lineNum,
            source: item.raw.trim(),
            mnemonic: item.mnemonic,
            operands: item.operands,
            rd: usage.rd,
            rs1: usage.rs1,
            rs2: usage.rs2,
            isLoad: LOAD_OPS.has(item.mnemonic)
        };
        lineToAddr[item.lineNum] = textPC;
        addrToLine[textPC] = item.lineNum;
        listing.push({ address: textPC, line: item.lineNum, source: item.raw.trim(), kind: 'code' });
        textPC += 4;
        totalCodeBytes += 4;
    }

    return {
        ok: diagnostics.every(d => d.severity !== 'error'),
        startPC: startPC ?? 0,
        memory,
        instructions,
        totalCodeBytes,
        totalDataBytes,
        symbols,
        lineToAddr,
        addrToLine,
        listing,
        diagnostics
    };
}

export function stepRV32(state: CpuStateRV32, prog: AssembleResultRV32): CpuStateRV32 {
    const s = cloneStateRV32(state);
    s.lastChangedRegs = [];
    s.lastChangedMem = [];
    s.activeHazards = [];
    s.runtimeError = null;

    if (s.halted) return s;

    const inst = prog.instructions[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    // Pipeline shift & hazard detection
    // Relative to the newly fetched instruction, pipeline[0] is 1 cycle ahead (EX when inst is in ID)
    // and pipeline[1] is 2 cycles ahead (MEM when inst is in ID).
    const prevEX = s.pipeline[0];
    const prevMEM = s.pipeline[1];

    const checkSource = (src: number | null) => {
        if (src === null || src === 0) return;
        const regName = `${ABI_NAMES_RV32[src]} (x${src})`;
        if (prevEX.rd === src) {
            if (prevEX.isLoad) {
                s.stalls += 1;
                s.cycles += 1;
                s.activeHazards.push({
                    type: 'Load-Use Stall',
                    reg: regName,
                    detail: `1 bubble inserted before forwarding MEM→EX for ${regName}`
                });
            } else {
                s.forwards += 1;
                s.activeHazards.push({
                    type: 'EX→EX Forward',
                    reg: regName,
                    detail: `ALU result forwarded from EX stage to ${regName}`
                });
            }
        } else if (prevMEM.rd === src) {
            s.forwards += 1;
            s.activeHazards.push({
                type: 'MEM→EX Forward',
                reg: regName,
                detail: `Value forwarded from MEM stage to ${regName}`
            });
        }
    };
    checkSource(inst.rs1);
    checkSource(inst.rs2);

    // Shift pipeline slots right: WB <- MEM <- EX <- ID <- IF <- new inst
    const nextPipe: PipelineSlot[] = [
        { stage: 'IF', pc: inst.address, source: inst.source, rd: inst.rd, rs1: inst.rs1, rs2: inst.rs2, isLoad: inst.isLoad },
        { ...s.pipeline[0], stage: 'ID' },
        { ...s.pipeline[1], stage: 'EX' },
        { ...s.pipeline[2], stage: 'MEM' },
        { ...s.pipeline[3], stage: 'WB' }
    ];
    s.pipeline = nextPipe;

    const writeReg = (r: number | null, val: number) => {
        if (r === null || r === 0) return;
        s.regs[r] = val | 0;
        if (!s.lastChangedRegs.includes(r)) s.lastChangedRegs.push(r);
    };
    const readReg = (r: number | null) => (r === null || r === 0 ? 0 : s.regs[r]);

    const readByte = (addr: number) => s.memory[addr & 0xffff];
    const readHalf = (addr: number) => readByte(addr) | (readByte(addr + 1) << 8);
    const readWord = (addr: number) =>
        (readByte(addr) | (readByte(addr + 1) << 8) | (readByte(addr + 2) << 16) | (readByte(addr + 3) << 24)) | 0;

    const writeByte = (addr: number, v: number) => {
        const a = addr & 0xffff;
        s.memory[a] = v & 0xff;
        if (!s.lastChangedMem.includes(a)) s.lastChangedMem.push(a);
    };
    const writeHalf = (addr: number, v: number) => {
        writeByte(addr, v & 0xff);
        writeByte(addr + 1, (v >> 8) & 0xff);
    };
    const writeWord = (addr: number, v: number) => {
        writeByte(addr, v & 0xff);
        writeByte(addr + 1, (v >> 8) & 0xff);
        writeByte(addr + 2, (v >> 16) & 0xff);
        writeByte(addr + 3, (v >> 24) & 0xff);
    };

    const nextPC = (s.PC + 4) & 0xffff;
    s.PC = nextPC;

    const mn = inst.mnemonic;
    const ops = inst.operands;
    const r = (i: number) => (ops[i] ? parseRegRV32(ops[i]) : null);
    const imm = (i: number) => (ops[i] ? parseImmRV32(ops[i], prog.symbols) ?? 0 : 0);

    switch (mn) {
        case 'nop': break;
        case 'ebreak': s.halted = true; break;
        case 'li':
        case 'la': writeReg(r(0), imm(1)); break;
        case 'mv': writeReg(r(0), readReg(r(1))); break;
        case 'not': writeReg(r(0), ~readReg(r(1))); break;
        case 'neg': writeReg(r(0), -readReg(r(1))); break;
        case 'seqz': writeReg(r(0), readReg(r(1)) === 0 ? 1 : 0); break;
        case 'snez': writeReg(r(0), readReg(r(1)) !== 0 ? 1 : 0); break;
        case 'sltz': writeReg(r(0), readReg(r(1)) < 0 ? 1 : 0); break;
        case 'sgtz': writeReg(r(0), readReg(r(1)) > 0 ? 1 : 0); break;
        case 'lui': writeReg(r(0), imm(1) << 12); break;
        case 'auipc': writeReg(r(0), (inst.address + (imm(1) << 12)) | 0); break;

        case 'add': writeReg(r(0), (readReg(r(1)) + readReg(r(2))) | 0); break;
        case 'sub': writeReg(r(0), (readReg(r(1)) - readReg(r(2))) | 0); break;
        case 'sll': writeReg(r(0), readReg(r(1)) << (readReg(r(2)) & 31)); break;
        case 'slt': writeReg(r(0), readReg(r(1)) < readReg(r(2)) ? 1 : 0); break;
        case 'sltu': writeReg(r(0), (readReg(r(1)) >>> 0) < (readReg(r(2)) >>> 0) ? 1 : 0); break;
        case 'xor': writeReg(r(0), readReg(r(1)) ^ readReg(r(2))); break;
        case 'srl': writeReg(r(0), readReg(r(1)) >>> (readReg(r(2)) & 31)); break;
        case 'sra': writeReg(r(0), readReg(r(1)) >> (readReg(r(2)) & 31)); break;
        case 'or': writeReg(r(0), readReg(r(1)) | readReg(r(2))); break;
        case 'and': writeReg(r(0), readReg(r(1)) & readReg(r(2))); break;

        case 'mul': writeReg(r(0), Math.imul(readReg(r(1)), readReg(r(2)))); break;
        case 'div': {
            const b = readReg(r(2));
            writeReg(r(0), b === 0 ? -1 : Math.trunc(readReg(r(1)) / b));
            break;
        }
        case 'divu': {
            const b = readReg(r(2)) >>> 0;
            writeReg(r(0), b === 0 ? -1 : Math.floor((readReg(r(1)) >>> 0) / b));
            break;
        }
        case 'rem': {
            const b = readReg(r(2));
            writeReg(r(0), b === 0 ? readReg(r(1)) : readReg(r(1)) % b);
            break;
        }
        case 'remu': {
            const b = readReg(r(2)) >>> 0;
            writeReg(r(0), b === 0 ? readReg(r(1)) : (readReg(r(1)) >>> 0) % b);
            break;
        }

        case 'addi': writeReg(r(0), (readReg(r(1)) + imm(2)) | 0); break;
        case 'slti': writeReg(r(0), readReg(r(1)) < imm(2) ? 1 : 0); break;
        case 'sltiu': writeReg(r(0), (readReg(r(1)) >>> 0) < (imm(2) >>> 0) ? 1 : 0); break;
        case 'xori': writeReg(r(0), readReg(r(1)) ^ imm(2)); break;
        case 'ori': writeReg(r(0), readReg(r(1)) | imm(2)); break;
        case 'andi': writeReg(r(0), readReg(r(1)) & imm(2)); break;
        case 'slli': writeReg(r(0), readReg(r(1)) << (imm(2) & 31)); break;
        case 'srli': writeReg(r(0), readReg(r(1)) >>> (imm(2) & 31)); break;
        case 'srai': writeReg(r(0), readReg(r(1)) >> (imm(2) & 31)); break;

        case 'lb':
        case 'lbu':
        case 'lh':
        case 'lhu':
        case 'lw': {
            const m = parseMemOperandRV32(ops[1] ?? '', prog.symbols);
            if (m) {
                const addr = (readReg(m.rs1) + m.offset) & 0xffff;
                if (mn === 'lb') writeReg(r(0), (readByte(addr) << 24) >> 24);
                else if (mn === 'lbu') writeReg(r(0), readByte(addr));
                else if (mn === 'lh') writeReg(r(0), (readHalf(addr) << 16) >> 16);
                else if (mn === 'lhu') writeReg(r(0), readHalf(addr));
                else writeReg(r(0), readWord(addr));
            }
            break;
        }
        case 'sb':
        case 'sh':
        case 'sw': {
            const m = parseMemOperandRV32(ops[1] ?? '', prog.symbols);
            if (m) {
                const addr = (readReg(m.rs1) + m.offset) & 0xffff;
                const val = readReg(r(0));
                if (mn === 'sb') writeByte(addr, val);
                else if (mn === 'sh') writeHalf(addr, val);
                else writeWord(addr, val);
            }
            break;
        }

        case 'beq': if (readReg(r(0)) === readReg(r(1))) s.PC = imm(2) & 0xffff; break;
        case 'bne': if (readReg(r(0)) !== readReg(r(1))) s.PC = imm(2) & 0xffff; break;
        case 'blt': if (readReg(r(0)) < readReg(r(1))) s.PC = imm(2) & 0xffff; break;
        case 'bge': if (readReg(r(0)) >= readReg(r(1))) s.PC = imm(2) & 0xffff; break;
        case 'bltu': if ((readReg(r(0)) >>> 0) < (readReg(r(1)) >>> 0)) s.PC = imm(2) & 0xffff; break;
        case 'bgeu': if ((readReg(r(0)) >>> 0) >= (readReg(r(1)) >>> 0)) s.PC = imm(2) & 0xffff; break;
        case 'bgt': if (readReg(r(0)) > readReg(r(1))) s.PC = imm(2) & 0xffff; break;
        case 'ble': if (readReg(r(0)) <= readReg(r(1))) s.PC = imm(2) & 0xffff; break;
        case 'bgtu': if ((readReg(r(0)) >>> 0) > (readReg(r(1)) >>> 0)) s.PC = imm(2) & 0xffff; break;
        case 'bleu': if ((readReg(r(0)) >>> 0) <= (readReg(r(1)) >>> 0)) s.PC = imm(2) & 0xffff; break;
        case 'beqz': if (readReg(r(0)) === 0) s.PC = imm(1) & 0xffff; break;
        case 'bnez': if (readReg(r(0)) !== 0) s.PC = imm(1) & 0xffff; break;
        case 'blez': if (readReg(r(0)) <= 0) s.PC = imm(1) & 0xffff; break;
        case 'bgez': if (readReg(r(0)) >= 0) s.PC = imm(1) & 0xffff; break;
        case 'bltz': if (readReg(r(0)) < 0) s.PC = imm(1) & 0xffff; break;
        case 'bgtz': if (readReg(r(0)) > 0) s.PC = imm(1) & 0xffff; break;

        case 'j': s.PC = imm(0) & 0xffff; break;
        case 'jr': s.PC = readReg(r(0)) & 0xffff; break;
        case 'ret': s.PC = readReg(1) & 0xffff; break;
        case 'call':
            writeReg(1, nextPC);
            s.PC = imm(0) & 0xffff;
            break;
        case 'jal':
            if (ops.length === 1) {
                writeReg(1, nextPC);
                s.PC = imm(0) & 0xffff;
            } else {
                writeReg(r(0), nextPC);
                s.PC = imm(1) & 0xffff;
            }
            break;
        case 'jalr': {
            const m = parseMemOperandRV32(ops[1] ?? '', prog.symbols);
            if (m) {
                const target = (readReg(m.rs1) + m.offset) & 0xfffe;
                writeReg(r(0), nextPC);
                s.PC = target;
            } else if (ops.length >= 2) {
                const target = (readReg(r(1)) + (ops[2] ? imm(2) : 0)) & 0xfffe;
                writeReg(r(0), nextPC);
                s.PC = target;
            }
            break;
        }
        case 'ecall': {
            const code = readReg(17); // a7
            const arg0 = readReg(10); // a0
            if (code === 1) {
                s.consoleOutput += String(arg0);
            } else if (code === 4) {
                let addr = arg0 & 0xffff;
                let str = '';
                for (let k = 0; k < 4096; k++) {
                    const b = readByte(addr);
                    if (b === 0) break;
                    str += String.fromCharCode(b);
                    addr = (addr + 1) & 0xffff;
                }
                s.consoleOutput += str;
            } else if (code === 11) {
                s.consoleOutput += String.fromCharCode(arg0 & 0xff);
            } else if (code === 34) {
                s.consoleOutput += '0x' + (arg0 >>> 0).toString(16).toUpperCase().padStart(8, '0');
            } else if (code === 36) {
                s.consoleOutput += String(arg0 >>> 0);
            } else if (code === 10) {
                s.halted = true;
                s.exitCode = 0;
            } else if (code === 93) {
                s.halted = true;
                s.exitCode = arg0;
            }
            break;
        }
    }

    s.regs[0] = 0; // x0 hardwired to zero
    s.cycles += 1;
    s.instructionsExecuted += 1;
    return s;
}
