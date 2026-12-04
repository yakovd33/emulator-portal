export interface Lc3Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Lc3Instruction {
    addr: number;
    line: number;
    word: number; // Authentic 16-bit LC-3 machine code
    raw: string;
    op: string;
}

export interface AssembledLc3 {
    ok: boolean;
    orig: number;
    instructions: Lc3Instruction[];
    addrToLine: Record<number, number>;
    addrToInst: Record<number, Lc3Instruction>;
    memoryInit: Record<number, number>; // 16-bit words
    labels: Record<string, number>;
    diagnostics: Lc3Diagnostic[];
    totalWords: number;
}

export interface Lc3State {
    regs: Uint16Array;     // R0-R7
    pc: number;            // 16-bit PC
    ir: number;            // Current/last 16-bit IR
    psr: number;           // Bit 2=N, Bit 1=Z, Bit 0=P (standard LC-3 PSR[2:0])
    memory: Uint16Array;   // 65536 x 16-bit words
    consoleOut: string;
    inputQueue: string;    // Characters available for GETC (x20) / IN (x23)
    waitingForInput: boolean;
    cycles: number;
    halted: boolean;
    lastChangedReg: number | null;
    lastChangedAddr: number | null;
    program: AssembledLc3;
}

export interface Lc3DecodedField {
    bits: string;
    label: string;
    value: string;
}

export const ISA_LC3 = [
    { mnemonic: 'ADD DR, SR1, SR2 / #imm5', category: 'ALU', flags: 'N Z P', desc: '16-bit two\'s complement addition (register or 5-bit signed immediate).' },
    { mnemonic: 'AND DR, SR1, SR2 / #imm5', category: 'ALU', flags: 'N Z P', desc: 'Bitwise AND (use AND Rx, Rx, #0 to clear a register).' },
    { mnemonic: 'NOT DR, SR', category: 'ALU', flags: 'N Z P', desc: 'Bitwise complement (~SR) stored into DR.' },
    { mnemonic: 'LD DR, LABEL', category: 'Memory', flags: 'N Z P', desc: 'PC-relative load: DR = mem[PC + SEXT(PCoffset9)].' },
    { mnemonic: 'LDI DR, LABEL', category: 'Memory', flags: 'N Z P', desc: 'Indirect load: DR = mem[mem[PC + SEXT(PCoffset9)]].' },
    { mnemonic: 'LDR DR, BaseR, #off6', category: 'Memory', flags: 'N Z P', desc: 'Base+offset load: DR = mem[BaseR + SEXT(offset6)].' },
    { mnemonic: 'LEA DR, LABEL', category: 'Memory', flags: 'N Z P', desc: 'Load Effective Address: DR = PC + SEXT(PCoffset9).' },
    { mnemonic: 'ST SR, LABEL', category: 'Memory', flags: '—', desc: 'PC-relative store: mem[PC + SEXT(PCoffset9)] = SR.' },
    { mnemonic: 'STI SR, LABEL', category: 'Memory', flags: '—', desc: 'Indirect store: mem[mem[PC + SEXT(PCoffset9)]] = SR.' },
    { mnemonic: 'STR SR, BaseR, #off6', category: 'Memory', flags: '—', desc: 'Base+offset store: mem[BaseR + SEXT(offset6)] = SR.' },
    { mnemonic: 'BR[n][z][p] LABEL', category: 'Control', flags: '—', desc: 'Conditional branch if any tested condition code (N, Z, P) is set.' },
    { mnemonic: 'JSR LABEL / JSRR BaseR', category: 'Control', flags: '—', desc: 'Jump to subroutine, saving return address in R7.' },
    { mnemonic: 'JMP BaseR / RET', category: 'Control', flags: '—', desc: 'Unconditional jump to BaseR (RET is JMP R7).' },
    { mnemonic: 'TRAP x20..x25', category: 'System', flags: '—', desc: 'GETC (x20), OUT (x21), PUTS (x22), IN (x23), PUTSP (x24), HALT (x25).' },
    { mnemonic: '.ORIG / .FILL / .BLKW / .STRINGZ / .END', category: 'Directive', flags: '—', desc: 'Assembler directives for origin address, constants, arrays, and strings.' }
];

export const PRESETS_LC3: Record<string, { label: string; code: string }> = {
    hello_puts: {
        label: 'Hello LC-3 (TRAP x22 PUTS)',
        code: `; Classic LC-3 Hello World using PUTS (TRAP x22)
        .ORIG x3000
        LEA R0, MSG         ; Load address of string into R0
        PUTS                ; TRAP x22: print null-terminated string
        HALT                ; TRAP x25: halt processor

MSG     .STRINGZ "Hello from LC-3 @ x3000!\\n"
        .END`
    },
    sum_1_to_10: {
        label: 'Sum 1..10 & Store Result',
        code: `; Sum integers 1 + 2 + ... + 10 = 55 (x0037)
        .ORIG x3000
        AND R1, R1, #0      ; R1 = running sum = 0
        LD  R2, COUNT       ; R2 = counter = 10
LOOP    ADD R1, R1, R2      ; sum += counter
        ADD R2, R2, #-1     ; counter--
        BRp LOOP            ; repeat while counter > 0
        ST  R1, RESULT      ; store 55 into RESULT
        HALT

COUNT   .FILL #10
RESULT  .BLKW 1
        .END`
    },
    multiply_subroutine: {
        label: 'Multiply Subroutine (JSR / RET)',
        code: `; Multiply R1 * R2 using JSR / RET subroutine
; Computes 7 * 6 = 42 (x002A)
        .ORIG x3000
        LD  R1, NUM_A       ; R1 = 7
        LD  R2, NUM_B       ; R2 = 6
        JSR MULTIPLY        ; Result returned in R0
        ST  R0, PRODUCT     ; Save 42 to memory
        HALT

MULTIPLY
        AND R0, R0, #0      ; R0 = 0 (accumulator)
        ADD R3, R2, #0      ; R3 = loop counter
        BRz MULT_DONE
MULT_LP ADD R0, R0, R1
        ADD R3, R3, #-1
        BRp MULT_LP
MULT_DONE
        RET                 ; JMP R7

NUM_A   .FILL #7
NUM_B   .FILL #6
PRODUCT .BLKW 1
        .END`
    },
    string_length: {
        label: 'String Length (LDR Loop)',
        code: `; Count length of a null-terminated string using LDR
        .ORIG x3000
        LEA R1, TEXT        ; R1 = pointer to current char
        AND R2, R2, #0      ; R2 = length counter = 0
NEXT_CH LDR R3, R1, #0      ; Load character at mem[R1]
        BRz DONE            ; Stop at null terminator
        ADD R2, R2, #1      ; length++
        ADD R1, R1, #1      ; ptr++
        BRnzp NEXT_CH
DONE    ST  R2, STRLEN      ; Save length (12)
        LEA R0, TEXT
        PUTS
        HALT

TEXT    .STRINGZ "SiliconBench"
STRLEN  .BLKW 1
        .END`
    },
    ascii_alphabet: {
        label: 'Print A–Z (TRAP x21 OUT)',
        code: `; Print uppercase alphabet A-Z using OUT (TRAP x21)
        .ORIG x3000
        LD  R0, CHAR_A      ; R0 = 'A' (x0041)
        LD  R1, LETTERS     ; R1 = 26
AGAIN   OUT                 ; Print char in R0
        ADD R0, R0, #1      ; Next ASCII letter
        ADD R1, R1, #-1     ; Decrement count
        BRp AGAIN
        LD  R0, NEWLINE
        OUT
        HALT

CHAR_A  .FILL x0041
LETTERS .FILL #26
NEWLINE .FILL x000A
        .END`
    }
};

function sext(val: number, bits: number): number {
    const mask = (1 << bits) - 1;
    const v = val & mask;
    const signBit = 1 << (bits - 1);
    return (v & signBit) ? (v - (1 << bits)) : v;
}

function parseReg(tok: string): number | null {
    const m = /^R([0-7])$/i.exec(tok.trim());
    return m ? parseInt(m[1], 10) : null;
}

function parseLc3Num(raw: string): number | null {
    const s = raw.trim();
    if (/^x-?[0-9a-f]+$/i.test(s)) {
        const neg = s[1] === '-';
        const hex = neg ? s.slice(2) : s.slice(1);
        const v = parseInt(hex, 16);
        return neg ? -v : v;
    }
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
    if (/^#-?\d+$/.test(s)) return parseInt(s.slice(1), 10);
    if (/^b[01]+$/i.test(s)) return parseInt(s.slice(1), 2);
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

function unescapeStringz(raw: string): string {
    return raw
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\\\/g, '\\')
        .replace(/\\"/g, '"');
}

const LC3_MNEMONICS = new Set([
    'ADD', 'AND', 'NOT', 'LD', 'LDI', 'LDR', 'LEA', 'ST', 'STI', 'STR',
    'BR', 'BRN', 'BRZ', 'BRP', 'BRNZ', 'BRNP', 'BRZP', 'BRNZP',
    'JMP', 'RET', 'JSR', 'JSRR', 'RTI', 'TRAP',
    'GETC', 'OUT', 'PUTS', 'IN', 'PUTSP', 'HALT', 'NOP',
    '.ORIG', '.END', '.FILL', '.BLKW', '.STRINGZ'
]);

export function assembleLc3(source: string): AssembledLc3 {
    const lines = source.split(/\r?\n/);
    const labels: Record<string, number> = {};
    const diagnostics: Lc3Diagnostic[] = [];
    const memoryInit: Record<number, number> = {};
    const instructions: Lc3Instruction[] = [];
    const addrToLine: Record<number, number> = {};
    const addrToInst: Record<number, Lc3Instruction> = {};

    interface ParsedLine {
        addr: number;
        line: number;
        op: string;
        argStr: string;
        raw: string;
    }
    const parsed: ParsedLine[] = [];

    let orig = 0x3000;
    let pc = 0x3000;
    let sawOrig = false;

    // Pass 1: parse labels and compute addresses
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const raw = lines[i];

        // Strip comment outside quotes
        let inQuotes = false;
        let commentIdx = -1;
        for (let c = 0; c < raw.length; c++) {
            if (raw[c] === '"' && raw[c - 1] !== '\\') inQuotes = !inQuotes;
            else if (raw[c] === ';' && !inQuotes) {
                commentIdx = c;
                break;
            }
        }
        let rest = (commentIdx === -1 ? raw : raw.slice(0, commentIdx)).trim();
        if (!rest) continue;

        // Check for label: either "LABEL:" or leading token that is not a mnemonic/directive
        const colonMatch = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(rest);
        if (colonMatch) {
            labels[colonMatch[1].toUpperCase()] = pc;
            rest = colonMatch[2].trim();
            if (!rest) continue;
        } else {
            const firstSpace = rest.search(/\s/);
            const firstTok = (firstSpace === -1 ? rest : rest.slice(0, firstSpace)).toUpperCase();
            if (!LC3_MNEMONICS.has(firstTok)) {
                if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(firstTok)) {
                    labels[firstTok] = pc;
                    rest = firstSpace === -1 ? '' : rest.slice(firstSpace + 1).trim();
                    if (!rest) continue;
                }
            }
        }

        const spaceIdx = rest.search(/\s/);
        const op = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toUpperCase();
        const argStr = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1).trim();

        if (op === '.ORIG') {
            const v = parseLc3Num(argStr);
            if (v === null || v < 0 || v > 0xffff) {
                diagnostics.push({ line: lineNum, message: `Invalid .ORIG address "${argStr}"`, severity: 'error' });
            } else {
                orig = v & 0xffff;
                pc = orig;
                sawOrig = true;
            }
            continue;
        }
        if (op === '.END') break;

        if (!LC3_MNEMONICS.has(op)) {
            diagnostics.push({ line: lineNum, message: `Unknown LC-3 mnemonic "${op}"`, severity: 'error' });
            continue;
        }

        parsed.push({ addr: pc, line: lineNum, op, argStr, raw });

        if (op === '.BLKW') {
            const n = parseLc3Num(argStr);
            pc = (pc + (n && n > 0 ? n : 1)) & 0xffff;
        } else if (op === '.STRINGZ') {
            const m = /^"(.*)"$/.exec(argStr);
            const str = m ? unescapeStringz(m[1]) : '';
            pc = (pc + str.length + 1) & 0xffff;
        } else {
            pc = (pc + 1) & 0xffff;
        }
    }

    if (!sawOrig && parsed.length > 0) {
        // Default x3000 is fine, no error needed
    }

    // Pass 2: encode 16-bit LC-3 words
    const resolveOffset = (target: string, fromPc: number, bits: number, line: number): number | null => {
        const direct = parseLc3Num(target);
        if (direct !== null) return direct & ((1 << bits) - 1);
        const addr = labels[target.toUpperCase()];
        if (addr === undefined) {
            diagnostics.push({ line, message: `Undefined label "${target}"`, severity: 'error' });
            return null;
        }
        const off = addr - (fromPc + 1);
        const min = -(1 << (bits - 1));
        const max = (1 << (bits - 1)) - 1;
        if (off < min || off > max) {
            diagnostics.push({ line, message: `Label "${target}" out of ${bits}-bit PC-relative range (${off})`, severity: 'error' });
            return null;
        }
        return off & ((1 << bits) - 1);
    };

    for (const item of parsed) {
        const { addr, line, op, argStr, raw } = item;
        const args = argStr ? argStr.split(',').map(s => s.trim()).filter(Boolean) : [];

        if (op === '.FILL') {
            const num = parseLc3Num(argStr);
            const lbl = labels[argStr.toUpperCase()];
            const val = num !== null ? num : lbl !== undefined ? lbl : null;
            if (val === null) {
                diagnostics.push({ line, message: `Invalid .FILL value "${argStr}"`, severity: 'error' });
                continue;
            }
            memoryInit[addr] = val & 0xffff;
            addrToLine[addr] = line;
            continue;
        }

        if (op === '.BLKW') {
            const count = parseLc3Num(argStr) ?? 1;
            for (let k = 0; k < count; k++) {
                memoryInit[(addr + k) & 0xffff] = 0;
            }
            addrToLine[addr] = line;
            continue;
        }

        if (op === '.STRINGZ') {
            const m = /^"(.*)"$/.exec(argStr);
            if (!m) {
                diagnostics.push({ line, message: `.STRINGZ requires a double-quoted string`, severity: 'error' });
                continue;
            }
            const str = unescapeStringz(m[1]);
            for (let k = 0; k < str.length; k++) {
                memoryInit[(addr + k) & 0xffff] = str.charCodeAt(k) & 0xffff;
            }
            memoryInit[(addr + str.length) & 0xffff] = 0;
            addrToLine[addr] = line;
            continue;
        }

        let word = 0;
        if (op === 'ADD' || op === 'AND') {
            const opcode = op === 'ADD' ? 0x1 : 0x5;
            const dr = parseReg(args[0] ?? '');
            const sr1 = parseReg(args[1] ?? '');
            if (dr === null || sr1 === null || !args[2]) {
                diagnostics.push({ line, message: `${op} requires DR, SR1, SR2/#imm5`, severity: 'error' });
                continue;
            }
            const sr2 = parseReg(args[2]);
            if (sr2 !== null) {
                word = (opcode << 12) | (dr << 9) | (sr1 << 6) | sr2;
            } else {
                const imm = parseLc3Num(args[2]);
                if (imm === null || imm < -16 || imm > 15) {
                    diagnostics.push({ line, message: `${op} immediate must be between -16 and 15`, severity: 'error' });
                    continue;
                }
                word = (opcode << 12) | (dr << 9) | (sr1 << 6) | (1 << 5) | (imm & 0x1f);
            }
        } else if (op === 'NOT') {
            const dr = parseReg(args[0] ?? '');
            const sr = parseReg(args[1] ?? '');
            if (dr === null || sr === null) {
                diagnostics.push({ line, message: `NOT requires DR, SR`, severity: 'error' });
                continue;
            }
            word = (0x9 << 12) | (dr << 9) | (sr << 6) | 0x3f;
        } else if (op === 'LD' || op === 'LDI' || op === 'LEA' || op === 'ST' || op === 'STI') {
            const opMap: Record<string, number> = { LD: 0x2, LDI: 0xa, LEA: 0xe, ST: 0x3, STI: 0xb };
            const r = parseReg(args[0] ?? '');
            if (r === null || !args[1]) {
                diagnostics.push({ line, message: `${op} requires register and label`, severity: 'error' });
                continue;
            }
            const off9 = resolveOffset(args[1], addr, 9, line);
            if (off9 === null) continue;
            word = (opMap[op] << 12) | (r << 9) | off9;
        } else if (op === 'LDR' || op === 'STR') {
            const opcode = op === 'LDR' ? 0x6 : 0x7;
            const r = parseReg(args[0] ?? '');
            const base = parseReg(args[1] ?? '');
            const off = parseLc3Num(args[2] ?? '');
            if (r === null || base === null || off === null || off < -32 || off > 31) {
                diagnostics.push({ line, message: `${op} requires R, BaseR, #offset6 (-32..31)`, severity: 'error' });
                continue;
            }
            word = (opcode << 12) | (r << 9) | (base << 6) | (off & 0x3f);
        } else if (op.startsWith('BR')) {
            const cond = op === 'BR' ? 'NZP' : op.slice(2);
            const n = cond.includes('N') ? 1 : 0;
            const z = cond.includes('Z') ? 1 : 0;
            const p = cond.includes('P') ? 1 : 0;
            if (!args[0]) {
                diagnostics.push({ line, message: `${op} requires target label`, severity: 'error' });
                continue;
            }
            const off9 = resolveOffset(args[0], addr, 9, line);
            if (off9 === null) continue;
            word = (0x0 << 12) | (n << 11) | (z << 10) | (p << 9) | off9;
        } else if (op === 'JMP') {
            const base = parseReg(args[0] ?? '');
            if (base === null) {
                diagnostics.push({ line, message: `JMP requires a register`, severity: 'error' });
                continue;
            }
            word = (0xc << 12) | (base << 6);
        } else if (op === 'RET') {
            word = (0xc << 12) | (7 << 6);
        } else if (op === 'JSR') {
            if (!args[0]) {
                diagnostics.push({ line, message: `JSR requires a label`, severity: 'error' });
                continue;
            }
            const off11 = resolveOffset(args[0], addr, 11, line);
            if (off11 === null) continue;
            word = (0x4 << 12) | (1 << 11) | off11;
        } else if (op === 'JSRR') {
            const base = parseReg(args[0] ?? '');
            if (base === null) {
                diagnostics.push({ line, message: `JSRR requires a register`, severity: 'error' });
                continue;
            }
            word = (0x4 << 12) | (base << 6);
        } else if (op === 'TRAP') {
            const vec = parseLc3Num(args[0] ?? '');
            if (vec === null || vec < 0 || vec > 0xff) {
                diagnostics.push({ line, message: `TRAP requires an 8-bit trap vector (e.g. x25)`, severity: 'error' });
                continue;
            }
            word = (0xf << 12) | (vec & 0xff);
        } else if (op === 'GETC') word = 0xf020;
        else if (op === 'OUT') word = 0xf021;
        else if (op === 'PUTS') word = 0xf022;
        else if (op === 'IN') word = 0xf023;
        else if (op === 'PUTSP') word = 0xf024;
        else if (op === 'HALT') word = 0xf025;
        else if (op === 'RTI') word = 0x8000;
        else if (op === 'NOP') word = 0x0000;

        word &= 0xffff;
        memoryInit[addr] = word;
        addrToLine[addr] = line;
        const inst: Lc3Instruction = { addr, line, word, raw, op };
        instructions.push(inst);
        addrToInst[addr] = inst;
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        orig,
        instructions,
        addrToLine,
        addrToInst,
        memoryInit,
        labels,
        diagnostics,
        totalWords: Object.keys(memoryInit).length
    };
}

export function decodeLc3Word(word: number): { name: string; fields: Lc3DecodedField[] } {
    const w = word & 0xffff;
    const op = (w >>> 12) & 0xf;
    const b = (hi: number, lo: number) => ((w >>> lo) & ((1 << (hi - lo + 1)) - 1)).toString(2).padStart(hi - lo + 1, '0');
    const opNames: Record<number, string> = {
        0x0: 'BR', 0x1: 'ADD', 0x2: 'LD', 0x3: 'ST', 0x4: 'JSR/JSRR', 0x5: 'AND',
        0x6: 'LDR', 0x7: 'STR', 0x8: 'RTI', 0x9: 'NOT', 0xa: 'LDI', 0xb: 'STI',
        0xc: 'JMP/RET', 0xd: 'RES', 0xe: 'LEA', 0xf: 'TRAP'
    };
    const name = opNames[op] ?? 'UNK';

    if (op === 0x1 || op === 0x5) {
        const immMode = (w >>> 5) & 1;
        const dr = (w >>> 9) & 7;
        const sr1 = (w >>> 6) & 7;
        if (immMode) {
            return {
                name,
                fields: [
                    { bits: b(15, 12), label: 'OP', value: name },
                    { bits: b(11, 9), label: 'DR', value: `R${dr}` },
                    { bits: b(8, 6), label: 'SR1', value: `R${sr1}` },
                    { bits: '1', label: 'IMM', value: '1' },
                    { bits: b(4, 0), label: 'imm5', value: `#${sext(w & 0x1f, 5)}` }
                ]
            };
        }
        return {
            name,
            fields: [
                { bits: b(15, 12), label: 'OP', value: name },
                { bits: b(11, 9), label: 'DR', value: `R${dr}` },
                { bits: b(8, 6), label: 'SR1', value: `R${sr1}` },
                { bits: b(5, 3), label: '000', value: 'reg' },
                { bits: b(2, 0), label: 'SR2', value: `R${w & 7}` }
            ]
        };
    }

    if (op === 0x0) {
        const n = (w >>> 11) & 1;
        const z = (w >>> 10) & 1;
        const p = (w >>> 9) & 1;
        return {
            name: `BR${n ? 'n' : ''}${z ? 'z' : ''}${p ? 'p' : ''}`,
            fields: [
                { bits: b(15, 12), label: 'OP', value: 'BR' },
                { bits: b(11, 9), label: 'nzp', value: `${n ? 'N' : '-'}${z ? 'Z' : '-'}${p ? 'P' : '-'}` },
                { bits: b(8, 0), label: 'PCoff9', value: `${sext(w & 0x1ff, 9)}` }
            ]
        };
    }

    if (op === 0xf) {
        const vec = w & 0xff;
        const trapNames: Record<number, string> = {
            0x20: 'GETC', 0x21: 'OUT', 0x22: 'PUTS', 0x23: 'IN', 0x24: 'PUTSP', 0x25: 'HALT'
        };
        return {
            name: trapNames[vec] ?? 'TRAP',
            fields: [
                { bits: b(15, 12), label: 'OP', value: 'TRAP' },
                { bits: b(11, 8), label: '0000', value: '—' },
                { bits: b(7, 0), label: 'trapvect8', value: `x${vec.toString(16).toUpperCase().padStart(2, '0')}` }
            ]
        };
    }

    if (op === 0x2 || op === 0x3 || op === 0xa || op === 0xb || op === 0xe) {
        return {
            name,
            fields: [
                { bits: b(15, 12), label: 'OP', value: name },
                { bits: b(11, 9), label: op === 0x3 || op === 0xb ? 'SR' : 'DR', value: `R${(w >>> 9) & 7}` },
                { bits: b(8, 0), label: 'PCoff9', value: `${sext(w & 0x1ff, 9)}` }
            ]
        };
    }

    if (op === 0x6 || op === 0x7) {
        return {
            name,
            fields: [
                { bits: b(15, 12), label: 'OP', value: name },
                { bits: b(11, 9), label: op === 0x7 ? 'SR' : 'DR', value: `R${(w >>> 9) & 7}` },
                { bits: b(8, 6), label: 'BaseR', value: `R${(w >>> 6) & 7}` },
                { bits: b(5, 0), label: 'off6', value: `#${sext(w & 0x3f, 6)}` }
            ]
        };
    }

    return {
        name,
        fields: [
            { bits: b(15, 12), label: 'OP', value: name },
            { bits: b(11, 0), label: 'Operands', value: `x${(w & 0xfff).toString(16).toUpperCase().padStart(3, '0')}` }
        ]
    };
}

export function createInitialLc3State(program: AssembledLc3): Lc3State {
    const memory = new Uint16Array(65536);
    for (const [addrStr, val] of Object.entries(program.memoryInit)) {
        memory[Number(addrStr) & 0xffff] = val & 0xffff;
    }

    return {
        regs: new Uint16Array(8),
        pc: program.orig & 0xffff,
        ir: memory[program.orig & 0xffff] ?? 0,
        psr: 0x0002, // Z flag set initially
        memory,
        consoleOut: '',
        inputQueue: '',
        waitingForInput: false,
        cycles: 0,
        halted: !program.ok || program.instructions.length === 0,
        lastChangedReg: null,
        lastChangedAddr: null,
        program
    };
}

export function cloneLc3State(s: Lc3State): Lc3State {
    return {
        ...s,
        regs: new Uint16Array(s.regs),
        memory: new Uint16Array(s.memory)
    };
}

function updateCC(s: Lc3State, val16: number) {
    const v = val16 & 0xffff;
    const cc = v === 0 ? 0x0002 : (v & 0x8000) ? 0x0004 : 0x0001;
    s.psr = (s.psr & ~0x0007) | cc;
}

export function stepLc3(prev: Lc3State): Lc3State {
    if (prev.halted) return prev;
    const s = cloneLc3State(prev);
    s.lastChangedReg = null;
    s.lastChangedAddr = null;
    s.waitingForInput = false;

    const word = s.memory[s.pc & 0xffff];
    s.ir = word;
    s.pc = (s.pc + 1) & 0xffff;

    const op = (word >>> 12) & 0xf;
    const dr = (word >>> 9) & 7;
    const sr1 = (word >>> 6) & 7;

    switch (op) {
        case 0x0: { // BR
            const nzp = (word >>> 9) & 7;
            if ((nzp & (s.psr & 7)) !== 0) {
                s.pc = (s.pc + sext(word & 0x1ff, 9)) & 0xffff;
            }
            break;
        }
        case 0x1: { // ADD
            const immMode = (word >>> 5) & 1;
            const rhs = immMode ? sext(word & 0x1f, 5) : s.regs[word & 7];
            s.regs[dr] = (s.regs[sr1] + rhs) & 0xffff;
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0x2: { // LD
            const addr = (s.pc + sext(word & 0x1ff, 9)) & 0xffff;
            s.regs[dr] = s.memory[addr];
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0x3: { // ST
            const addr = (s.pc + sext(word & 0x1ff, 9)) & 0xffff;
            s.memory[addr] = s.regs[dr];
            s.lastChangedAddr = addr;
            break;
        }
        case 0x4: { // JSR / JSRR
            s.regs[7] = s.pc;
            s.lastChangedReg = 7;
            if ((word >>> 11) & 1) {
                s.pc = (s.pc + sext(word & 0x7ff, 11)) & 0xffff;
            } else {
                s.pc = s.regs[sr1];
            }
            break;
        }
        case 0x5: { // AND
            const immMode = (word >>> 5) & 1;
            const rhs = immMode ? (sext(word & 0x1f, 5) & 0xffff) : s.regs[word & 7];
            s.regs[dr] = (s.regs[sr1] & rhs) & 0xffff;
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0x6: { // LDR
            const addr = (s.regs[sr1] + sext(word & 0x3f, 6)) & 0xffff;
            s.regs[dr] = s.memory[addr];
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0x7: { // STR
            const addr = (s.regs[sr1] + sext(word & 0x3f, 6)) & 0xffff;
            s.memory[addr] = s.regs[dr];
            s.lastChangedAddr = addr;
            break;
        }
        case 0x9: { // NOT
            s.regs[dr] = (~s.regs[sr1]) & 0xffff;
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0xa: { // LDI
            const ptr = (s.pc + sext(word & 0x1ff, 9)) & 0xffff;
            const addr = s.memory[ptr];
            s.regs[dr] = s.memory[addr];
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0xb: { // STI
            const ptr = (s.pc + sext(word & 0x1ff, 9)) & 0xffff;
            const addr = s.memory[ptr];
            s.memory[addr] = s.regs[dr];
            s.lastChangedAddr = addr;
            break;
        }
        case 0xc: { // JMP / RET
            s.pc = s.regs[sr1];
            break;
        }
        case 0xe: { // LEA
            s.regs[dr] = (s.pc + sext(word & 0x1ff, 9)) & 0xffff;
            s.lastChangedReg = dr;
            updateCC(s, s.regs[dr]);
            break;
        }
        case 0xf: { // TRAP
            const vec = word & 0xff;
            if (vec === 0x20 || vec === 0x23) { // GETC / IN
                if (s.inputQueue.length === 0) {
                    s.pc = (s.pc - 1) & 0xffff; // Rewind so we retry once user types
                    s.waitingForInput = true;
                    return s;
                }
                const ch = s.inputQueue[0];
                s.inputQueue = s.inputQueue.slice(1);
                s.regs[0] = ch.charCodeAt(0) & 0xff;
                s.lastChangedReg = 0;
                if (vec === 0x23) s.consoleOut += ch;
            } else if (vec === 0x21) { // OUT
                s.consoleOut += String.fromCharCode(s.regs[0] & 0xff);
            } else if (vec === 0x22) { // PUTS
                let addr = s.regs[0];
                let guard = 0;
                while (s.memory[addr] !== 0 && guard < 1024) {
                    s.consoleOut += String.fromCharCode(s.memory[addr] & 0xff);
                    addr = (addr + 1) & 0xffff;
                    guard++;
                }
            } else if (vec === 0x24) { // PUTSP
                let addr = s.regs[0];
                let guard = 0;
                while (s.memory[addr] !== 0 && guard < 1024) {
                    const w = s.memory[addr];
                    const lo = w & 0xff;
                    const hi = (w >>> 8) & 0xff;
                    if (lo) s.consoleOut += String.fromCharCode(lo);
                    if (hi) s.consoleOut += String.fromCharCode(hi);
                    addr = (addr + 1) & 0xffff;
                    guard++;
                }
            } else if (vec === 0x25) { // HALT
                s.halted = true;
            }
            break;
        }
        default:
            break;
    }

    s.cycles += 1;
    return s;
}
