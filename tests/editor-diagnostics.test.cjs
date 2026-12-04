const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceText = fs.readFileSync(path.join(__dirname, '../assets/js/studio.js'), 'utf8');

test('errors appear beside their lines, are escaped, and disappear when fixed', () => {
    const start = sourceText.indexOf('function renderEditorAndHighlight()');
    const end = sourceText.indexOf('function renderEditorLineBackgrounds()', start);
    assert.ok(start !== -1 && end !== -1);
    function element() {
        return { style: {}, innerHTML: '', textContent: '', children: [], attrs: {},
            appendChild(child) { this.children.push(child); },
            setAttribute(key, value) { this.attrs[key] = value; } };
    }
    const ta = element(), pre = element(), gutter = element(), stage = element();
    ta.value = 'ORG 0\nBAD X\nEND';
    const elements = { 'code-textarea': ta, 'code-highlight': pre, 'editor-gutter': gutter, 'editor-stage': stage };
    const cpu = { pc: 0, cursorLine: 1, assembled: { addrToInst: {}, diagnostics: [
        { line: 2, severity: 'error', msg: 'Unknown <BAD>' },
        { line: 2, severity: 'error', msg: 'Another error' },
        { line: 3, severity: 'warning', msg: 'Warning only' }
    ] } };
    const context = {
        cpu,
        document: { getElementById: id => elements[id], createElement: element, createDocumentFragment: element },
        highlightLine: line => line,
        escapeHTML: value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
        renderEditorLineBackgrounds() {}
    };
    vm.createContext(context);
    vm.runInContext(sourceText.slice(start, end), context);
    context.renderEditorAndHighlight();
    assert.match(pre.innerHTML, /BAD X<span[^>]*>  × Unknown &lt;BAD&gt; \| Another error<\/span>/);
    assert.doesNotMatch(pre.innerHTML, /Warning only/);
    assert.match(stage.style.minWidth, /^calc\(/);
    assert.match(gutter.children.at(-1).children[1].title, /Unknown <BAD>/);
    cpu.assembled.diagnostics = [];
    context.renderEditorAndHighlight();
    assert.doesNotMatch(pre.innerHTML, /Unknown/);
    assert.equal(stage.style.minWidth, '');
});

test('leaving warns only when some tab has unsaved changes', () => {
    const match = sourceText.match(/window\.addEventListener\('beforeunload', function \(e\) \{([\s\S]*?)\n\s*\}\);/);
    assert.ok(match);
    const tabs = [{ content: 'saved', savedContent: 'saved' }, { content: 'edit', savedContent: 'original' }];
    const context = { editorTabs: tabs };
    vm.createContext(context);
    const handler = vm.runInContext('(function(e) {' + match[1] + '})', context);
    let prevented = false;
    const event = { preventDefault() { prevented = true; }, returnValue: undefined };
    handler(event);
    assert.equal(prevented, true);
    assert.equal(event.returnValue, '');
    tabs[1].savedContent = 'edit';
    prevented = false;
    handler(event);
    assert.equal(prevented, false);
});

test('new diagnostics automatically open the panel to fit, capped at 200px', () => {
    const start = sourceText.indexOf('var previousProblems = Object.create(null);');
    const end = sourceText.indexOf('// Toggle collapse / expand on Linter header click', start);
    assert.ok(start !== -1 && end !== -1);
    const heights = [];
    const output = { scrollHeight: 45 };
    const context = {
        COLLAPSED_LINTER_H: 36,
        linterHeader: { offsetHeight: 36 },
        document: { getElementById: () => output },
        applyLinterHeight: height => heights.push(height)
    };
    vm.createContext(context);
    vm.runInContext(sourceText.slice(start, end), context);
    context.updateLinterForDiagnostics([{ line: 1, severity: 'warning' }]);
    assert.deepEqual(heights, [36, 81]);
    heights.length = 0;
    context.updateLinterForDiagnostics([{ line: 1, severity: 'warning', msg: 'changed' }]);
    assert.deepEqual(heights, []);
    output.scrollHeight = 400;
    context.updateLinterForDiagnostics([{ line: 1, severity: 'warning' }, { line: 2, severity: 'error' }]);
    assert.deepEqual(heights, [36, 200]);
    heights.length = 0;
    context.updateLinterForDiagnostics([]);
    output.scrollHeight = 30;
    context.updateLinterForDiagnostics([{ line: 1, severity: 'error' }]);
    assert.deepEqual(heights, [36, 66]);
});
