export interface WasmDiagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export type WasmValType = 'i32' | 'f32';

export interface WasmValue {
    type: WasmValType;
    value: number; // i32 stored as signed 32-bit int, f32 as Math.fround float
}

export interface WasmInstruction {
    index: number;
    line: number;
    op: string;
    args: string[];
    raw: string;
    funcName: string;
    // Resolved jump targets for structured control flow
    matchEnd?: number;
    matchElse?: number;
    label?: string;
}

export interface WasmFuncDef {
    name: string;
    startIndex: number;
    endIndex: number;
    params: { name: string; type: WasmValType }[];
    locals: { name: string; type: WasmValType }[];
}

export interface WasmGlobalDef {
    name: string;
    type: WasmValType;
    init: number;
}

export interface AssembledWasm {
    ok: boolean;
    instructions: WasmInstruction[];
    funcs: Record<string, WasmFuncDef>;
    entryFunc: string;
    globals: WasmGlobalDef[];
    dataInit: Record<number, number>;
    diagnostics: WasmDiagnostic[];
    totalBytes: number;
}

export interface WasmBlockFrame {
    kind: 'block' | 'loop' | 'if';
    label: string | null;
    startIndex: number;
    endIndex: number;
    stackHeight: number;
}

export interface WasmCallFrame {
    funcName: string;
    returnPc: number;
    locals: Record<string, WasmValue>;
    localOrder: string[];
    blocks: WasmBlockFrame[];
    stackBase: number;
}

export interface WasmState {
    pc: number;
    stack: WasmValue[];
    callStack: WasmCallFrame[];
    globals: Record<string, WasmValue>;
    memory: Uint8Array; // 1KB visible linear memory (1 Wasm page = 64KB reported by memory.size)
    consoleOutput: string;
    cycles: number;
    halted: boolean;
    trapMessage: string | null;
    lastInst: WasmInstruction | null;
    lastChangedMem: number | null;
    lastChangedLocal: string | null;
    program: AssembledWasm;
}

export const WASM_MEM_SIZE = 1024;

export const ISA_WASM = [
    { mnemonic: 'i32.const n / f32.const x', category: 'Constants', flags: 'Push', desc: 'Push a 32-bit integer or IEEE-754 float onto the operand stack.' },
    { mnemonic: 'i32.add / sub / mul / div_s / rem_s', category: 'i32 Arithmetic', flags: 'Pop 2, Push 1', desc: '32-bit integer arithmetic on top two stack operands.' },
    { mnemonic: 'i32.and / or / xor / shl / shr_s / shr_u', category: 'i32 Bitwise', flags: 'Pop 2, Push 1', desc: 'Bitwise logic and bit shifts on 32-bit integers.' },
    { mnemonic: 'i32.rotl / rotr / clz / ctz / popcnt', category: 'i32 Bitwise', flags: 'Stack', desc: 'Bit rotations, leading/trailing zero counts, and population count.' },
    { mnemonic: 'i32.eqz / eq / ne / lt_s / gt_s / le_s / ge_s', category: 'Comparison', flags: 'Push 0/1', desc: 'Compare top stack values and push boolean i32 result (0 or 1).' },
    { mnemonic: 'f32.add / sub / mul / div / sqrt / abs / neg', category: 'f32 Float', flags: 'Stack', desc: 'Single-precision IEEE-754 floating-point math.' },
    { mnemonic: 'f32.convert_i32_s / i32.trunc_f32_s', category: 'Conversion', flags: 'Pop 1, Push 1', desc: 'Convert between signed i32 and f32.' },
    { mnemonic: 'local.get / local.set / local.tee $x', category: 'Variables', flags: 'Stack', desc: 'Read, write, or tee (write without popping) a function local variable.' },
    { mnemonic: 'global.get / global.set $g', category: 'Variables', flags: 'Stack', desc: 'Read or write a module-level global variable.' },
    { mnemonic: 'i32.load / i32.store / i32.load8_u / i32.store8', category: 'Linear Memory', flags: 'Memory', desc: 'Read/write 32-bit words or bytes in little-endian Linear Memory.' },
    { mnemonic: 'block / loop / if / else / end', category: 'Control Flow', flags: 'Structured', desc: 'Structured WebAssembly control flow blocks (no arbitrary goto).' },
    { mnemonic: 'br / br_if depth|$label', category: 'Control Flow', flags: 'Branch', desc: 'Unconditional or conditional branch to enclosing block/loop.' },
    { mnemonic: 'call $fn / return', category: 'Functions', flags: 'Call Frame', desc: 'Call another function or host import ($print_i32, $print_f32, $print_char).' },
    { mnemonic: 'drop / select / nop / unreachable', category: 'Parametric', flags: 'Stack', desc: 'Discard top value, ternary select (cond ? val1 : val2), no-op, or trap.' }
];

export const PRESETS_WASM: Record<string, { label: string; code: string }> = {
    stack_fib: {
        label: 'Fibonacci Loop (Stack Machine)',
        code: `; WebAssembly (WAT) — Iterative Fibonacci(10) = 55
; Watch the Value Stack, Locals, and Loop Control Frames!
func $main (local $n i32) (local $a i32) (local $b i32) (local $tmp i32)
  i32.const 10
  local.set $n          ; n = 10
  i32.const 0
  local.set $a          ; a = 0
  i32.const 1
  local.set $b          ; b = 1

  loop $fib_loop
    local.get $a
    local.get $b
    i32.add
    local.set $tmp      ; tmp = a + b

    local.get $b
    local.set $a        ; a = b
    local.get $tmp
    local.set $b        ; b = tmp

    local.get $n
    i32.const 1
    i32.sub
    local.tee $n        ; n = n - 1 (keep n on stack)
    i32.const 0
    i32.gt_s
    br_if $fib_loop     ; repeat while n > 0
  end

  ; Store Fib(10) = 55 into Linear Memory[0] and print to Host Console
  i32.const 0
  local.get $a
  i32.store
  local.get $a
  call $print_i32
end`
    },
    recursive_fact: {
        label: 'Recursive Factorial (Call Stack)',
        code: `; WebAssembly (WAT) — Recursive Factorial(6) = 720
; Demonstrates multi-frame Call Stack & structured if/else
func $fact (param $n i32)
  local.get $n
  i32.const 1
  i32.le_s
  if
    i32.const 1
    return
  end
  local.get $n
  local.get $n
  i32.const 1
  i32.sub
  call $fact
  i32.mul
end

func $main (local $res i32)
  i32.const 6
  call $fact
  local.tee $res
  call $print_i32       ; Prints 720 to Host Console
  i32.const 0
  local.get $res
  i32.store             ; Save 720 (0x000002D0) at Memory[0]
end`
    },
    linear_memory_hello: {
        label: 'Linear Memory String & Console',
        code: `; WebAssembly Linear Memory — Print "Hello, Wasm!"
; Data segment preloads ASCII bytes at offset 0x0000
data 0x0000 "Hello, Wasm!"

func $main (local $ptr i32) (local $ch i32)
  i32.const 0
  local.set $ptr

  loop $next_char
    local.get $ptr
    i32.load8_u         ; Load byte from Linear Memory[$ptr]
    local.tee $ch
    i32.eqz
    br_if 1             ; Exit if null terminator (not in block, see below)
    local.get $ch
    call $print_char    ; Emit ASCII char to Host Console

    local.get $ptr
    i32.const 1
    i32.add
    local.set $ptr

    local.get $ptr
    i32.const 12
    i32.lt_s
    br_if $next_char
  end
end`
    },
    f32_hypotenuse: {
        label: 'IEEE-754 f32 Vector Distance',
        code: `; WebAssembly Floating-Point (f32) — Hypotenuse
; Computes sqrt(3.0^2 + 4.0^2) = 5.0 and stores in Linear Memory
func $main (local $dx f32) (local $dy f32) (local $dist f32)
  f32.const 3.0
  local.set $dx
  f32.const 4.0
  local.set $dy

  local.get $dx
  local.get $dx
  f32.mul               ; 9.0
  local.get $dy
  local.get $dy
  f32.mul               ; 16.0
  f32.add               ; 25.0
  f32.sqrt              ; 5.0
  local.tee $dist
  call $print_f32       ; Print 5 to Host Console

  ; Save f32 result at Linear Memory[0] and truncated i32 at Memory[4]
  i32.const 0
  local.get $dist
  f32.store
  i32.const 4
  local.get $dist
  i32.trunc_f32_s
  i32.store
end`
    },
    bitwise_popcnt: {
        label: 'Bitwise popcnt, clz & select',
        code: `; WebAssembly Bitwise & Parametric Instructions
; Demonstrates i32.popcnt, i32.clz, i32.rotl, and select
global $mask i32 = 0x00FF0F05

func $main (local $bits i32) (local $lz i32)
  global.get $mask
  i32.popcnt            ; Count 1-bits in 0x00FF0F05 -> 14
  local.tee $bits
  call $print_i32

  global.get $mask
  i32.clz               ; Leading zeros in 0x00FF0F05 -> 8
  local.tee $lz
  call $print_i32

  ; Store both results in Linear Memory
  i32.const 0
  local.get $bits
  i32.store
  i32.const 4
  local.get $lz
  i32.store
end`
    }
};

const VALID_OPS = new Set([
    'i32.const', 'f32.const',
    'i32.add', 'i32.sub', 'i32.mul', 'i32.div_s', 'i32.div_u', 'i32.rem_s', 'i32.rem_u',
    'i32.and', 'i32.or', 'i32.xor', 'i32.shl', 'i32.shr_s', 'i32.shr_u', 'i32.rotl', 'i32.rotr',
    'i32.clz', 'i32.ctz', 'i32.popcnt',
    'i32.eqz', 'i32.eq', 'i32.ne', 'i32.lt_s', 'i32.lt_u', 'i32.gt_s', 'i32.gt_u', 'i32.le_s', 'i32.le_u', 'i32.ge_s', 'i32.ge_u',
    'f32.add', 'f32.sub', 'f32.mul', 'f32.div', 'f32.sqrt', 'f32.abs', 'f32.neg', 'f32.min', 'f32.max',
    'f32.eq', 'f32.ne', 'f32.lt', 'f32.gt', 'f32.le', 'f32.ge',
    'f32.convert_i32_s', 'i32.trunc_f32_s',
    'local.get', 'local.set', 'local.tee', 'global.get', 'global.set',
    'i32.load', 'i32.store', 'i32.load8_u', 'i32.load8_s', 'i32.store8', 'f32.load', 'f32.store', 'memory.size',
    'block', 'loop', 'if', 'else', 'end', 'br', 'br_if', 'call', 'return',
    'drop', 'select', 'nop', 'unreachable'
]);

const HOST_IMPORTS = new Set(['$print_i32', '$print_f32', '$print_char']);

const f32Buf = new ArrayBuffer(4);
const f32View = new Float32Array(f32Buf);
const u32View = new Uint32Array(f32Buf);

export function wasmFloatToBits(v: number): number {
    f32View[0] = v;
    return u32View[0] >>> 0;
}

export function wasmBitsToFloat(bits: number): number {
    u32View[0] = bits >>> 0;
    return f32View[0];
}

function parseIntVal(s: string): number {
    const t = s.trim();
    if (/^-?0[xX][0-9A-Fa-f]+$/.test(t)) return parseInt(t, 16) | 0;
    return parseInt(t, 10) | 0;
}

export function assembleWasm(source: string): AssembledWasm {
    const lines = source.split(/\r?\n/);
    const diagnostics: WasmDiagnostic[] = [];
    const instructions: WasmInstruction[] = [];
    const funcs: Record<string, WasmFuncDef> = {};
    const globals: WasmGlobalDef[] = [];
    const dataInit: Record<number, number> = {};

    let currentFunc: WasmFuncDef | null = null;
    let blockStack: { kind: 'func' | 'block' | 'loop' | 'if'; instIdx: number; label: string | null }[] = [];

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        // Strip ;; or ; comments outside quotes
        let rawLine = lines[i];
        let inQuotes = false;
        let cut = rawLine.length;
        for (let c = 0; c < rawLine.length; c++) {
            if (rawLine[c] === '"') inQuotes = !inQuotes;
            else if (rawLine[c] === ';' && !inQuotes) {
                cut = c;
                break;
            }
        }
        const trimmed = rawLine.slice(0, cut).trim();
        if (!trimmed) continue;

        // Ignore outer (module ...) wrappers if user writes them
        if (/^\(?module\)?$/i.test(trimmed) || trimmed === ')') continue;

        // data 0x0000 "Hello"
        const dataMatch = trimmed.match(/^\(?data\s+(0x[0-9a-fA-F]+|\d+)\s+"([^"]*)"\)?$/i);
        if (dataMatch) {
            const addr = parseIntVal(dataMatch[1]) >>> 0;
            const str = dataMatch[2];
            for (let k = 0; k < str.length; k++) {
                if (addr + k < WASM_MEM_SIZE) dataInit[addr + k] = str.charCodeAt(k) & 0xff;
            }
            continue;
        }

        // global $name i32 = 42
        const globalMatch = trimmed.match(/^\(?global\s+(\$[A-Za-z0-9_]+)\s+(i32|f32)\s*(?:=\s*([^\s)]+))?\)?$/i);
        if (globalMatch) {
            const name = globalMatch[1];
            const type = globalMatch[2].toLowerCase() as WasmValType;
            const initStr = globalMatch[3] ?? '0';
            const init = type === 'f32' ? Math.fround(parseFloat(initStr) || 0) : parseIntVal(initStr);
            globals.push({ name, type, init });
            continue;
        }

        // func $name (param $x i32) (local $y i32)
        const funcMatch = trimmed.match(/^\(?func\s+(\$[A-Za-z0-9_]+)(.*)$/i);
        if (funcMatch) {
            if (currentFunc) {
                diagnostics.push({ line: lineNum, severity: 'error', message: `Previous function "${currentFunc.name}" was not closed with "end".` });
            }
            const name = funcMatch[1];
            const rest = funcMatch[2] || '';
            const params: { name: string; type: WasmValType }[] = [];
            const locals: { name: string; type: WasmValType }[] = [];

            const paramRe = /\(param\s+(\$[A-Za-z0-9_]+)\s+(i32|f32)\)/gi;
            let m: RegExpExecArray | null;
            while ((m = paramRe.exec(rest)) !== null) {
                params.push({ name: m[1], type: m[2].toLowerCase() as WasmValType });
            }
            const localRe = /\(local\s+(\$[A-Za-z0-9_]+)\s+(i32|f32)\)/gi;
            while ((m = localRe.exec(rest)) !== null) {
                locals.push({ name: m[1], type: m[2].toLowerCase() as WasmValType });
            }

            currentFunc = {
                name,
                startIndex: instructions.length,
                endIndex: instructions.length,
                params,
                locals
            };
            funcs[name] = currentFunc;
            blockStack = [{ kind: 'func', instIdx: -1, label: name }];
            continue;
        }

        // Strip optional surrounding parens on flat s-expression instructions
        const clean = trimmed.replace(/^\(/, '').replace(/\)$/, '').trim();
        const tokens = clean.split(/\s+/).filter(Boolean);
        if (tokens.length === 0) continue;

        const op = tokens[0].toLowerCase();
        const args = tokens.slice(1);

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown WebAssembly instruction "${tokens[0]}"` });
            continue;
        }

        // Auto-create implicit $main if user writes top-level instructions without func
        if (!currentFunc) {
            currentFunc = { name: '$main', startIndex: instructions.length, endIndex: instructions.length, params: [], locals: [] };
            funcs['$main'] = currentFunc;
            blockStack = [{ kind: 'func', instIdx: -1, label: '$main' }];
        }

        const idx = instructions.length;
        const inst: WasmInstruction = {
            index: idx,
            line: lineNum,
            op,
            args,
            raw: clean,
            funcName: currentFunc.name
        };

        if (op === 'block' || op === 'loop' || op === 'if') {
            const label = args[0]?.startsWith('$') ? args[0] : null;
            inst.label = label ?? undefined;
            blockStack.push({ kind: op, instIdx: idx, label });
            instructions.push(inst);
        } else if (op === 'else') {
            const top = blockStack[blockStack.length - 1];
            if (!top || top.kind !== 'if') {
                diagnostics.push({ line: lineNum, severity: 'error', message: '"else" without matching "if"' });
            } else {
                instructions[top.instIdx].matchElse = idx;
            }
            instructions.push(inst);
        } else if (op === 'end') {
            const top = blockStack.pop();
            if (!top) {
                diagnostics.push({ line: lineNum, severity: 'error', message: 'Unexpected "end" without matching block or func' });
                continue;
            }
            if (top.kind === 'func') {
                // Emit function return/end marker
                instructions.push(inst);
                currentFunc.endIndex = idx;
                currentFunc = null;
            } else {
                instructions[top.instIdx].matchEnd = idx;
                if (instructions[top.instIdx].matchElse !== undefined) {
                    instructions[instructions[top.instIdx].matchElse!].matchEnd = idx;
                }
                instructions.push(inst);
            }
        } else {
            instructions.push(inst);
        }
    }

    // Close implicit func if still open at EOF
    if (currentFunc) {
        if (blockStack.length > 1) {
            diagnostics.push({
                line: lines.length,
                severity: 'error',
                message: `Unclosed "${blockStack[blockStack.length - 1].kind}" block in ${currentFunc.name}`
            });
        }
        const idx = instructions.length;
        instructions.push({
            index: idx,
            line: lines.length,
            op: 'end',
            args: [],
            raw: 'end',
            funcName: currentFunc.name
        });
        currentFunc.endIndex = idx;
    }

    // Validate call targets
    for (const inst of instructions) {
        if (inst.op === 'call') {
            const target = inst.args[0] ?? '';
            if (!HOST_IMPORTS.has(target) && !(target in funcs)) {
                diagnostics.push({
                    line: inst.line,
                    severity: 'error',
                    message: `Undefined function "${target}"`
                });
            }
        }
    }

    const entryFunc = '$main' in funcs ? '$main' : Object.keys(funcs)[0] ?? '$main';

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        funcs,
        entryFunc,
        globals,
        dataInit,
        diagnostics,
        totalBytes: instructions.length * 2
    };
}

function makeCallFrame(func: WasmFuncDef, returnPc: number, stack: WasmValue[]): WasmCallFrame {
    const locals: Record<string, WasmValue> = {};
    const localOrder: string[] = [];

    // Pop params in reverse order from stack
    const popped: WasmValue[] = [];
    for (let i = 0; i < func.params.length; i++) {
        popped.unshift(stack.pop() ?? { type: func.params[func.params.length - 1 - i].type, value: 0 });
    }
    func.params.forEach((p, idx) => {
        locals[p.name] = popped[idx] ?? { type: p.type, value: 0 };
        localOrder.push(p.name);
    });
    for (const l of func.locals) {
        locals[l.name] = { type: l.type, value: 0 };
        localOrder.push(l.name);
    }

    return {
        funcName: func.name,
        returnPc,
        locals,
        localOrder,
        blocks: [],
        stackBase: stack.length
    };
}

export function createInitialWasmState(program: AssembledWasm): WasmState {
    const memory = new Uint8Array(WASM_MEM_SIZE);
    for (const [k, v] of Object.entries(program.dataInit)) {
        const addr = Number(k);
        if (addr >= 0 && addr < WASM_MEM_SIZE) memory[addr] = v & 0xff;
    }

    const globals: Record<string, WasmValue> = {};
    for (const g of program.globals) {
        globals[g.name] = { type: g.type, value: g.init };
    }

    const entry = program.funcs[program.entryFunc];
    const stack: WasmValue[] = [];
    const callStack: WasmCallFrame[] = entry ? [makeCallFrame(entry, -1, stack)] : [];

    return {
        pc: entry ? entry.startIndex : 0,
        stack,
        callStack,
        globals,
        memory,
        consoleOutput: '',
        cycles: 0,
        halted: !entry || program.instructions.length === 0,
        trapMessage: null,
        lastInst: null,
        lastChangedMem: null,
        lastChangedLocal: null,
        program
    };
}

export function cloneWasmState(s: WasmState): WasmState {
    const globals: Record<string, WasmValue> = {};
    for (const [k, v] of Object.entries(s.globals)) globals[k] = { ...v };
    return {
        ...s,
        stack: s.stack.map(v => ({ ...v })),
        callStack: s.callStack.map(f => {
            const locals: Record<string, WasmValue> = {};
            for (const [k, v] of Object.entries(f.locals)) locals[k] = { ...v };
            return {
                ...f,
                locals,
                localOrder: [...f.localOrder],
                blocks: f.blocks.map(b => ({ ...b }))
            };
        }),
        globals,
        memory: new Uint8Array(s.memory)
    };
}

function countTrailingZeros32(n: number): number {
    if (n === 0) return 32;
    let c = 0;
    let v = n >>> 0;
    while ((v & 1) === 0) { v >>>= 1; c++; }
    return c;
}

function popcnt32(n: number): number {
    let v = n >>> 0;
    let c = 0;
    while (v !== 0) {
        v &= v - 1;
        c++;
    }
    return c;
}

export function stepWasm(prev: WasmState): WasmState {
    if (prev.halted) return prev;
    const s = cloneWasmState(prev);
    s.lastChangedMem = null;
    s.lastChangedLocal = null;

    const frame = s.callStack[s.callStack.length - 1];
    const inst = s.program.instructions[s.pc];
    if (!frame || !inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = s.pc + 1;
    let targetPc = nextPc;

    const pushI32 = (v: number) => s.stack.push({ type: 'i32', value: v | 0 });
    const pushF32 = (v: number) => s.stack.push({ type: 'f32', value: Math.fround(v) });
    const popVal = (): WasmValue => s.stack.pop() ?? { type: 'i32', value: 0 };
    const popI32 = (): number => popVal().value | 0;
    const popF32 = (): number => Math.fround(popVal().value);

    const doBranch = (arg: string) => {
        if (arg.startsWith('$')) {
            for (let i = frame.blocks.length - 1; i >= 0; i--) {
                if (frame.blocks[i].label === arg) {
                    const b = frame.blocks[i];
                    if (b.kind === 'loop') {
                        frame.blocks = frame.blocks.slice(0, i + 1);
                        targetPc = b.startIndex + 1;
                    } else {
                        frame.blocks = frame.blocks.slice(0, i);
                        targetPc = b.endIndex + 1;
                    }
                    return;
                }
            }
            // Branching to function label returns
            const popped = s.callStack.pop();
            if (!popped || popped.returnPc < 0) s.halted = true;
            else targetPc = popped.returnPc;
        } else {
            const depth = parseIntVal(arg);
            if (depth >= frame.blocks.length) {
                const popped = s.callStack.pop();
                if (!popped || popped.returnPc < 0) s.halted = true;
                else targetPc = popped.returnPc;
            } else {
                const idx = frame.blocks.length - 1 - depth;
                const b = frame.blocks[idx];
                if (b.kind === 'loop') {
                    frame.blocks = frame.blocks.slice(0, idx + 1);
                    targetPc = b.startIndex + 1;
                } else {
                    frame.blocks = frame.blocks.slice(0, idx);
                    targetPc = b.endIndex + 1;
                }
            }
        }
    };

    const { op, args } = inst;

    switch (op) {
        case 'nop':
            break;
        case 'unreachable':
            s.halted = true;
            s.trapMessage = 'Trap: unreachable instruction executed';
            break;

        // Constants
        case 'i32.const':
            pushI32(parseIntVal(args[0] ?? '0'));
            break;
        case 'f32.const':
            pushF32(parseFloat(args[0] ?? '0') || 0);
            break;

        // i32 Arithmetic
        case 'i32.add': { const b = popI32(), a = popI32(); pushI32(a + b); break; }
        case 'i32.sub': { const b = popI32(), a = popI32(); pushI32(a - b); break; }
        case 'i32.mul': { const b = popI32(), a = popI32(); pushI32(Math.imul(a, b)); break; }
        case 'i32.div_s': {
            const b = popI32(), a = popI32();
            if (b === 0) { s.halted = true; s.trapMessage = 'Trap: integer divide by zero'; }
            else pushI32(Math.trunc(a / b));
            break;
        }
        case 'i32.div_u': {
            const b = popI32() >>> 0, a = popI32() >>> 0;
            if (b === 0) { s.halted = true; s.trapMessage = 'Trap: integer divide by zero'; }
            else pushI32(Math.floor(a / b));
            break;
        }
        case 'i32.rem_s': {
            const b = popI32(), a = popI32();
            if (b === 0) { s.halted = true; s.trapMessage = 'Trap: integer remainder by zero'; }
            else pushI32(a % b);
            break;
        }
        case 'i32.rem_u': {
            const b = popI32() >>> 0, a = popI32() >>> 0;
            if (b === 0) { s.halted = true; s.trapMessage = 'Trap: integer remainder by zero'; }
            else pushI32(a % b);
            break;
        }

        // i32 Bitwise
        case 'i32.and': { const b = popI32(), a = popI32(); pushI32(a & b); break; }
        case 'i32.or': { const b = popI32(), a = popI32(); pushI32(a | b); break; }
        case 'i32.xor': { const b = popI32(), a = popI32(); pushI32(a ^ b); break; }
        case 'i32.shl': { const b = popI32() & 31, a = popI32(); pushI32(a << b); break; }
        case 'i32.shr_s': { const b = popI32() & 31, a = popI32(); pushI32(a >> b); break; }
        case 'i32.shr_u': { const b = popI32() & 31, a = popI32(); pushI32(a >>> b); break; }
        case 'i32.rotl': { const b = popI32() & 31, a = popI32() >>> 0; pushI32(b === 0 ? a : (a << b) | (a >>> (32 - b))); break; }
        case 'i32.rotr': { const b = popI32() & 31, a = popI32() >>> 0; pushI32(b === 0 ? a : (a >>> b) | (a << (32 - b))); break; }
        case 'i32.clz': pushI32(Math.clz32(popI32())); break;
        case 'i32.ctz': pushI32(countTrailingZeros32(popI32())); break;
        case 'i32.popcnt': pushI32(popcnt32(popI32())); break;

        // i32 Comparisons
        case 'i32.eqz': pushI32(popI32() === 0 ? 1 : 0); break;
        case 'i32.eq': { const b = popI32(), a = popI32(); pushI32(a === b ? 1 : 0); break; }
        case 'i32.ne': { const b = popI32(), a = popI32(); pushI32(a !== b ? 1 : 0); break; }
        case 'i32.lt_s': { const b = popI32(), a = popI32(); pushI32(a < b ? 1 : 0); break; }
        case 'i32.lt_u': { const b = popI32() >>> 0, a = popI32() >>> 0; pushI32(a < b ? 1 : 0); break; }
        case 'i32.gt_s': { const b = popI32(), a = popI32(); pushI32(a > b ? 1 : 0); break; }
        case 'i32.gt_u': { const b = popI32() >>> 0, a = popI32() >>> 0; pushI32(a > b ? 1 : 0); break; }
        case 'i32.le_s': { const b = popI32(), a = popI32(); pushI32(a <= b ? 1 : 0); break; }
        case 'i32.le_u': { const b = popI32() >>> 0, a = popI32() >>> 0; pushI32(a <= b ? 1 : 0); break; }
        case 'i32.ge_s': { const b = popI32(), a = popI32(); pushI32(a >= b ? 1 : 0); break; }
        case 'i32.ge_u': { const b = popI32() >>> 0, a = popI32() >>> 0; pushI32(a >= b ? 1 : 0); break; }

        // f32 Arithmetic & Comparisons
        case 'f32.add': { const b = popF32(), a = popF32(); pushF32(a + b); break; }
        case 'f32.sub': { const b = popF32(), a = popF32(); pushF32(a - b); break; }
        case 'f32.mul': { const b = popF32(), a = popF32(); pushF32(a * b); break; }
        case 'f32.div': { const b = popF32(), a = popF32(); pushF32(a / b); break; }
        case 'f32.sqrt': pushF32(Math.sqrt(popF32())); break;
        case 'f32.abs': pushF32(Math.abs(popF32())); break;
        case 'f32.neg': pushF32(-popF32()); break;
        case 'f32.min': { const b = popF32(), a = popF32(); pushF32(Math.min(a, b)); break; }
        case 'f32.max': { const b = popF32(), a = popF32(); pushF32(Math.max(a, b)); break; }
        case 'f32.eq': { const b = popF32(), a = popF32(); pushI32(a === b ? 1 : 0); break; }
        case 'f32.ne': { const b = popF32(), a = popF32(); pushI32(a !== b ? 1 : 0); break; }
        case 'f32.lt': { const b = popF32(), a = popF32(); pushI32(a < b ? 1 : 0); break; }
        case 'f32.gt': { const b = popF32(), a = popF32(); pushI32(a > b ? 1 : 0); break; }
        case 'f32.le': { const b = popF32(), a = popF32(); pushI32(a <= b ? 1 : 0); break; }
        case 'f32.ge': { const b = popF32(), a = popF32(); pushI32(a >= b ? 1 : 0); break; }
        case 'f32.convert_i32_s': pushF32(popI32()); break;
        case 'i32.trunc_f32_s': pushI32(Math.trunc(popF32())); break;

        // Parametric
        case 'drop': popVal(); break;
        case 'select': {
            const cond = popI32();
            const val2 = popVal();
            const val1 = popVal();
            s.stack.push(cond !== 0 ? val1 : val2);
            break;
        }

        // Locals & Globals
        case 'local.get': {
            const key = args[0] ?? '';
            const val = frame.locals[key] ?? { type: 'i32', value: 0 };
            s.stack.push({ ...val });
            break;
        }
        case 'local.set': {
            const key = args[0] ?? '';
            const val = popVal();
            if (!(key in frame.locals)) frame.localOrder.push(key);
            frame.locals[key] = val;
            s.lastChangedLocal = key;
            break;
        }
        case 'local.tee': {
            const key = args[0] ?? '';
            const top = s.stack[s.stack.length - 1] ?? { type: 'i32', value: 0 };
            if (!(key in frame.locals)) frame.localOrder.push(key);
            frame.locals[key] = { ...top };
            s.lastChangedLocal = key;
            break;
        }
        case 'global.get': {
            const key = args[0] ?? '';
            const val = s.globals[key] ?? { type: 'i32', value: 0 };
            s.stack.push({ ...val });
            break;
        }
        case 'global.set': {
            const key = args[0] ?? '';
            s.globals[key] = popVal();
            break;
        }

        // Linear Memory
        case 'memory.size':
            pushI32(1);
            break;
        case 'i32.load': {
            const addr = popI32() >>> 0;
            if (addr + 3 < WASM_MEM_SIZE) {
                const v = s.memory[addr] | (s.memory[addr + 1] << 8) | (s.memory[addr + 2] << 16) | (s.memory[addr + 3] << 24);
                pushI32(v);
            } else {
                s.halted = true;
                s.trapMessage = `Trap: out-of-bounds memory access at 0x${addr.toString(16)}`;
            }
            break;
        }
        case 'i32.store': {
            const v = popI32() >>> 0;
            const addr = popI32() >>> 0;
            if (addr + 3 < WASM_MEM_SIZE) {
                s.memory[addr] = v & 0xff;
                s.memory[addr + 1] = (v >>> 8) & 0xff;
                s.memory[addr + 2] = (v >>> 16) & 0xff;
                s.memory[addr + 3] = (v >>> 24) & 0xff;
                s.lastChangedMem = addr;
            } else {
                s.halted = true;
                s.trapMessage = `Trap: out-of-bounds memory write at 0x${addr.toString(16)}`;
            }
            break;
        }
        case 'i32.load8_u': {
            const addr = popI32() >>> 0;
            if (addr < WASM_MEM_SIZE) pushI32(s.memory[addr]);
            else { s.halted = true; s.trapMessage = `Trap: out-of-bounds memory read at 0x${addr.toString(16)}`; }
            break;
        }
        case 'i32.load8_s': {
            const addr = popI32() >>> 0;
            if (addr < WASM_MEM_SIZE) pushI32((s.memory[addr] << 24) >> 24);
            else { s.halted = true; s.trapMessage = `Trap: out-of-bounds memory read at 0x${addr.toString(16)}`; }
            break;
        }
        case 'i32.store8': {
            const v = popI32() & 0xff;
            const addr = popI32() >>> 0;
            if (addr < WASM_MEM_SIZE) {
                s.memory[addr] = v;
                s.lastChangedMem = addr;
            } else {
                s.halted = true;
                s.trapMessage = `Trap: out-of-bounds memory write at 0x${addr.toString(16)}`;
            }
            break;
        }
        case 'f32.load': {
            const addr = popI32() >>> 0;
            if (addr + 3 < WASM_MEM_SIZE) {
                const bits = (s.memory[addr] | (s.memory[addr + 1] << 8) | (s.memory[addr + 2] << 16) | (s.memory[addr + 3] << 24)) >>> 0;
                pushF32(wasmBitsToFloat(bits));
            } else {
                s.halted = true;
                s.trapMessage = `Trap: out-of-bounds memory read at 0x${addr.toString(16)}`;
            }
            break;
        }
        case 'f32.store': {
            const bits = wasmFloatToBits(popF32());
            const addr = popI32() >>> 0;
            if (addr + 3 < WASM_MEM_SIZE) {
                s.memory[addr] = bits & 0xff;
                s.memory[addr + 1] = (bits >>> 8) & 0xff;
                s.memory[addr + 2] = (bits >>> 16) & 0xff;
                s.memory[addr + 3] = (bits >>> 24) & 0xff;
                s.lastChangedMem = addr;
            } else {
                s.halted = true;
                s.trapMessage = `Trap: out-of-bounds memory write at 0x${addr.toString(16)}`;
            }
            break;
        }

        // Control Flow
        case 'block':
        case 'loop':
            frame.blocks.push({
                kind: op,
                label: inst.label ?? null,
                startIndex: inst.index,
                endIndex: inst.matchEnd ?? nextPc,
                stackHeight: s.stack.length
            });
            break;
        case 'if': {
            const cond = popI32();
            if (cond !== 0) {
                frame.blocks.push({
                    kind: 'if',
                    label: inst.label ?? null,
                    startIndex: inst.index,
                    endIndex: inst.matchEnd ?? nextPc,
                    stackHeight: s.stack.length
                });
            } else if (inst.matchElse !== undefined) {
                frame.blocks.push({
                    kind: 'if',
                    label: inst.label ?? null,
                    startIndex: inst.matchElse,
                    endIndex: inst.matchEnd ?? nextPc,
                    stackHeight: s.stack.length
                });
                targetPc = inst.matchElse + 1;
            } else {
                targetPc = (inst.matchEnd ?? nextPc) + 1;
            }
            break;
        }
        case 'else': {
            // Reached else from the end of the true-branch -> jump past matching end
            frame.blocks.pop();
            targetPc = (inst.matchEnd ?? nextPc) + 1;
            break;
        }
        case 'end': {
            if (frame.blocks.length > 0) {
                frame.blocks.pop();
            } else {
                const popped = s.callStack.pop();
                if (!popped || popped.returnPc < 0) {
                    s.halted = true;
                } else {
                    targetPc = popped.returnPc;
                }
            }
            break;
        }
        case 'br':
            doBranch(args[0] ?? '0');
            break;
        case 'br_if': {
            const cond = popI32();
            if (cond !== 0) doBranch(args[0] ?? '0');
            break;
        }
        case 'return': {
            const popped = s.callStack.pop();
            if (!popped || popped.returnPc < 0) {
                s.halted = true;
            } else {
                targetPc = popped.returnPc;
            }
            break;
        }
        case 'call': {
            const target = args[0] ?? '';
            if (target === '$print_i32') {
                s.consoleOutput += `${popI32()}\n`;
            } else if (target === '$print_f32') {
                s.consoleOutput += `${Number(popF32().toFixed(4))}\n`;
            } else if (target === '$print_char') {
                s.consoleOutput += String.fromCharCode(popI32() & 0xff);
            } else {
                const fn = s.program.funcs[target];
                if (fn) {
                    s.callStack.push(makeCallFrame(fn, nextPc, s.stack));
                    targetPc = fn.startIndex;
                }
            }
            break;
        }
    }

    s.pc = targetPc;
    s.cycles += 1;
    return s;
}
