const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceText = fs.readFileSync(path.join(__dirname, '../assets/js/studio.js'), 'utf8');
const start = sourceText.indexOf('var editorSessionDB =');
const end = sourceText.indexOf('function getEditorTab(', start);
assert.ok(start !== -1 && end !== -1);
const source = sourceText.slice(start, end);

function fakeDatabase() {
    return {
        record: undefined,
        createObjectStore() {},
        close() {},
        transaction() {
            const db = this;
            const tx = {
                objectStore() {
                    return {
                        get() {
                            const request = {};
                            queueMicrotask(() => { request.result = db.record; request.onsuccess(); });
                            return request;
                        },
                        put(value) {
                            const copy = structuredClone(value);
                            queueMicrotask(() => { db.record = copy; if (tx.oncomplete) tx.oncomplete(); });
                        }
                    };
                }
            };
            return tx;
        }
    };
}

function setup(db) {
    const toasts = [];
    const context = {
        window: { indexedDB: { open() {
            const request = {};
            queueMicrotask(() => {
                request.result = db;
                request.onupgradeneeded();
                request.onsuccess();
            });
            return request;
        } } },
        console: { error() {} },
        showToast: message => toasts.push(message),
        editorTabs: [], activeEditorTabId: null, nextEditorTabId: 0,
        getEditorTab(id) { return context.editorTabs.find(tab => tab.id === id); }
    };
    vm.createContext(context);
    vm.runInContext(source, context);
    return { context, toasts };
}

test('tab contents, active tab, saved state and handles survive a new session', async () => {
    const db = fakeDatabase();
    const first = setup(db).context;
    assert.equal(await first.readEditorSession(), undefined);
    first.editorTabs = [
        { id: 2, name: 'one.asm', content: 'unsaved edit', savedContent: 'original', hasSavedFile: true, fileHandle: { name: 'one.asm' }, saving: true },
        { id: 5, name: 'two.asm', content: 'second', savedContent: 'second', hasSavedFile: true, fileHandle: null }
    ];
    first.activeEditorTabId = 2;
    first.persistEditorSession();
    await new Promise(resolve => setImmediate(resolve));

    const second = setup(db).context;
    assert.equal(second.restoreEditorSession(await second.readEditorSession()), true);
    assert.equal(second.editorTabs.length, 2);
    assert.equal(second.editorTabs[0].content, 'unsaved edit');
    assert.equal(second.editorTabs[0].savedContent, 'original');
    assert.equal(second.editorTabs[0].fileHandle.name, 'one.asm');
    assert.equal(second.editorTabs[0].saving, false);
    assert.equal(second.activeEditorTabId, 2);
    assert.equal(second.nextEditorTabId, 5);
    second.editorTabs.splice(0, 1);
    second.activeEditorTabId = 5;
    second.persistEditorSession();
    await new Promise(resolve => setImmediate(resolve));
    const third = setup(db).context;
    third.restoreEditorSession(await third.readEditorSession());
    assert.equal(third.editorTabs.length, 1);
    assert.equal(third.editorTabs[0].name, 'two.asm');
    assert.equal(third.activeEditorTabId, 5);
});

test('invalid stored sessions are rejected rather than partially restored', () => {
    const { context } = setup(fakeDatabase());
    assert.throws(() => context.restoreEditorSession({ activeTabId: 2, tabs: [] }), /Invalid/);
    assert.equal(context.editorTabs.length, 0);
});

test('storage failures are reported', async () => {
    const { context, toasts } = setup(fakeDatabase());
    context.window.indexedDB = null;
    await assert.rejects(context.readEditorSession(), /unavailable/);
    context.reportEditorSessionError(new Error('unavailable'));
    assert.match(toasts[0], /could not store editor tabs/i);
});
