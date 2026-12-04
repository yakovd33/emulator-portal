const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTs(relPath) {
    const source = fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
    }).outputText;
    const exportsObj = {};
    new Function('exports', compiled)(exportsObj);
    return exportsObj;
}

const {
    assembleSm83,
    createInitialSm83State,
    stepSm83,
    PRESETS_SM83,
    SM83_IO
} = loadTs('lib/emulators/sm83.ts');

function runToHalt(code, initFn, maxSteps = 5000) {
    const asm = assembleSm83(code);
    assert.equal(asm.ok, true, `Expected clean SM83 assembly, got: ${JSON.stringify(asm.diagnostics)}`);
    let state = createInitialSm83State(asm);
    if (initFn) initFn(state);
    let steps = 0;
    while (!state.halted && steps < maxSteps) {
        state = stepSm83(state);
        steps++;
    }
    assert.equal(state.halted, true);
    return state;
}

test('Game Boy / Sharp SM83: all 5 presets assemble cleanly and produce expected VRAM, OAM, HRAM, Joypad & Timer results', () => {
    const s1 = runToHalt(PRESETS_SM83.tile_smiley.code);
    assert.equal(s1.memory[0x8010], 0x3c);
    assert.equal(s1.memory[0x9842], 1);
    assert.equal(s1.memory[SM83_IO.BGP], 0xe4);

    const s2 = runToHalt(PRESETS_SM83.oam_sprites.code);
    assert.equal(s2.memory[0xfe00], 32);
    assert.equal(s2.memory[0xfe01], 32);
    assert.equal(s2.memory[0xfe02], 2);
    assert.equal(s2.memory[0xfe0c], 80); // 4th sprite Y = 32 + 3*16

    const s3 = runToHalt(PRESETS_SM83.swap_nibbles.code);
    assert.equal(s3.memory[0xff80], 0x1a);
    assert.equal(s3.memory[0xff81], 0x2b);
    assert.equal(s3.memory[0xff82], 0x3c);
    assert.equal(s3.memory[0xff83], 0x4d);
    assert.equal(s3.A, 0x1a);

    const s4 = runToHalt(PRESETS_SM83.joypad_input.code, st => {
        st.joypad.up = true;
        st.joypad.a = true;
    });
    // Up is bit 2 in D-pad (shifted to bit 6 => 0x40), A is bit 0 => 0x01
    assert.equal(s4.memory[0xff80], 0x41);

    const s5 = runToHalt(PRESETS_SM83.timer_counter.code);
    assert.ok(s5.memory[0xc000] >= 0xf0 || s5.memory[0xc001] > 0);
});

test('Game Boy / Sharp SM83: diagnostics catch unknown opcodes and undefined jump targets', () => {
    const bad = assembleSm83('FOOBAR A, $01\nJR NZ, MISSING_LBL');
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics.length, 2);
});

test('playable Gem Hunt responds to the joypad and can be won', () => {
    const asm = assembleSm83(PRESETS_SM83.gem_hunt.code);
    assert.equal(asm.ok, true, JSON.stringify(asm.diagnostics));
    let state = createInitialSm83State(asm);
    for (let i = 0; i < 150000 && !state.halted; i++) {
        const x = state.memory[0xfe01], y = state.memory[0xfe00];
        const targetX = state.memory[0xfe05], targetY = state.memory[0xfe04];
        state.joypad.right = x < targetX;
        state.joypad.left = x > targetX;
        state.joypad.down = y < targetY;
        state.joypad.up = y > targetY;
        state = stepSm83(state);
    }
    assert.equal(state.halted, true);
    assert.equal(state.memory[0xc000], 5);
    assert.equal(state.serialOutput, 'W');
    assert.equal(state.memory[0x9805], 2);
});

test('Meteor Dodge can be lost or won and responds to directional input', () => {
    const asm = assembleSm83(PRESETS_SM83.meteor_dodge.code);
    assert.equal(asm.ok, true, JSON.stringify(asm.diagnostics));
    let hit = createInitialSm83State(asm);
    for (let i = 0; i < 20000 && !hit.halted; i++) hit = stepSm83(hit);
    assert.equal(hit.halted, true);
    assert.equal(hit.serialOutput, 'X');

    let win = createInitialSm83State(asm);
    for (let i = 0; i < 150000 && !win.halted; i++) {
        win.joypad.left = true;
        win = stepSm83(win);
    }
    assert.equal(win.halted, true);
    assert.equal(win.memory[0xfe01], 8);
    assert.equal(win.memory[0xc000], 5);
    assert.equal(win.serialOutput, 'W');
});

function runUntil(state, predicate, maxSteps = 50000) {
    let steps = 0;
    while (!predicate(state) && !state.halted && steps < maxSteps) {
        state = stepSm83(state);
        steps++;
    }
    assert.ok(predicate(state), `Condition not reached after ${maxSteps} instructions`);
    return state;
}

test('Snake initializes a board, eats food, grows, and wins at the score cap', () => {
    const asm = assembleSm83(PRESETS_SM83.snake.code);
    assert.equal(asm.ok, true, JSON.stringify(asm.diagnostics));

    let state = createInitialSm83State(asm);
    state = runUntil(state, current => current.PC === asm.labels.LOOP);
    assert.equal(state.memory[0xc000], 3);
    assert.equal(state.memory[0xc002], 0);
    assert.equal(state.memory[0xfe01], 80);
    assert.equal(state.memory[0xfe79], 112);
    assert.equal(state.memory[0xfe78], 80);
    assert.equal(state.memory[0x9800], 1);
    assert.equal(state.memory[0x9a20], 1);

    state.joypad.right = true;
    state = runUntil(state, current => current.memory[0xc000] === 4);
    assert.equal(state.memory[0xc000], 4);
    assert.equal(state.memory[0xc002], 1);
    assert.equal(state.memory[0x9821], 2);
    assert.equal(state.memory[0xfe09], 96);
    assert.equal(state.memory[0xfe0d], 88);

    let winning = createInitialSm83State(asm);
    winning = runUntil(winning, current => current.PC === asm.labels.LOOP);
    winning.memory[0xc002] = 9;
    winning.memory[0xfe78] = 80;
    winning.memory[0xfe79] = 88;
    winning.joypad.right = true;
    winning = runUntil(winning, current => current.halted);
    assert.equal(winning.memory[0xc002], 10);
    assert.equal(winning.memory[0xc000], 4);
    assert.equal(winning.memory[0xc001], 0x57);
    assert.equal(winning.serialOutput, 'W');
});

test('Snake pauses and resumes with Start, and ends on wall or self collision', () => {
    const asm = assembleSm83(PRESETS_SM83.snake.code);
    assert.equal(asm.ok, true, JSON.stringify(asm.diagnostics));

    let paused = createInitialSm83State(asm);
    paused = runUntil(paused, current => current.PC === asm.labels.LOOP);
    paused.joypad.start = true;
    paused = runUntil(paused, current => current.memory[0xc006] === 1);
    paused.joypad.start = false;
    const headX = paused.memory[0xfe01];
    const headY = paused.memory[0xfe00];
    for (let i = 0; i < 5000; i++) paused = stepSm83(paused);
    assert.equal(paused.memory[0xfe01], headX);
    assert.equal(paused.memory[0xfe00], headY);

    paused.joypad.start = true;
    paused = runUntil(paused, current => current.memory[0xc006] === 0);
    paused.joypad.start = false;
    paused = runUntil(paused, current => current.memory[0xfe01] !== headX || current.memory[0xfe00] !== headY);
    assert.ok(paused.memory[0xfe01] !== headX || paused.memory[0xfe00] !== headY);

    let wall = createInitialSm83State(asm);
    wall.joypad.down = true;
    wall = runUntil(wall, current => current.halted);
    assert.equal(wall.memory[0xc001], 0x58);
    assert.equal(wall.serialOutput, 'X');

    let self = createInitialSm83State(asm);
    self = runUntil(self, current => current.PC === asm.labels.LOOP);
    self.memory[0xfe05] = 88;
    self = runUntil(self, current => current.halted);
    assert.equal(self.memory[0xc001], 0x58);
    assert.equal(self.serialOutput, 'X');
});

test('serial debug output completes internal-clock transfers only and is restored by state snapshots', () => {
    const asm = assembleSm83(`
        LD A, $41
        LDH ($01), A
        LD A, $80
        LDH ($02), A
        LD A, $81
        LDH ($02), A
        HALT
    `);
    let state = createInitialSm83State(asm);
    for (let i = 0; i < 5; i++) state = stepSm83(state);
    assert.equal(state.serialOutput, '');
    assert.equal(state.memory[SM83_IO.SC], 0x80);
    const before = state;
    state = stepSm83(state);
    assert.equal(state.serialOutput, 'A');
    assert.equal(state.memory[SM83_IO.SC], 0x01);
    assert.equal(before.serialOutput, '');
});
