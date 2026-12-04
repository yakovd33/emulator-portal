const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadLib(name) {
    const filename = path.resolve(__dirname, '../lib', name + '.ts');
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
    const exports = {};
    new Function('exports', 'require', compiled.outputText)(exports, id =>
        id.startsWith('.') ? loadLib(path.join(path.dirname(name), id)) : require(id));
    return exports;
}
module.exports = { loadLib };
