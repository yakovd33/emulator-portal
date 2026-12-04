const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLib } = require('./load-lib.cjs');

const { directory, searchDirectory } = loadLib('directory');

test('directory search finds live and planned tools by name and category', () => {
    assert.deepEqual(searchDirectory('  '), []);
    assert.ok(searchDirectory('  RESISTOR  ').some(tool =>
        tool.name === '4-Band Resistor Color Code Calculator' && tool.href === '/tools/resistor-four-band'));
    assert.ok(searchDirectory('boolean algebra').some(tool => tool.name.includes('Karnaugh')));
    assert.deepEqual(searchDirectory('not-a-real-tool-xyz'), []);
    directory.push({ name: 'Test group', sections: [{ name: 'Test section', tools: [{ name: 'Planned test tool' }] }] });
    try {
        assert.equal(searchDirectory('planned test tool')[0].href, undefined);
    } finally {
        directory.pop();
    }
});
