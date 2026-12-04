const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceText = fs.readFileSync(path.join(__dirname, '../assets/js/studio.js'), 'utf8');
const start = sourceText.indexOf('var FILE_PICKER_TYPES =');
const end = sourceText.indexOf('function openFilesInTabs(', start);
assert.ok(start !== -1 && end !== -1);
const fileOperations = sourceText.slice(start, end);

function setup() {
    const tabs = [];
    const editor = { value: '' };
    const link = { clickCount: 0, click() { this.clickCount++; } };
    const toasts = [];
    const errors = [];
    const context = {
        window: { setTimeout: fn => fn() },
        document: { getElementById: id => id === 'code-textarea' ? editor : link },
        Blob,
        URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
        console: { error: (...args) => errors.push(args) },
        showToast: message => toasts.push(message),
        renderEditorTabs() {},
        addEditorTab(name, content, handle, hasSavedFile) {
            tabs.push({ id: tabs.length + 1, name, content, savedContent: content, fileHandle: handle, hasSavedFile });
            return tabs.length;
        },
        activateEditorTab(id) { context.activeEditorTabId = id; },
        getEditorTab: id => tabs.find(tab => tab.id === id),
        activeEditorTabId: 1
    };
    vm.createContext(context);
    vm.runInContext(fileOperations, context);
    return { context, tabs, editor, link, toasts, errors };
}

function fileHandle(name, initialPermission = 'granted') {
    const writes = [];
    let permission = initialPermission;
    return {
        name, writes, requests: 0,
        async queryPermission() { return permission; },
        async requestPermission() { this.requests++; return permission; },
        async createWritable() {
            return { async write(value) { writes.push(value); }, async close() {}, async abort() {} };
        },
        grant() { permission = 'granted'; }
    };
}

test('opening multiple files retains their handles for direct saves', async () => {
    const { context, tabs, editor } = setup();
    const first = fileHandle('first.asm');
    const second = fileHandle('second.asm');
    first.getFile = async () => ({ name: first.name, text: async () => 'first' });
    second.getFile = async () => ({ name: second.name, text: async () => 'second' });
    context.window.showOpenFilePicker = async () => [first, second];
    await context.openFile();
    assert.equal(tabs.length, 2);
    assert.equal(context.activeEditorTabId, 2);
    editor.value = 'updated';
    await context.saveFile(false);
    assert.deepEqual(second.writes, ['updated']);
    assert.equal(tabs[0].fileHandle, first);
    assert.equal(tabs[1].hasSavedFile, true);
    assert.equal(tabs[1].savedContent, 'updated');
});

test('save as selects a new destination and subsequent saves reuse it', async () => {
    const { context, tabs, editor } = setup();
    const oldFile = fileHandle('old.asm');
    const newFile = fileHandle('new.asm');
    tabs.push({ id: 1, name: 'old.asm', content: 'old', savedContent: 'old', fileHandle: oldFile });
    let pickerCalls = 0;
    context.window.showSaveFilePicker = async () => { pickerCalls++; return newFile; };
    editor.value = 'first';
    await context.saveFile(true);
    editor.value = 'second';
    await context.saveFile(false);
    assert.equal(pickerCalls, 1);
    assert.deepEqual(oldFile.writes, []);
    assert.deepEqual(newFile.writes, ['first', 'second']);
    assert.equal(tabs[0].name, 'new.asm');
    assert.equal(tabs[0].fileHandle, newFile);
});

test('new files prompt for a destination and request write access when necessary', async () => {
    const { context, tabs, editor } = setup();
    const handle = fileHandle('chosen.asm', 'prompt');
    handle.requestPermission = async function () { this.requests++; this.grant(); return 'granted'; };
    tabs.push({ id: 1, name: 'untitled.asm', content: '', savedContent: '', fileHandle: null });
    context.window.showSaveFilePicker = async options => {
        assert.equal(options.suggestedName, 'untitled.asm');
        return handle;
    };
    editor.value = 'code';
    await context.saveFile(false);
    assert.equal(handle.requests, 1);
    assert.deepEqual(handle.writes, ['code']);
    assert.equal(tabs[0].fileHandle, handle);
    assert.equal(tabs[0].name, 'chosen.asm');
});

test('denied permission and cancelled or failed saves leave the tab unsaved', async () => {
    const { context, tabs, editor, toasts, errors } = setup();
    const handle = fileHandle('test.asm', 'denied');
    tabs.push({ id: 1, name: 'test.asm', content: 'old', savedContent: 'old', fileHandle: handle });
    editor.value = 'new';
    await context.saveFile(false);
    assert.equal(handle.requests, 1);
    assert.match(toasts.at(-1), /permission denied/i);
    assert.equal(tabs[0].savedContent, 'old');
    context.window.showSaveFilePicker = async () => { throw Object.assign(new Error(), { name: 'AbortError' }); };
    await context.saveFile(true);
    assert.equal(tabs[0].fileHandle, handle);
    handle.grant();
    let aborted = false;
    handle.createWritable = async () => ({
        async write() { throw new Error('disk error'); },
        async abort() { aborted = true; }
    });
    await context.saveFile(false);
    assert.ok(aborted);
    assert.equal(tabs[0].savedContent, 'old');
    assert.equal(errors.length, 1);
    assert.match(toasts.at(-1), /could not save/i);
});

test('saving a snapshot preserves edits made while the write is pending', async () => {
    const { context, tabs, editor, toasts } = setup();
    const handle = fileHandle('test.asm');
    let finishWrite;
    handle.createWritable = async () => ({
        write() { return new Promise(resolve => { finishWrite = resolve; }); },
        async close() {}, async abort() {}
    });
    tabs.push({ id: 1, name: 'test.asm', content: 'old', savedContent: 'old', fileHandle: handle });
    editor.value = 'first edit';
    const pending = context.saveFile(false);
    await new Promise(resolve => setImmediate(resolve));
    editor.value = 'later edit';
    tabs[0].content = editor.value;
    await context.saveFile(false);
    assert.match(toasts.at(-1), /already being saved/i);
    finishWrite();
    await pending;
    assert.equal(tabs[0].savedContent, 'first edit');
    assert.equal(tabs[0].content, 'later edit');
});

test('unsupported browsers use the download fallback', async () => {
    const { context, tabs, editor, link, toasts } = setup();
    tabs.push({ id: 1, name: 'test.asm', content: '', savedContent: '', fileHandle: null });
    editor.value = 'code';
    await context.saveFile(true);
    assert.equal(link.clickCount, 1);
    assert.equal(link.download, 'test.asm');
    assert.match(toasts.at(-1), /cannot save back/i);
});

test('download-based Save As does not keep an old file association', async () => {
    const { context, tabs, editor } = setup();
    const handle = fileHandle('old.asm');
    tabs.push({ id: 1, name: 'old.asm', content: '', savedContent: '', fileHandle: handle });
    editor.value = 'code';
    await context.saveFile(true);
    assert.equal(tabs[0].fileHandle, null);
    assert.deepEqual(handle.writes, []);
});

test('ordinary save skips a clean file but Save As remains available', async () => {
    const { context, tabs, editor } = setup();
    const oldFile = fileHandle('old.asm');
    const newFile = fileHandle('new.asm');
    tabs.push({ id: 1, name: 'old.asm', content: 'code', savedContent: 'code', hasSavedFile: true, fileHandle: oldFile });
    context.window.showSaveFilePicker = async () => newFile;
    editor.value = 'code';
    await context.saveFile(false);
    assert.deepEqual(oldFile.writes, []);
    await context.saveFile(true);
    assert.deepEqual(newFile.writes, ['code']);
});

test('save button follows the active tab and in-progress saves', () => {
    const source = sourceText.slice(sourceText.indexOf('function renderEditorTabs()'), sourceText.indexOf('function addEditorTab('));
    function element() {
        return { classList: { add() {} }, setAttribute() {}, appendChild() {}, addEventListener() {} };
    }
    const list = element();
    const saveButton = {};
    const tabs = [
        { id: 1, name: 'new.asm', content: '', savedContent: '', hasSavedFile: false },
        { id: 2, name: 'saved.asm', content: 'code', savedContent: 'code', hasSavedFile: true }
    ];
    const context = {
        document: { getElementById: id => id === 'editor-tabs' ? list : saveButton, createElement: element },
        editorTabs: tabs, activeEditorTabId: 1,
        getEditorTab: id => tabs.find(tab => tab.id === id),
        persistEditorSession() {}
    };
    vm.createContext(context);
    vm.runInContext(source, context);
    context.renderEditorTabs();
    assert.equal(saveButton.disabled, false);
    context.activeEditorTabId = 2;
    context.renderEditorTabs();
    assert.equal(saveButton.disabled, true);
    tabs[1].content = 'changed';
    context.renderEditorTabs();
    assert.equal(saveButton.disabled, false);
    tabs[1].saving = true;
    context.renderEditorTabs();
    assert.equal(saveButton.disabled, true);
});
