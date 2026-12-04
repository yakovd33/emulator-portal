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
    analyzeUart,
    analyzeSpi,
    analyzeI2c
} = loadTs('lib/emulators/protocolBus.ts');

test('Protocol Analyzer: UART framing, parity, and bit period calculations are accurate', () => {
    const res = analyzeUart({
        baudRate: 115200,
        dataBits: 8,
        parity: 'even',
        stopBits: 1,
        payloadHex: '41 42'
    });
    assert.equal(res.packets.length, 2);
    assert.equal(res.packets[0].hex, '0x41');
    assert.equal(res.packets[0].ascii, 'A');
    // 0x41 has two 1-bits -> even parity bit = 0
    assert.match(res.packets[0].note, /even parity = 0/);
    assert.ok(Math.abs(res.bitPeriodUs - 8.6805) < 0.01);
});

test('Protocol Analyzer: SPI Modes 0-3 set CPOL/CPHA idle and transfer waveforms correctly', () => {
    const m0 = analyzeSpi({ mode: 0, clockKHz: 1000, bitOrder: 'MSB', mosiHex: '9F 00', misoHex: 'FF EF' });
    assert.equal(m0.channels[1].samples[0], 0); // CPOL=0 idle low
    assert.equal(m0.packets.length, 2);

    const m3 = analyzeSpi({ mode: 3, clockKHz: 500, bitOrder: 'MSB', mosiHex: 'A5', misoHex: '5A' });
    assert.equal(m3.channels[1].samples[0], 1); // CPOL=1 idle high
    assert.match(m3.frameSummary, /0xA5⇄0x5A/);
});

test('Protocol Analyzer: I2C START, 7-bit address + R/W, ACK/NACK, and STOP decode cleanly', () => {
    const okFrame = analyzeI2c({ clockKHz: 400, address7: 0x3c, isRead: false, nackByteIndex: -1, dataHex: '00 AF' });
    assert.equal(okFrame.frameSummary, '[START] [0x3C+W] [ACK] [0x00] [ACK] [0xAF] [ACK] [STOP]');
    assert.equal(okFrame.packets.length, 3);

    const nackAddr = analyzeI2c({ clockKHz: 100, address7: 0x68, isRead: true, nackByteIndex: 0, dataHex: '3B' });
    assert.equal(nackAddr.frameSummary, '[START] [0x68+R] [NACK] [STOP]');
    assert.equal(nackAddr.packets.length, 1);
});
