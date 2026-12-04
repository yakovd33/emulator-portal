import { calculator, field, numeric, unit, type Results } from '../calculator';
import { parseHexBytes } from '../hex-bytes';
import { calculateCrc, crcPresets, parseCrcFields } from '../checksums';
import { integer, hex, nearestDivider, errorPercent } from './numbers';

const uartModes = ['AVR normal (16×)', 'AVR double speed (8×)', 'STM32 OVER16', 'STM32 OVER8'];
const usbTypes = ['Interrupt', 'Isochronous', 'Bulk', 'Control'];

export const communicationPages = {
    'uart-baud-rate': calculator('UART Baud Rate & Error % Calculator (UBRR / BRR)', 'Choose the nearest baud setting and inspect its signed error.',
        'AVR uses a 12-bit UBRR and divides by 8 or 16 times (UBRR + 1). The STM32 legacy USART BRR packs the mantissa and fraction. OVER8 leaves bit 3 clear.',
        'At 16 MHz, AVR normal speed and 9600 baud use UBRR = 103, giving about 9615 baud.', [
            field('UART clock (Hz)', '16000000'), field('Target baud', '9600'), field('Register format', uartModes[0],uartModes)
        ], ([clock, baud, mode]) => {
            const hz = numeric(clock,'UART clock'), target = numeric(baud,'Target baud');
            const avr = mode.startsWith('AVR'), samples = mode === uartModes[0] || mode === uartModes[2] ? 16 : 8;
            const source = avr ? hz / samples : hz, min = avr ? 1 : samples, max = avr ? 4096 : 4096 * samples - 1;
            if (target > source / min || target < source / max) throw new Error('Baud rate is outside this register range.');
            const divisor = nearestDivider(source,target,max,min);
            const register = avr ? divisor - 1 : Math.floor(divisor / samples) * 16 + divisor % samples;
            const actual = source / divisor;
            return { [avr ? 'UBRR' : 'BRR']: hex(register,4), 'Actual baud': unit(actual,'baud'), 'Baud error': errorPercent(actual,target) };
        }),
    'can-bit-timing': calculator('CAN Bus Bit Timing & Sample Point Calculator', 'Find nominal Classic CAN timing and the corresponding STM32 bxCAN BTR fields.',
        'Each bit contains one synchronization quantum plus BS1 and BS2. The search minimizes bitrate error first, then sample-point error, and requires BS2 ≥ SJW. BTR uses the encoded values minus one.',
        'At 36 MHz, a prescaler of 4 with BS1 = 15 and BS2 = 2 gives 500 kbit/s at an 88.89% sample point.', [
            field('CAN peripheral clock (Hz)', '36000000'), field('Nominal bitrate (bit/s)', '500000'), field('Target sample point (%)', '87.5'), field('SJW (time quanta)', '1', ['1','2','3','4'])
        ], ([clock, rate, point, jump]) => {
            const hz = numeric(clock,'CAN clock'), target = numeric(rate,'Bitrate'), sample = numeric(point,'Sample point');
            const sjw = Number(jump);
            if (sample >= 100) throw new Error('Sample point must be below 100%.');
            if (target > 1e6 || target > hz / (2 + sjw) || target < hz / (1024 * 25)) throw new Error('The bitrate is outside the supported Classic CAN range.');
            let best = { prescale: 1, bs1: 1, bs2: 1, actual: 0, point: 0, rateError: Infinity, pointError: Infinity };
            for (let bs1 = 1; bs1 <= 16; bs1++) {
                for (let bs2 = sjw; bs2 <= 8; bs2++) {
                    const quanta = 1 + bs1 + bs2;
                    const prescale = nearestDivider(hz / quanta,target,1024);
                    const actual = hz / (prescale * quanta), location = 100 * (1 + bs1) / quanta;
                    const rateError = Math.abs(actual - target), pointError = Math.abs(location - sample);
                    if (rateError < best.rateError || (rateError === best.rateError && pointError < best.pointError))
                        best = { prescale, bs1, bs2, actual, point: location, rateError, pointError };
                }
            }
            const { prescale, bs1, bs2, actual } = best;
            const btr = ((sjw - 1) << 24) | ((bs2 - 1) << 20) | ((bs1 - 1) << 16) | (prescale - 1);
            return { Prescaler: String(prescale), BS1: unit(bs1,'TQ'), BS2: unit(bs2,'TQ'), BTR: hex(btr,8), 'Actual bitrate': unit(actual,'bit/s'), 'Bitrate error': errorPercent(actual,target), 'Sample point': unit(best.point,'%') };
        }),
    'i2c-pullup': calculator('I²C Pull-Up Resistor Min/Max Calculator', 'Find the resistance window allowed by the sink-current and rise-time limits.',
        'Rmin = (VDD − VOL) / IOL. For a 30% to 70% rise, Rmax = tr / (0.8473 × Cbus). Use total bus capacitance and the weakest device’s guaranteed sink capability.',
        'At 3.3 V, VOL = 0.4 V, 3 mA, 200 pF and 300 ns, the pull-up range is about 967 Ω to 1770 Ω.', [
            field('Supply voltage (V)', '3.3'), field('Maximum low voltage (V)', '0.4'), field('Sink current (mA)', '3'), field('Bus capacitance (pF)', '200'), field('Maximum rise time (ns)', '300')
        ], ([supply, low, sink, cap, rise]) => {
            const v = numeric(supply,'Supply'), vol = numeric(low,'Low voltage',0,true);
            if (vol >= v) throw new Error('Low voltage must be less than supply voltage.');
            const min = (v - vol) * 1000 / numeric(sink,'Sink current'), max = 1000 * numeric(rise,'Rise time') / (0.8473 * numeric(cap,'Bus capacitance'));
            return { 'Minimum resistance': unit(min,'Ω'), 'Maximum resistance': unit(max,'Ω'), 'Feasible range': min <= max ? unit(min,'Ω') + ' to ' + unit(max,'Ω') : 'No overlap. Reduce bus capacitance or revise the timing and sink-current assumptions.' };
        }),
    'spi-divider': calculator('SPI Clock Divider Calculator', 'Choose the fastest available SPI clock within a peripheral’s limit.',
        'Enter the clock feeding the SPI controller and the supported integral divisors. The selected divisor keeps the serial clock at or below the slave’s maximum.',
        'From 48 MHz with a 10 MHz limit, divide-by-8 gives a 6 MHz serial clock.', [
            field('SPI source clock (Hz)', '48000000'), field('Maximum serial clock (Hz)', '10000000'), field('Available divisors', '2, 4, 8, 16, 32, 64, 128, 256')
        ], ([clock, rate, options]) => {
            const hz = numeric(clock,'Source clock'), max = numeric(rate,'Clock limit');
            const dividers = options.trim().split(/[\s,]+/).map(v => integer(v,'divider',1)).sort((a,b) => a-b);
            const divider = dividers.find(n => hz / n <= max);
            if (!divider) throw new Error('No available divider keeps the serial clock within the limit.');
            return { Divider: String(divider), 'Serial clock': unit(hz / divider,'Hz'), 'Period': unit(divider / hz * 1e9,'ns') };
        }),
    'usb-endpoint': calculator('USB Full/High-Speed Descriptor & Endpoint Bandwidth Calculator', 'Build a USB 2.0 endpoint descriptor and estimate periodic payload bandwidth.',
        'For full-speed interrupt endpoints, bInterval counts milliseconds. For isochronous and high-speed interrupt endpoints it encodes a power of two in frames or microframes. Periodic rates exclude protocol overhead. Bulk and control transfers have no reserved periodic bandwidth. Isochronous descriptors use data usage and no synchronization.',
        'A high-speed interrupt endpoint with 64 bytes every 125 µs can carry 512000 bytes/s.', [
            field('Bus speed', 'High speed', ['Full speed','High speed']), field('Transfer type', 'Interrupt',usbTypes), field('Endpoint number (1–15)', '1'), field('Direction', 'IN', ['IN','OUT']), field('Payload per transaction (bytes)', '64'), field('Transactions per service interval', '1', ['1','2','3']), field('bInterval', '1')
        ], ([speed, type, endpoint, direction, payload, transactions, interval]) => {
            const hs = speed === 'High speed', periodic = type === 'Interrupt' || type === 'Isochronous';
            const address = integer(endpoint,'endpoint number',1,15) | (direction === 'IN' && type !== 'Control' ? 128 : 0);
            const attributes = { Control: 0, Isochronous: 1, Bulk: 2, Interrupt: 3 }[type]!;
            const max = hs ? 1024 : type === 'Isochronous' ? 1023 : 64;
            const bytes = integer(payload,'packet size',1,max), n = Number(transactions);
            if (!periodic) {
                const allowed = hs ? [type === 'Bulk' ? 512 : 64] : [8,16,32,64];
                if (!allowed.includes(bytes)) throw new Error('Valid packet sizes for this endpoint are ' + allowed.join(', ') + ' bytes.');
            }
            if (n > 1 && (!hs || !periodic || bytes < (n === 2 ? 513 : 683))) throw new Error('Multiple transactions require a high-speed periodic endpoint with at least 513 bytes for two or 683 bytes for three.');
            const exponential = hs || type === 'Isochronous';
            const bInterval = integer(interval,'bInterval',periodic ? 1 : 0,periodic && exponential ? 16 : 255);
            if (n > 1 && bInterval !== 1) throw new Error('High-bandwidth endpoints require bInterval = 1.');
            const packet = bytes | ((n - 1) << 11);
            const descriptor = [7,5,address,attributes,packet & 255,packet >> 8,bInterval];
            const result: Results = { 'Descriptor bytes': descriptor.map(b => hex(b).slice(2)).join(' '), bEndpointAddress: hex(address), wMaxPacketSize: hex(packet,4) };
            if (periodic) {
                const ms = exponential ? 2 ** (bInterval - 1) * (hs ? 0.125 : 1) : bInterval;
                result['Service interval'] = unit(ms,'ms');
                result['Maximum scheduled payload'] = unit(bytes * n * 1000 / ms,'bytes/s');
            } else result['Payload scheduling'] = 'Host scheduled, with no guaranteed periodic payload rate.';
            return result;
        }),
    'modbus-rtu-timing': calculator('Modbus RTU Frame & Inter-Frame Delay Calculator', 'Append the wire-order CRC and calculate transmission and silence intervals.',
        'Enter address, function and data bytes without the CRC. Standard RTU framing uses 11 bits per character (8E1, 8O1 or 8N2). Above 19200 baud this calculator applies the recommended fixed t1.5 and t3.5 timers.',
        '01 03 00 00 00 0A ends in C5 CD. At 9600 baud with 11-bit characters, the eight-byte frame takes about 9.17 ms.', [
            field('Address, function and data (hex bytes)', '01 03 00 00 00 0A'), field('Baud rate', '9600'), field('Serial format', '8E1', ['8E1','8O1','8N2','8N1 (10-bit variant)'])
        ], ([raw, baud, format]) => {
            const bytes = parseHexBytes(raw);
            if (!bytes || bytes.length < 2 || bytes.length > 254) throw new Error('Enter 2–254 complete bytes before the CRC.');
            const parsed = parseCrcFields(crcPresets.modbus.fields);
            if (!parsed.params) throw new Error(parsed.error);
            const crc = Number(calculateCrc(bytes,parsed.params)), frame = [...bytes, crc & 255, crc >> 8];
            const rate = numeric(baud,'Baud rate'), ms = (format.startsWith('8N1') ? 10 : 11) / rate * 1000;
            return { 'RTU frame': frame.map(b => hex(b).slice(2)).join(' '), 'Frame length': unit(frame.length,'bytes'), 'Frame transmission time': unit(frame.length * ms,'ms'), 'Inter-character timeout (t1.5)': unit(rate > 19200 ? 0.75 : 1.5 * ms,'ms'), 'Minimum inter-frame silence (t3.5)': unit(rate > 19200 ? 1.75 : 3.5 * ms,'ms') };
        })
};
