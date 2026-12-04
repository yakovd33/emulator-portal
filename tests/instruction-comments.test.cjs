const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceText = fs.readFileSync(path.join(__dirname, '../assets/js/studio.js'), 'utf8');
const start = sourceText.indexOf('function describeCommentOperand(');
const end = sourceText.indexOf('function updateCommentButton()', start);
assert.ok(start !== -1 && end !== -1);
const countStart = sourceText.indexOf('function getExpectedOperandCount(');
const countEnd = sourceText.indexOf('function opcodeSignatureByte(', countStart);
assert.ok(countStart !== -1 && countEnd !== -1);

function run(value, selectionStart, selectionEnd) {
    const messages = [];
    let changes = 0;
    const context = { showToast: message => messages.push(message), onCodeChanged: () => changes++ };
    vm.createContext(context);
    vm.runInContext(sourceText.slice(countStart, countEnd) + sourceText.slice(start, end), context);
    const textarea = {
        value, selectionStart, selectionEnd, focus() {},
        setRangeText(replacement, from, to) { this.value = this.value.slice(0, from) + replacement + this.value.slice(to); }
    };
    context.commentSelectedLines(textarea);
    return { value: textarea.value, changes, messages };
}

test('comments selected instructions and directives but leaves existing comments alone', () => {
    const code = 'ORG 0\nLOOP: MOV A, #01H\nINC A ; existing\n\nDJNZ R0, LOOP\nEND';
    const result = run(code, code.indexOf('LOOP:'), code.indexOf('\nEND') + 1);
    assert.equal(result.value, 'ORG 0\nLOOP: MOV A, #01H ; Copy value 01H to A\nINC A ; existing\n\nDJNZ R0, LOOP ; Decrease R0 and jump to LOOP if not zero\nEND');
    assert.equal(result.changes, 1);
});

test('a selection ending at the next line does not comment that line', () => {
    const code = 'MOV A, #1\nINC A\nRET';
    assert.equal(run(code, 1, code.indexOf('\n') + 1).value,
        'MOV A, #1 ; Copy value 1 to A\nINC A\nRET');
});

test('unsupported or already commented lines remain unchanged', () => {
    const code = 'LABEL:\nMOV A, #1 ; keep\nINVALID A';
    const result = run(code, 0, code.length);
    assert.equal(result.value, code);
    assert.equal(result.changes, 0);
    assert.match(result.messages[0], /No uncommented commands/);
});

test('explains operands, branches, indirect memory and directives', () => {
    const code = 'ORG 30H\nVALUE EQU 2\nMOV @R0, #10H\nADD A, R1\nCJNE A, #20H, LOOP\nMOVX A, @DPTR\nDB 10H, 20H\nEND';
    assert.equal(run(code, 0, code.length).value,
        'ORG 30H ; Set the code address to 30H\nVALUE EQU 2 ; Define VALUE as 2\nMOV @R0, #10H ; Copy value 10H to RAM at the address in R0\nADD A, R1 ; Add R1 to A\nCJNE A, #20H, LOOP ; Compare A with value 20H and jump to LOOP if unequal\nMOVX A, @DPTR ; Copy external RAM at the address in DPTR to A\nDB 10H, 20H ; Store bytes 10H, 20H in code memory\nEND ; End the program');
});
