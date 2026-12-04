import { calculator, field, numeric, count, unit } from '../calculator';
import { integer, hex, nearestDivider, errorPercent } from './numbers';

export const timerPages = {
    '8051-timer-reload': calculator('8051 Timer (THx/TLx) Reload Calculator', 'Convert a desired overflow interval into timer preload bytes.',
        'Select the timer clock divisor for your core. Mode 1 loads a 16-bit counter in software. Mode 2 initializes TLx and uses THx for automatic 8-bit reload. The interval excludes interrupt and software reload latency.',
        'At 12 MHz on a 12T core, a 1 ms overflow takes 1000 ticks. Mode 1 starts at 0xFC18.', [
            field('Oscillator clock (Hz)', '12000000'), field('Clocks per timer tick', '12', ['1','6','12']), field('Overflow interval (µs)', '1000'), field('Mode', '16-bit mode 1', ['16-bit mode 1','8-bit mode 2'])
        ], ([osc, cycles, interval, mode]) => {
            const hz = numeric(osc, 'Oscillator clock') / Number(cycles);
            const us = numeric(interval, 'Interval');
            const capacity = mode === '16-bit mode 1' ? 65536 : 256;
            const ideal = hz * us / 1e6;
            if (ideal < 1 || ideal > capacity) throw new Error('The interval falls outside the selected counter range.');
            const ticks = Math.round(ideal), preload = capacity - ticks;
            const actual = ticks / hz * 1e6;
            return { THx: hex(capacity === 256 ? preload : preload >>> 8), TLx: hex(preload & 255), Ticks: String(ticks), 'Actual interval': unit(actual,'µs'), 'Timing error': errorPercent(actual,us) };
        }),
    'stm32-timer': calculator('STM32 Timer Prescaler (PSC) & Auto-Reload (ARR) Calculator', 'Find the closest edge-aligned update rate using the timer kernel clock.',
        'The counter divides its input by PSC + 1 and overflows after ARR + 1 ticks. Enter the timer kernel frequency after APB clock selection. The search prefers the smallest prescaler at equal frequency error and assumes repetition count zero.',
        'A 72 MHz timer produces 1 kHz with PSC = 1 and ARR = 35999 on a 16-bit counter.', [
            field('Timer kernel clock (Hz)', '72000000'), field('Target update rate (Hz)', '1000'), field('ARR width (bits)', '16', ['16','32'])
        ], ([clock, rate, width]) => {
            const hz = numeric(clock, 'Kernel clock'), target = numeric(rate, 'Target rate'), capacity = 2 ** Number(width);
            // STM32 general-purpose timers block counting when ARR is zero.
            if (target > hz / 2 || target < hz / (65536 * capacity)) throw new Error('Target exceeds the available PSC and nonzero ARR range.');
            let bestP = 1, bestA = 2, error = Infinity;
            for (let p = 1; p <= 65536; p++) {
                const a = nearestDivider(hz / p, target, capacity, 2);
                const delta = Math.abs(hz / (p * a) - target);
                if (delta < error) { bestP = p; bestA = a; error = delta; }
                if (error === 0 || hz / (2 * p) < target) break;
            }
            const actual = hz / (bestP * bestA);
            return { PSC: String(bestP - 1), ARR: String(bestA - 1), 'Actual update rate': unit(actual,'Hz'), 'Frequency error': errorPercent(actual,target) };
        }),
    'avr-timer-ocr': calculator('AVR Timer/Counter OCR Calculator', 'Find a CTC compare value for an interrupt or a toggling output pin.',
        'CTC clears the timer on compare match. A pin toggled on every match needs two matches per waveform period. This model uses the ATmega328P Timer0/1 prescaler choices.',
        'At 16 MHz with divide-by-64, OCR = 249 produces 1000 compare matches per second.', [
            field('CPU clock (Hz)', '16000000'), field('Prescaler', '64', ['1','8','64','256','1024']), field('Counter width (bits)', '8', ['8','16']), field('Target frequency (Hz)', '1000'), field('Output', 'Compare interrupt', ['Compare interrupt','Toggle pin'])
        ], ([clock, prescale, width, rate, mode]) => {
            const hz = numeric(clock, 'CPU clock') / Number(prescale) / (mode === 'Toggle pin' ? 2 : 1);
            const target = numeric(rate, 'Target frequency'), capacity = 2 ** Number(width);
            if (target > hz || target < hz / capacity) throw new Error('Choose a different prescaler or counter width for this frequency.');
            const ticks = nearestDivider(hz,target,capacity), actual = hz / ticks;
            return { OCR: String(ticks - 1), 'Actual frequency': unit(actual,'Hz'), 'Frequency error': errorPercent(actual,target) };
        }),
    'esp32-ledc': calculator('ESP32 LEDC PWM Frequency/Resolution Calculator', 'Calculate a fractional clock divider for a PWM frequency and duty resolution.',
        'This model uses the original ESP32 LEDC timer with a 10.8 fixed-point divider and a 1–20 bit duty counter. Choose Auto for the highest feasible resolution at the requested frequency.',
        'An 80 MHz source gives exactly 5 kHz at 10 bits with a divider of 15.625.', [
            field('Source clock (Hz)', '80000000'), field('Target PWM frequency (Hz)', '5000'), field('Duty resolution (bits)', '10', ['Auto', ...Array.from({length:20}, (_,i) => String(i + 1))])
        ], ([clock, rate, resolution]) => {
            const hz = numeric(clock,'Source clock'), target = numeric(rate,'Target frequency');
            const resolutions = resolution === 'Auto' ? Array.from({length:20}, (_,i) => 20 - i) : [Number(resolution)];
            for (const bits of resolutions) {
                const scaled = hz / 2 ** bits * 256;
                if (scaled / target < 256 || scaled / target > 0x3ffff) continue;
                const raw = nearestDivider(scaled,target,0x3ffff,256), actual = scaled / raw;
                return { 'Duty resolution': unit(bits,'bits'), 'Clock divider': String(raw / 256), 'Divider register': hex(raw,5), 'Actual frequency': unit(actual,'Hz'), 'Frequency error': errorPercent(actual,target) };
            }
            throw new Error('The divider cannot produce this frequency at the chosen resolution.');
        }),
    'pll-clock-tree': calculator('PLL Clock Tree Multiplier/Divider Calculator', 'Follow the input clock through the PLL, system divider and peripheral bus.',
        'The model uses integer divisors and an integer multiplier. Check your chip’s reference-input, VCO and bus frequency limits separately.',
        '8 MHz divided by 2 and multiplied by 36 gives a 144 MHz VCO. A divide-by-2 output supplies 72 MHz.', [
            field('Source clock (Hz)', '8000000'), field('Input divider', '2'), field('PLL multiplier', '36'), field('Output divider', '2'), field('Bus divider', '2')
        ], ([clock, input, multiplier, output, bus]) => {
            const ref = numeric(clock,'Source clock') / count(input,'Input divider'), vco = ref * count(multiplier,'Multiplier');
            const system = vco / count(output,'Output divider');
            return { 'PLL reference': unit(ref,'Hz'), VCO: unit(vco,'Hz'), 'System clock': unit(system,'Hz'), 'Bus clock': unit(system / count(bus,'Bus divider'),'Hz') };
        }),
    'watchdog-timeout': calculator('Watchdog Timer (WDT) Timeout Calculator', 'Estimate nominal, shortest and longest watchdog timeouts.',
        'For a downcounter that expires after reload + 1 ticks, timeout is (reload + 1) × prescaler / oscillator frequency. The earliest expiry occurs with the fastest oscillator.',
        'At 32 kHz with divide-by-32 and reload 999, the nominal timeout is one second.', [
            field('Watchdog clock (Hz)', '32000'), field('Prescaler', '32'), field('Reload value (decimal or hex)', '999'), field('Clock tolerance (±%)', '5')
        ], ([clock, prescaler, reload, tolerance]) => {
            const hz = numeric(clock,'Watchdog clock'), ticks = integer(reload,'reload value',0,0xffffffff) + 1;
            const fraction = numeric(tolerance,'Tolerance',0,true) / 100;
            if (fraction >= 1) throw new Error('Clock tolerance must be below 100%.');
            const ms = ticks * count(prescaler,'Prescaler') / hz * 1000;
            return { 'Nominal timeout': unit(ms,'ms'), 'Earliest expiry': unit(ms / (1 + fraction),'ms'), 'Latest expiry': unit(ms / (1 - fraction),'ms') };
        })
};
