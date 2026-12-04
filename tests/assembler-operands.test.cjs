const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceText = fs.readFileSync(path.join(__dirname, '../assets/js/studio.js'), 'utf8');
function section(start, end) {
    const first = sourceText.indexOf(start);
    const last = sourceText.indexOf(end, first);
    assert.ok(first !== -1 && last !== -1);
    return sourceText.slice(first, last);
}
const context = {
    cpu: { rom: new Uint8Array(65536) },
    hex4: value => (value & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')
};
vm.createContext(context);
vm.runInContext(
    section('const PRESETS =', '// 2. ARCHITECTURE') +
    section('const SFR_LIST =', 'const PSW_META =') +
    section('function parseNumber(', '// 9. 8051 CPU EXECUTION ENGINE'),
    context
);
const presets = vm.runInContext('PRESETS', context);
function errors(source) {
    return Array.from(context.assembleAndLint(source).diagnostics).filter(d => d.severity === 'error');
}

test('reports each unrecognized data operand and blocks execution', () => {
    const result = context.assembleAndLint('mov eddasf3e, dfr\nEND');
    const problems = Array.from(result.diagnostics).filter(d => d.severity === 'error');
    assert.equal(problems.length, 2);
    assert.match(problems[0].msg, /EDDASF3E/);
    assert.match(problems[1].msg, /DFR/);
    assert.ok(problems.every(d => d.line === 1));
    context.cpu.assembled = result;
    let stopped = false;
    context.stopExecution = () => { stopped = true; };
    context.showToast = () => {};
    vm.runInContext(section('function stepInstruction()', 'function updateStepBackButton()'), context);
    assert.equal(context.stepInstruction(), false);
    assert.equal(stopped, true);
});

test('accepts EQU symbols, real registers, direct addresses and forward branch labels', () => {
    const source = 'MOV A, value\nMOV value, #12H\nVALUE EQU 30H\nCJNE A, #0, done\nSJMP $\ndone: MOV P1, A\nEND';
    assert.deepEqual(errors(source), []);
    assert.match(errors('MOV A, missing\nEND')[0].msg, /MISSING/);
    assert.match(errors('SJMP missing\nEND')[0].msg, /Undefined jump\/call label/);
});

test('accepts supported numeric literals and INC ACC with the correct size', () => {
    const source = 'MOV A, #255\nMOV A, #0x10\nMOV A, #1001B\nMOV A, #0B1H\nINC ACC\nEND';
    const result = context.assembleAndLint(source);
    assert.deepEqual(Array.from(result.diagnostics), []);
    assert.deepEqual(
        Array.from(result.instructions.slice(0, 4), inst => context.parseNumber(inst.ops[1].slice(1), result.symbols)),
        [255, 0x10, 9, 0xB1]
    );
    assert.equal(result.instructions[4].size, 2);
});

test('warns on each non-comment line after END without assembling it', () => {
    const source = 'MOV A, #255\nEND\n\n; a comment\nMOV A, #99H ; ignored\nLATE: NOP\n';
    const result = context.assembleAndLint(source);
    const diagnostics = Array.from(result.diagnostics);
    assert.deepEqual(diagnostics.map(d => d.line), [5, 6]);
    assert.ok(diagnostics.every(d => d.severity === 'warning' && /after END is ignored/.test(d.msg)));
    assert.equal(result.instructions.length, 1);
    assert.equal(result.labels.LATE, undefined);
    assert.deepEqual(Array.from(context.assembleAndLint('MOV A, #99H ; END is not a directive\nEND\n; comment\n').diagnostics), []);
});

test('accepts valid bit operands and reports invalid ones', () => {
    const source = 'SETB P1.0\nCLR C\nMOV C, P1.0\nMOV 20H.3, C\nANL C, /P1.0\nORL C, CY\nJB CY, done\ndone: NOP\nEND';
    assert.deepEqual(errors(source), []);
    assert.match(errors('MOV C, unknown\nEND')[0].msg, /Invalid bit address/);
    assert.match(errors('ANL C, unknown\nEND')[0].msg, /Invalid bit address/);
});

test('validates numeric SFR bits against defined bit-addressable registers', () => {
    const valid = [
        'CLR 80H', 'CLR 81H', 'CLR 87H', 'SETB 89H', 'CLR 99H',
        'SETB 0AFH', 'SETB 0F7H', 'CLR P0.1', 'SETB 88H.1'
    ];
    assert.deepEqual(errors(valid.join('\n') + '\nEND'), []);
    const invalid = [
        'CLR SP.0', 'CLR TMOD.0', 'CLR 81H.0', 'CLR 0C0H', 'CLR 0C7H',
        'CLR 0C8H', 'CLR 0D8H', 'CLR 0E8H', 'CLR 0F8H', 'CLR 0FFH',
        'CLR 0C0H.0', 'MOV C, 0F8H', 'JB 0DFH, TARGET'
    ];
    for (const instruction of invalid) {
        assert.match(errors(instruction + '\nTARGET: NOP\nEND')[0].msg, /Invalid bit address/, instruction);
    }

    context.cpu.sfr = new Uint8Array(256);
    context.cpu.lastChanged = { sfr: {} };
    context.cpu.sfr[0x80] = 0xFF;
    context.cpu.sfr[0x81] = 7;
    context.writeBit(context.parseBitSpec('81H'), 0);
    assert.equal(context.cpu.sfr[0x80], 0xFD);
    assert.equal(context.cpu.sfr[0x81], 7);
});

test('allows complemented bits only for ANL C and ORL C', () => {
    const invalid = [
        'MOV C, /20H.0', 'MOV /P1.0, C', 'SETB /20H.0', 'CLR /P1.0',
        'CPL /CY', 'JB /20H.0, TARGET', 'JNB /P1.0, TARGET', 'JBC /20H.2, TARGET'
    ];
    for (const instruction of invalid) {
        assert.match(errors(instruction + '\nTARGET: NOP\nEND')[0].msg, /Complemented bit operands/, instruction);
    }
    assert.deepEqual(errors('ANL C, /20H.1\nORL C, /P1.7\nMOV 20H.0, C\nEND'), []);
    for (const instruction of ['SETB 20H.1extra', 'MOV C, P1.0xyz', 'ANL C, /P1.7x']) {
        assert.match(errors(instruction + '\nEND')[0].msg, /Invalid bit address/, instruction);
    }
});

test('accepts the supplied bit operations and exact branch boundaries', () => {
    const source = [
        'ORG 0100H', 'BACK_TARGET: NOP', 'ORG 017EH', 'SJMP BACK_TARGET',
        'ORG 07FEH', 'AJMP PAGE1_OK', 'ORG 0800H', 'PAGE1_OK: NOP',
        'ORG 0200H', 'MOV 20H.0, C', 'ANL C, /20H.1', 'ORL C, /P1.7',
        'JBC 20H.2, LOCAL_OK', 'MOV C, /20H.0', 'CJNE A, 30H, LOCAL_OK',
        'CJNE R7, #55H, LOCAL_OK', 'DJNZ 30H, LOCAL_OK', 'DJNZ ACC, LOCAL_OK',
        'PUSH 07H', 'POP 08H', 'LOCAL_OK: NOP', 'END'
    ].join('\n');
    const diagnostics = errors(source);
    assert.equal(diagnostics.length, 1);
    assert.equal(diagnostics[0].line, 14);
    assert.match(diagnostics[0].msg, /Complemented bit operands/);
});

test('rejects invalid 8051 operand combinations', () => {
    const invalid = [
        'MOV R0, R1', 'MOV R2, R7', 'MOV @R0, @R1',
        'ADD R0, A', 'ADD R1, #05H', 'SUBB B, #02H',
        'XRL R3, #0FFH', 'DEC DPTR', 'PUSH A', 'PUSH R0', 'PUSH #05H'
    ];
    for (const instruction of invalid) {
        assert.match(errors(instruction + '\nEND')[0].msg, /Invalid operands/, instruction);
    }
});

test('rejects invalid indexed, exchange, rotate and conditional-jump forms', () => {
    const invalid = [
        'MOVC A, @DPTR', 'MOVC @A+DPTR, A',
        'MOVX R0, @DPTR', 'MOVX 30H, @DPTR',
        'XCH R0, R1', 'XCH A, #05H', 'XCHD A, R0', 'XCHD A, 30H',
        'RL R0', 'SWAP R0', 'DA R0', 'DA 30H',
        'DJNZ @R0, TARGET', 'CJNE @R0, @R1, TARGET', 'CJNE 30H, #10H, TARGET'
    ];
    for (const instruction of invalid) {
        const diagnostics = errors(instruction + '\nTARGET: NOP\nEND');
        assert.ok(diagnostics.some(d => d.line === 1 && /Invalid operands/.test(d.msg)), instruction);
    }
});

test('accepts valid indexed, exchange, rotate and conditional-jump forms', () => {
    const valid = [
        'MOVC A, @A+DPTR', 'MOVC A, @A+PC',
        'MOVX A, @DPTR', 'MOVX @DPTR, A', 'MOVX A, @R0', 'MOVX @R1, A',
        'XCH A, R0', 'XCH A, 30H', 'XCH A, @R1', 'XCHD A, @R0',
        'RL A', 'RLC A', 'RR A', 'RRC A', 'SWAP A', 'DA A',
        'DJNZ R0, TARGET', 'DJNZ 30H, TARGET',
        'CJNE A, #10H, TARGET', 'CJNE A, 30H, TARGET',
        'CJNE R0, #10H, TARGET', 'CJNE @R1, #10H, TARGET'
    ];
    for (const instruction of valid) {
        assert.deepEqual(errors(instruction + '\nTARGET: NOP\nEND'), [], instruction);
    }
});

test('accepts valid data, stack and bit operand forms', () => {
    const source = [
        'DATA EQU 30H', 'MOV R0, DATA', 'MOV DATA, R1', 'MOV @R0, DATA',
        'MOV DATA, @R1', 'MOV DATA, 31H', 'MOV DPTR, #1234H',
        'ADD A, R0', 'SUBB A, #02H', 'XRL A, R3', 'XRL DATA, #0FFH',
        'ANL C, /P1.0', 'DEC R0', 'PUSH ACC', 'PUSH B', 'POP B', 'POP DATA', 'END'
    ].join('\n');
    assert.deepEqual(errors(source), []);
});

test('requires indexed JMP while accepting the supplied valid instructions', () => {
    const source = [
        'ORG 0002H', 'NOP', 'MOV 30H, 40H', 'MOV @R0, 30H', 'MOV 30H, @R1',
        'MOV @R0, #05H', 'MOV A, #255', 'MOVC A, @A+DPTR', 'MOVC A, @A+PC',
        'MOVX A, @R0', 'MOVX @DPTR, A', 'XCH A, 30H', 'INC ACC',
        'SETB TCON.4', 'PUSH ACC', 'POP B', 'JMP @DPTR', 'END'
    ].join('\n');
    const diagnostics = errors(source);
    assert.equal(diagnostics.length, 1);
    assert.equal(diagnostics[0].line, 17);
    assert.match(diagnostics[0].msg, /Use JMP @A\+DPTR/);
    for (const operand of ['@A+PC', 'DPTR', 'A', '@R0', '30H']) {
        assert.match(errors(`JMP ${operand}\nEND`)[0].msg, /Use JMP @A\+DPTR/, operand);
    }
    assert.deepEqual(errors('JMP @A+DPTR\nEND'), []);
});

test('accepts and executes direct, indirect and immediate MOV forms', () => {
    const execution = {
        stopExecution() {}, showToast() {}, updateStepBackButton() {},
        renderAll() {}, scrollToActiveLine() {}
    };
    vm.createContext(execution);
    vm.runInContext(
        section('const PRESETS =', '// 2. ARCHITECTURE') +
        section('const SFR_LIST =', 'const PSW_META =') +
        section('const cpu =', '// 7. NUMBER, OPERAND') +
        section('function parseNumber(', '// 9. 8051 CPU EXECUTION ENGINE') +
        section('function readOperandValue(', 'function updateStepBackButton()'),
        execution
    );
    const result = vm.runInContext(`(function () {
        cpu.assembled = assembleAndLint([
            'MOV R0, #40H', 'MOV R1, #41H', 'MOV 30H, #0ABH', 'MOV 41H, #0CDH',
            'MOV @R0, 30H', 'MOV 30H, @R1', 'MOV 30H, #05H', 'MOV @R0, #05H', 'END'
        ].join('\\n'));
        if (cpu.assembled.diagnostics.length) throw new Error('Unexpected assembly diagnostics');
        var sizes = cpu.assembled.instructions.slice(4).map(function (inst) { return inst.size; });
        resetCPU();
        for (var i = 0; i < 4; i++) if (!stepInstruction()) throw new Error('Setup failed');
        var values = [];
        for (var j = 0; j < 4; j++) {
            if (!stepInstruction()) throw new Error('MOV failed');
            values.push([cpu.ram[0x30], cpu.ram[0x40]]);
        }
        return { sizes: sizes, values: values };
    })()`, execution);
    assert.deepEqual(Array.from(result.sizes), [2, 2, 3, 2]);
    assert.deepEqual(Array.from(result.values, value => Array.from(value)), [
        [0xAB, 0xAB], [0xCD, 0xAB], [0x05, 0xAB], [0x05, 0x05]
    ]);
});

test('accepts and executes the supplied exchange, bit, memory and branch controls', () => {
    const execution = {
        stopExecution() {}, showToast() {}, updateStepBackButton() {},
        renderAll() {}, scrollToActiveLine() {}
    };
    vm.createContext(execution);
    vm.runInContext(
        section('const PRESETS =', '// 2. ARCHITECTURE') +
        section('const SFR_LIST =', 'const PSW_META =') +
        section('const cpu =', '// 7. NUMBER, OPERAND') +
        section('function parseNumber(', '// 9. 8051 CPU EXECUTION ENGINE') +
        section('function readOperandValue(', 'function updateStepBackButton()'),
        execution
    );
    const result = vm.runInContext(`(function () {
        cpu.assembled = assembleAndLint([
            'MOV R0, #40H', 'MOV R1, #41H', 'MOV A, #11H', 'MOV 30H, #22H', 'MOV 40H, #33H',
            'XCH A, 30H', 'XCH A, @R0', 'JNB P1.0, OK_LBL',
            'SETB TCON.4', 'CLR SCON.1', 'SETB IE.7',
            'MOVX A, @R0', 'MOVX @R1, A', 'MOVC A, @A+PC',
            'CJNE @R0, #10H, OK_LBL', 'NOP', 'OK_LBL: SJMP $', 'END'
        ].join('\\n'));
        if (cpu.assembled.diagnostics.length) throw new Error('Unexpected assembly diagnostics');
        var sizes = cpu.assembled.instructions.slice(5).map(function (inst) { return inst.size; });
        var jnb = cpu.assembled.instructions[7].addr;
        var movc = cpu.assembled.instructions[13].addr;
        var label = cpu.assembled.labels.OK_LBL;
        resetCPU();
        cpu.sfr[0x98] = 0xFF;
        cpu.xram[0x40] = 0xAA;
        cpu.rom[movc + 1 + 0xAA] = 0xBB;
        function step() { if (!stepInstruction()) throw new Error('Execution stopped'); }
        for (var i = 0; i < 5; i++) step();
        step();
        var directExchange = [cpu.sfr[0xE0], cpu.ram[0x30]];
        step();
        var indirectExchange = [cpu.sfr[0xE0], cpu.ram[0x40]];
        cpu.sfr[0x90] = 0;
        step();
        var taken = cpu.pc;
        cpu.pc = jnb;
        cpu.sfr[0x90] = 0xFF;
        step();
        var notTaken = cpu.pc;
        step(); step(); step();
        var bits = [cpu.sfr[0x88], cpu.sfr[0x98], cpu.sfr[0xA8]];
        step(); step();
        var external = [cpu.sfr[0xE0], cpu.xram[0x41]];
        step();
        var codeByte = cpu.sfr[0xE0];
        step();
        var cjne = [cpu.pc, getFlag(7)];
        step();
        var selfJump = cpu.pc;
        return { sizes: sizes, directExchange: directExchange, indirectExchange: indirectExchange,
            taken: taken, notTaken: notTaken, jnb: jnb, label: label, bits: bits,
            external: external, codeByte: codeByte, cjne: cjne, selfJump: selfJump };
    })()`, execution);
    assert.deepEqual(Array.from(result.sizes), [2, 1, 3, 2, 2, 2, 1, 1, 1, 3, 1, 2]);
    assert.deepEqual(Array.from(result.directExchange), [0x22, 0x11]);
    assert.deepEqual(Array.from(result.indirectExchange), [0x33, 0x22]);
    assert.equal(result.taken, result.label);
    assert.equal(result.notTaken, result.jnb + 3);
    assert.deepEqual(Array.from(result.bits), [0x10, 0xFD, 0x80]);
    assert.deepEqual(Array.from(result.external), [0xAA, 0xAA]);
    assert.equal(result.codeByte, 0xBB);
    assert.deepEqual(Array.from(result.cjne), [result.label, 0]);
    assert.equal(result.selfJump, result.label);
});

test('reports duplicate labels even when the first label is at address zero', () => {
    const result = errors('DUP_LABEL:\n        NOP\ndup_label:\n        NOP\nEND');
    assert.equal(result.length, 1);
    assert.equal(result[0].line, 3);
    assert.match(result[0].msg, /Duplicate label "DUP_LABEL"/);
});

test('reports the errors in the supplied mixed-invalid program', () => {
    const lines = [
        'ORG 0000H', '        SJMP FAR_FORWARD', '        JC FAR_FORWARD',
        '        DJNZ R0, FAR_FORWARD', '', '        ORG 0090H', 'FAR_FORWARD:',
        '        NOP', '', '        ORG 0150H', '        SJMP FAR_BACKWARD', '',
        '        ORG 07FCH', '        AJMP PAGE1_TARGET', '        ACALL PAGE1_TARGET',
        '', '        ORG 0800H', 'PAGE1_TARGET:', '        RET', '',
        'COUNT   EQU', '123BAD  EQU 10H', 'MOV     EQU 20H', 'A       EQU 30H',
        'VAL1    EQU 10H', 'VAL1    EQU 20H', 'MY_BIT  BIT 100H', 'MY_DATA DATA 100H',
        '', '        ORG 0900H', '        DB 256', '        DB -129',
        '        DB \"UNTERMINATED', '        DW 10000H', '        DB', '',
        '        ORG 0900H', '        NOP', '', '        MOV A, #05H extra',
        "        MOV A, #'AB'", "        MOV A, #''", '        ADD A, (R0)',
        '        MOV A, [30H]', '        LBL_NO_COLON', '        :', '        END EXTRA_TOKEN'
    ];
    const diagnostics = errors(lines.join('\n'));
    const expectedLines = [2, 3, 4, 11, 14, 21, 22, 23, 24, 26, 27, 28, 31, 32, 33, 34, 35, 40, 41, 42, 43, 44, 45, 46, 47];
    for (const line of expectedLines) {
        assert.ok(diagnostics.some(d => d.line === line), `No error on line ${line}: ${lines[line - 1]}`);
    }
    assert.ok(!diagnostics.some(d => d.line === 15), 'ACALL at 07FEH targets the page of the next instruction');
});

test('checks 2KB page and relative jump boundaries using the next instruction', () => {
    assert.match(errors('ORG 07FCH\nAJMP TARGET\nORG 0800H\nTARGET: NOP\nEND')[0].msg, /same 2KB page/);
    assert.deepEqual(errors('ORG 07FEH\nACALL TARGET\nORG 0800H\nTARGET: RET\nEND'), []);
    assert.deepEqual(errors('ORG 0100H\nSJMP 0180H\nEND'), []);
    assert.deepEqual(errors('ORG 0100H\nSJMP 0181H\nEND'), []);
    assert.match(errors('ORG 0100H\nSJMP 0182H\nEND')[0].msg, /out of range/);
    assert.deepEqual(errors('ORG 0100H\nLOOP: NOP\nORG 017EH\nSJMP LOOP\nEND'), []);
    assert.match(errors('ORG 0100H\nLOOP: NOP\nORG 017FH\nSJMP LOOP\nEND')[0].msg, /out of range/);
    assert.deepEqual(errors('ORG 0FFFEH\nSJMP 0000H\nEND'), []);
});

test('reports ROM overflow and out-of-range jump targets in the supplied example', () => {
    const source = 'ORG 0FFFFH\n\nMOV A, #01H\n\nORG 0200H\n\nLJMP 10000H';
    const diagnostics = errors(source);
    assert.equal(diagnostics.length, 2);
    assert.equal(diagnostics[0].line, 3);
    assert.match(diagnostics[0].msg, /ROM address space/);
    assert.equal(diagnostics[1].line, 7);
    assert.match(diagnostics[1].msg, /outside the 16-bit code address space/);
});

test('accepts code ending at FFFFH but rejects bytes past it without wrapping', () => {
    assert.deepEqual(errors('ORG 0FFFFH\nNOP\nEND'), []);
    assert.deepEqual(errors('ORG 0FFFEH\nMOV A, #01H\nEND'), []);
    assert.deepEqual(errors('ORG 0FFFFH\nDB 01H\nEND'), []);
    assert.deepEqual(errors('LJMP 0FFFFH\nEND'), []);
    assert.match(errors('ORG 0FFFFH\nNOP\nNOP\nEND')[0].msg, /ROM address space/);
    const result = context.assembleAndLint('ORG 0FFFFH\nDB 01H, 02H\nNOP\nORG 10H\nNOP\nEND');
    const diagnostics = Array.from(result.diagnostics).filter(d => d.severity === 'error');
    assert.deepEqual(diagnostics.map(d => d.line), [2, 3]);
    assert.ok(diagnostics.every(d => /ROM address space/.test(d.msg)));
    assert.equal(context.cpu.rom[0xFFFF], 1);
    assert.equal(context.cpu.rom[0], 0);
    assert.deepEqual(errors('ORG 0FFFFH\nNOP\nORG 0\nNOP\nEND'), []);
});

test('rejects duplicate and reserved symbols without overwriting the first definition', () => {
    const result = context.assembleAndLint('VAL EQU 30H\nVAL EQU 31H\nMOV EQU 20H\nA EQU 30H\nEND');
    const problems = Array.from(result.diagnostics).filter(d => d.severity === 'error');
    assert.equal(problems.length, 3);
    assert.equal(result.symbols.VAL, 0x30);
    assert.match(problems[0].msg, /Duplicate symbol/);
    assert.ok(problems.slice(1).every(d => /Reserved name/.test(d.msg)));
    assert.match(errors('VAL EQU 30H\nVAL: NOP\nEND')[0].msg, /Duplicate symbol/);
});

test('reports actual overlapping code bytes, but permits non-overlapping ORG reuse', () => {
    const problems = errors('ORG 0\nDB 11H, 22H\nORG 1\nNOP\nEND');
    assert.equal(problems.length, 1);
    assert.equal(problems[0].line, 4);
    assert.match(problems[0].msg, /0001H overlaps line 2/);
    assert.deepEqual(errors('ORG 0\nORG 0\nNOP\nEND'), []);
    assert.deepEqual(errors('ORG 0\nMOV C, P1.0\nORG 2\nMOV P1.0, C\nORG 4\nNOP\nEND'), []);
    const jumpOverlap = errors('ORG 0\nLJMP START\nORG 2\nNOP\nORG 0100H\nSTART: NOP\nEND');
    assert.equal(jumpOverlap.length, 1);
    assert.equal(jumpOverlap[0].line, 4);
    assert.match(jumpOverlap[0].msg, /0002H overlaps line 2/);
});

test('existing preset programs still assemble without errors', () => {
    for (const [name, source] of Object.entries(presets)) {
        assert.deepEqual(errors(source), [], name);
    }
});

test('the bubble sort preset still sorts RAM after replacing its invalid MOV form', () => {
    const execution = {
        stopExecution() {}, showToast() {}, updateStepBackButton() {},
        renderAll() {}, scrollToActiveLine() {}
    };
    vm.createContext(execution);
    vm.runInContext(
        section('const PRESETS =', '// 2. ARCHITECTURE') +
        section('const SFR_LIST =', 'const PSW_META =') +
        section('const cpu =', '// 7. NUMBER, OPERAND') +
        section('function parseNumber(', '// 9. 8051 CPU EXECUTION ENGINE') +
        section('function readOperandValue(', 'function updateStepBackButton()'),
        execution
    );
    const result = vm.runInContext(`(function () {
        cpu.assembled = assembleAndLint(PRESETS.bubble_sort);
        resetCPU();
        var steps = 0;
        while (cpu.assembled.addrToInst[cpu.pc].op !== 'SJMP' && steps++ < 1000) {
            if (!stepInstruction()) throw new Error('Execution stopped');
        }
        if (steps >= 1000) throw new Error('Sort did not finish');
        return Array.from(cpu.ram.slice(0x30, 0x34));
    })()`, execution);
    assert.deepEqual(Array.from(result), [0x09, 0x15, 0x38, 0x42]);
});
