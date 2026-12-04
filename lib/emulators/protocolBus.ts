export type ProtocolType = 'UART' | 'SPI' | 'I2C';
export type UartParity = 'none' | 'even' | 'odd';

export interface SignalChannel {
    name: string;
    color: string;
    samples: (0 | 1)[]; // Digital levels sampled on uniform half-bit ticks
}

export interface FrameAnnotation {
    startSample: number;
    endSample: number;
    label: string;
    kind: 'ctrl' | 'addr' | 'data' | 'ack' | 'nack' | 'parity' | 'idle';
}

export interface DecodedPacketRow {
    index: number;
    kind: string;
    hex: string;
    binary: string;
    ascii: string;
    note: string;
}

export interface ProtocolAnalysis {
    protocol: ProtocolType;
    channels: SignalChannel[];
    annotations: FrameAnnotation[];
    packets: DecodedPacketRow[];
    frameSummary: string;
    bitPeriodUs: number;
    totalDurationUs: number;
    totalSamples: number;
}

export interface UartConfig {
    baudRate: number;
    dataBits: 7 | 8;
    parity: UartParity;
    stopBits: 1 | 2;
    payloadHex: string;
}

export interface SpiConfig {
    mode: 0 | 1 | 2 | 3;
    clockKHz: number;
    bitOrder: 'MSB' | 'LSB';
    mosiHex: string;
    misoHex: string;
}

export interface I2cConfig {
    clockKHz: number;
    address7: number; // 0x00..0x7F
    isRead: boolean;
    nackByteIndex: number; // -1 = all ACK, 0 = addr NACK, 1+ = data byte NACK
    dataHex: string;
}

export function parseHexBytes(input: string): number[] {
    const trimmed = input.trim();
    if (!trimmed) return [];
    const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);
    const out: number[] = [];
    for (const tok of tokens) {
        const cleaned = tok.replace(/^0x/i, '');
        if (/^[0-9a-f]{1,2}$/i.test(cleaned)) {
            out.push(parseInt(cleaned, 16) & 0xff);
        }
    }
    return out.slice(0, 8);
}

const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
const bin8 = (n: number) => (n & 0xff).toString(2).padStart(8, '0');
const safeAscii = (n: number) => (n >= 32 && n <= 126 ? String.fromCharCode(n) : '·');

export function analyzeUart(cfg: UartConfig): ProtocolAnalysis {
    const bytes = parseHexBytes(cfg.payloadHex);
    const tx: (0 | 1)[] = [];
    const annotations: FrameAnnotation[] = [];
    const packets: DecodedPacketRow[] = [];
    const bitPeriodUs = 1_000_000 / Math.max(1, cfg.baudRate);

    const pushBit = (level: 0 | 1, label: string, kind: FrameAnnotation['kind']) => {
        const start = tx.length;
        tx.push(level, level); // 2 samples per bit time
        annotations.push({ startSample: start, endSample: tx.length, label, kind });
    };

    // Leading idle bit
    pushBit(1, 'IDLE', 'idle');

    const summaryParts: string[] = [];
    bytes.forEach((rawByte, idx) => {
        const mask = cfg.dataBits === 7 ? 0x7f : 0xff;
        const val = rawByte & mask;
        pushBit(0, 'START', 'ctrl');

        let ones = 0;
        for (let b = 0; b < cfg.dataBits; b++) {
            const bit = ((val >> b) & 1) as 0 | 1; // UART is LSB-first
            if (bit) ones++;
            pushBit(bit, `D${b}`, 'data');
        }

        let parityLabel = 'No parity';
        if (cfg.parity !== 'none') {
            const pBit = (cfg.parity === 'even' ? (ones % 2) : ((ones + 1) % 2)) as 0 | 1;
            pushBit(pBit, cfg.parity === 'even' ? 'PE' : 'PO', 'parity');
            parityLabel = `${cfg.parity} parity = ${pBit}`;
        }

        for (let s = 0; s < cfg.stopBits; s++) {
            pushBit(1, 'STOP', 'ctrl');
        }

        packets.push({
            index: idx,
            kind: 'UART Byte',
            hex: `0x${hex2(val)}`,
            binary: bin8(val),
            ascii: safeAscii(val),
            note: `${cfg.dataBits}${cfg.parity[0].toUpperCase()}${cfg.stopBits} · ${parityLabel}`
        });
        summaryParts.push(`[START][0x${hex2(val)}]${cfg.parity !== 'none' ? `[P]` : ''}[STOP]`);
    });

    pushBit(1, 'IDLE', 'idle');

    const totalBits = tx.length / 2;
    return {
        protocol: 'UART',
        channels: [{ name: 'TX / RX', color: '#38bdf8', samples: tx }],
        annotations,
        packets,
        frameSummary: summaryParts.join(' ') || '[IDLE]',
        bitPeriodUs,
        totalDurationUs: totalBits * bitPeriodUs,
        totalSamples: tx.length
    };
}

export function analyzeSpi(cfg: SpiConfig): ProtocolAnalysis {
    const mosiBytes = parseHexBytes(cfg.mosiHex);
    const misoRaw = parseHexBytes(cfg.misoHex);
    const count = Math.max(mosiBytes.length, misoRaw.length);

    const cpol = ((cfg.mode >> 1) & 1) as 0 | 1;
    const cpha = (cfg.mode & 1) as 0 | 1;

    const cs: (0 | 1)[] = [];
    const sclk: (0 | 1)[] = [];
    const mosi: (0 | 1)[] = [];
    const miso: (0 | 1)[] = [];
    const annotations: FrameAnnotation[] = [];
    const packets: DecodedPacketRow[] = [];

    const pushSample = (c: 0 | 1, k: 0 | 1, mo: 0 | 1, mi: 0 | 1) => {
        cs.push(c);
        sclk.push(k);
        mosi.push(mo);
        miso.push(mi);
    };

    // Idle before CS assertion
    pushSample(1, cpol, 0, 0);
    pushSample(1, cpol, 0, 0);
    annotations.push({ startSample: 0, endSample: 2, label: 'CS HIGH', kind: 'idle' });

    const summaryParts: string[] = ['[CS↓]'];

    for (let i = 0; i < count; i++) {
        const moByte = mosiBytes[i] ?? 0x00;
        const miByte = misoRaw[i] ?? 0x00;
        const byteStart = cs.length;

        for (let b = 0; b < 8; b++) {
            const bitIdx = cfg.bitOrder === 'MSB' ? 7 - b : b;
            const moBit = ((moByte >> bitIdx) & 1) as 0 | 1;
            const miBit = ((miByte >> bitIdx) & 1) as 0 | 1;
            const firstClk = cpha === 0 ? cpol : ((cpol ^ 1) as 0 | 1);
            const secondClk = (firstClk ^ 1) as 0 | 1;
            pushSample(0, firstClk, moBit, miBit);
            pushSample(0, secondClk, moBit, miBit);
        }

        annotations.push({
            startSample: byteStart,
            endSample: cs.length,
            label: `TX 0x${hex2(moByte)} / RX 0x${hex2(miByte)}`,
            kind: 'data'
        });

        packets.push({
            index: i,
            kind: `SPI Mode ${cfg.mode}`,
            hex: `TX 0x${hex2(moByte)} | RX 0x${hex2(miByte)}`,
            binary: bin8(moByte),
            ascii: `${safeAscii(moByte)} / ${safeAscii(miByte)}`,
            note: `CPOL=${cpol} CPHA=${cpha} · ${cfg.bitOrder}-first`
        });
        summaryParts.push(`[0x${hex2(moByte)}⇄0x${hex2(miByte)}]`);
    }

    const endStart = cs.length;
    pushSample(1, cpol, 0, 0);
    pushSample(1, cpol, 0, 0);
    annotations.push({ startSample: endStart, endSample: cs.length, label: 'CS HIGH', kind: 'idle' });
    summaryParts.push('[CS↑]');

    const bitPeriodUs = 1000 / Math.max(1, cfg.clockKHz);
    return {
        protocol: 'SPI',
        channels: [
            { name: 'CS (SS#)', color: '#f59e0b', samples: cs },
            { name: 'SCLK', color: '#a78bfa', samples: sclk },
            { name: 'MOSI', color: '#38bdf8', samples: mosi },
            { name: 'MISO', color: '#34d399', samples: miso }
        ],
        annotations,
        packets,
        frameSummary: summaryParts.join(' '),
        bitPeriodUs,
        totalDurationUs: (cs.length / 2) * bitPeriodUs,
        totalSamples: cs.length
    };
}

export function analyzeI2c(cfg: I2cConfig): ProtocolAnalysis {
    const dataBytes = parseHexBytes(cfg.dataHex);
    const addr7 = cfg.address7 & 0x7f;
    const addrByte = ((addr7 << 1) | (cfg.isRead ? 1 : 0)) & 0xff;

    const scl: (0 | 1)[] = [];
    const sda: (0 | 1)[] = [];
    const annotations: FrameAnnotation[] = [];
    const packets: DecodedPacketRow[] = [];

    const pushBit = (sdaBit: 0 | 1) => {
        // SCL low then high while SDA stays stable
        scl.push(0, 1);
        sda.push(sdaBit, sdaBit);
    };

    // IDLE
    scl.push(1);
    sda.push(1);
    annotations.push({ startSample: 0, endSample: 1, label: 'IDLE', kind: 'idle' });

    // START: SDA falls while SCL is high
    const startIdx = scl.length;
    scl.push(1, 0);
    sda.push(0, 0);
    annotations.push({ startSample: startIdx, endSample: scl.length, label: 'START', kind: 'ctrl' });

    const summaryParts: string[] = ['[START]'];

    // Address byte (7-bit + R/W)
    const addrStart = scl.length;
    for (let b = 7; b >= 0; b--) {
        pushBit(((addrByte >> b) & 1) as 0 | 1);
    }
    annotations.push({
        startSample: addrStart,
        endSample: scl.length,
        label: `0x${hex2(addr7)}+${cfg.isRead ? 'R' : 'W'}`,
        kind: 'addr'
    });

    const addrNack = cfg.nackByteIndex === 0;
    const ack0Start = scl.length;
    pushBit(addrNack ? 1 : 0);
    annotations.push({
        startSample: ack0Start,
        endSample: scl.length,
        label: addrNack ? 'NACK' : 'ACK',
        kind: addrNack ? 'nack' : 'ack'
    });

    summaryParts.push(`[0x${hex2(addr7)}+${cfg.isRead ? 'R' : 'W'}]`, addrNack ? '[NACK]' : '[ACK]');
    packets.push({
        index: 0,
        kind: 'Address + R/W',
        hex: `0x${hex2(addrByte)}`,
        binary: bin8(addrByte),
        ascii: '—',
        note: `7-bit addr 0x${hex2(addr7)} (${cfg.isRead ? 'Read' : 'Write'}) · ${addrNack ? 'NACK' : 'ACK'}`
    });

    if (!addrNack) {
        dataBytes.forEach((byte, idx) => {
            const bStart = scl.length;
            for (let b = 7; b >= 0; b--) {
                pushBit(((byte >> b) & 1) as 0 | 1);
            }
            annotations.push({
                startSample: bStart,
                endSample: scl.length,
                label: `0x${hex2(byte)}`,
                kind: 'data'
            });

            const isNack = cfg.nackByteIndex === idx + 1;
            const aStart = scl.length;
            pushBit(isNack ? 1 : 0);
            annotations.push({
                startSample: aStart,
                endSample: scl.length,
                label: isNack ? 'NACK' : 'ACK',
                kind: isNack ? 'nack' : 'ack'
            });

            summaryParts.push(`[0x${hex2(byte)}]`, isNack ? '[NACK]' : '[ACK]');
            packets.push({
                index: idx + 1,
                kind: 'Data Byte',
                hex: `0x${hex2(byte)}`,
                binary: bin8(byte),
                ascii: safeAscii(byte),
                note: isNack ? 'NACK received' : 'ACK received'
            });
        });
    }

    // STOP: SDA rises while SCL is high
    const stopStart = scl.length;
    scl.push(0, 1, 1);
    sda.push(0, 0, 1);
    annotations.push({ startSample: stopStart, endSample: scl.length, label: 'STOP', kind: 'ctrl' });
    summaryParts.push('[STOP]');

    const bitPeriodUs = 1000 / Math.max(1, cfg.clockKHz);
    return {
        protocol: 'I2C',
        channels: [
            { name: 'SCL', color: '#a78bfa', samples: scl },
            { name: 'SDA', color: '#34d399', samples: sda }
        ],
        annotations,
        packets,
        frameSummary: summaryParts.join(' '),
        bitPeriodUs,
        totalDurationUs: (scl.length / 2) * bitPeriodUs,
        totalSamples: scl.length
    };
}
