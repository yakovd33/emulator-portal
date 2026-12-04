const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLib } = require('./load-lib.cjs');
const { engineeringPages, firmwareToolGroups } = loadLib('engineering-pages');

function run(id, values) {
    const page = engineeringPages[id];
    return page.calculate(values ?? page.fields.map(field => field.initial));
}

test('firmware directory links cover all eighteen executable examples', () => {
    const { directory } = loadLib('directory');
    const links = directory.find(group => group.name === 'Embedded Firmware & Register Calculators')
        .sections.flatMap(section => section.tools.map(tool => tool.href));
    const ids = firmwareToolGroups.flat();
    assert.equal(ids.length, 18);
    assert.deepEqual(links, ids.map(id => '/tools/' + id));
    for (const id of ids) assert.ok(Object.keys(run(id)).length, id);
});

test('8051, STM32 and AVR handle counter widths and inclusive reload counts', () => {
    assert.equal(run('8051-timer-reload').THx, '0xFC');
    assert.equal(run('8051-timer-reload').TLx, '0x18');
    assert.equal(run('8051-timer-reload', ['12000000','12','256','8-bit mode 2']).THx, '0x00');
    assert.throws(() => run('8051-timer-reload', ['12000000','12','257','8-bit mode 2']));
    assert.equal(run('stm32-timer').ARR, '35999');
    assert.equal(run('stm32-timer').PSC, '1');
    assert.equal(run('stm32-timer', ['72000000','1','32']).ARR, '71999999');
    assert.equal(run('avr-timer-ocr').OCR, '249');
    assert.equal(run('avr-timer-ocr', ['16000000','64','8','1000','Toggle pin']).OCR, '124');
});

test('fractional LEDC dividers, PLL stages and watchdog clock tolerance', () => {
    assert.equal(run('esp32-ledc')['Clock divider'], '15.625');
    assert.equal(run('esp32-ledc', ['80000000','5000','Auto'])['Duty resolution'], '13 bits');
    assert.throws(() => run('esp32-ledc', ['80000000','5000','20']));
    assert.equal(run('pll-clock-tree')['Bus clock'], '36000000 Hz');
    assert.equal(run('watchdog-timeout')['Earliest expiry'], '952.38095 ms');
    assert.throws(() => run('watchdog-timeout', ['32000','32','5','100']));
});

test('UART divisor packing, bxCAN timing, pull-up window and SPI ceiling', () => {
    assert.equal(run('uart-baud-rate').UBRR, '0x0067');
    assert.equal(run('uart-baud-rate', ['16000000','1000000','STM32 OVER8']).BRR, '0x0020');
    assert.equal(run('can-bit-timing')['Actual bitrate'], '500000 bit/s');
    const btr = Number(run('can-bit-timing').BTR);
    const tq = 3 + ((btr >> 16) & 15) + ((btr >> 20) & 7);
    assert.equal(36000000 / (((btr & 1023) + 1) * tq), 500000);
    assert.equal(run('spi-divider').Divider, '8');
    assert.throws(() => run('spi-divider', ['48000000','1000','2,4']));
    assert.equal(run('i2c-pullup')['Minimum resistance'], '966.66667 Ω');
    assert.match(run('i2c-pullup', ['3.3','0.4','3','2000','300'])['Feasible range'], /No overlap/);
});

test('USB endpoint encoding applies speed, transaction and interval limits', () => {
    assert.equal(run('usb-endpoint')['Descriptor bytes'], '07 05 81 03 40 00 01');
    const triple = ['High speed','Isochronous','2','OUT','1024','3','1'];
    assert.equal(run('usb-endpoint', triple).wMaxPacketSize, '0x1400');
    assert.equal(run('usb-endpoint', triple)['Maximum scheduled payload'], '24576000 bytes/s');
    assert.throws(() => run('usb-endpoint', [...triple.slice(0, 6), '2']));
    assert.equal(run('usb-endpoint', ['Full speed','Interrupt','1','IN','16','1','10'])['Service interval'], '10 ms');
    assert.equal(run('usb-endpoint', ['Full speed','Isochronous','1','IN','16','1','3'])['Service interval'], '4 ms');
    assert.throws(() => run('usb-endpoint', ['High speed','Bulk','1','IN','64','1','0']));
});

test('Modbus CRC is little-endian and high baud uses fixed gap times', () => {
    assert.equal(run('modbus-rtu-timing')['RTU frame'], '01 03 00 00 00 0A C5 CD');
    assert.equal(run('modbus-rtu-timing', ['01 03','19200','8E1'])['Minimum inter-frame silence (t3.5)'], '2.0052083 ms');
    assert.equal(run('modbus-rtu-timing', ['01 03','38400','8E1'])['Minimum inter-frame silence (t3.5)'], '1.75 ms');
});

test('register, byte order and fixed-point retain high bits and leading zeros', () => {
    assert.equal(run('register-bitmask', ['0','1u << 31'])['Set bits (OR)'], '0x80000000');
    assert.throws(() => run('register-bitmask', ['0','1 << 32']));
    assert.equal(run('endian-byte-swap', ['0xFEDCBA9876543210','64'])['Byte-swapped word'], '0x1032547698BADCFE');
    assert.equal(run('endian-byte-swap', ['1','16'])['Big-endian bytes'], '00 01');
    assert.equal(run('fixed-point')['Decimal value'], '-0.5');
    assert.equal(run('fixed-point', ['Q31','Decode word','0x80000000'])['Decimal value'], '-1');
    assert.equal(run('fixed-point', ['Q31','Encode decimal','1'])['Raw word'], '0x7FFFFFFF');
});

test('memory layout, RAM overcommit and the last flash address', () => {
    assert.equal(run('struct-layout')['Struct size'], '12 bytes');
    assert.equal(run('struct-layout', ['uint8_t page[123456789];','1'])['Struct size'], '123456789 bytes');
    assert.equal(run('struct-layout', ['uint8_t tag; uint32_t a[2];','1'])['Struct size'], '9 bytes');
    assert.throws(() => run('struct-layout', ['uint8_t a; float a;','4']));
    assert.equal(run('ram-budget')['Remaining RAM'], '16384 bytes');
    assert.equal(run('ram-budget', ['128','64','32,32','8','0'])['Over budget by'], '8 bytes');
    assert.equal(run('flash-address-map')['Page index'], '18');
    assert.equal(run('flash-address-map', ['0xFFFF0000','65536','256','4096','0xFFFFFFFF'])['Offset in sector'], '0xFFF');
    assert.throws(() => run('flash-address-map', ['0','4096','256','1024','4096']));
});
