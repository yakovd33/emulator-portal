const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceText = fs.readFileSync(path.join(__dirname, '../assets/js/studio.js'), 'utf8');
const start = sourceText.indexOf('function renderRAMGrid()');
const end = sourceText.indexOf('function renderSFRGrid()', start);
assert.ok(start !== -1 && end !== -1);

function element() {
    const classes = new Set();
    return {
        children: [], dataset: {}, style: {}, textContent: '', listeners: {},
        classList: {
            add: value => classes.add(value),
            remove: value => classes.delete(value),
            contains: value => classes.has(value),
            toggle: (value, enabled) => enabled ? classes.add(value) : classes.delete(value)
        },
        appendChild(child) { this.children.push(child); },
        addEventListener(type, callback) { this.listeners[type] = callback; },
        querySelectorAll() {
            return this.children.flatMap(row => row.children.filter(child => child.dataset.ramAddr !== undefined));
        }
    };
}

test('RAM cells remain in place across execution renders while their data updates', () => {
    const grid = element();
    const cpu = { ram: new Uint8Array(128), sfr: new Uint8Array(256), lastChanged: { ram: {} } };
    cpu.sfr[0x81] = 7;
    let opened = null;
    const context = {
        document: { getElementById: () => grid, createElement: element },
        cpu, ramSelection: [],
        hex2: value => value.toString(16).toUpperCase().padStart(2, '0'),
        getRamRegionLabel: () => 'RAM',
        openByteEditor: (...args) => { opened = args; }
    };
    vm.createContext(context);
    vm.runInContext(sourceText.slice(start, end), context);
    context.renderRAMGrid();
    const cells = grid.querySelectorAll();
    assert.equal(cells.length, 128);
    assert.equal(cells[0x30].textContent, '00');
    assert.ok(cells[7].classList.contains('ring-1'));

    cpu.ram[0x30] = 0xaf;
    cpu.lastChanged.ram[0x30] = true;
    cpu.sfr[0x81] = 8;
    context.ramSelection = [0x30, 0x31];
    context.renderRAMGrid();
    assert.equal(grid.querySelectorAll()[0x30], cells[0x30]);
    assert.equal(cells[0x30].textContent, 'AF');
    assert.match(cells[0x30].title, /AFH \(175\)/);
    assert.ok(cells[0x30].classList.contains('mem-updated'));
    assert.ok(cells[0x30].classList.contains('ring-2'));
    assert.equal(cells[7].classList.contains('ring-1'), false);
    assert.ok(cells[8].classList.contains('ring-1'));
    cells[0x30].listeners.animationend.call(cells[0x30], { animationName: 'memFlash' });
    context.renderRAMGrid();
    assert.equal(cells[0x30].classList.contains('mem-updated'), false);
    cells[0x30].listeners.click.call(cells[0x30], { stopPropagation() {} });
    assert.equal(opened[0], 'ram');
    assert.equal(opened[1], 0x30);
    assert.equal(opened[2], cells[0x30]);
});
