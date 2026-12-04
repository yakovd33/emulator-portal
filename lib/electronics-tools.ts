import { calculator, field, numeric, count, signed, nonnegative, unit, type Results } from './calculator';

const colors = ['Black', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Violet', 'Gray', 'White'];
const multipliers = ['Silver', 'Gold', ...colors];
const tolerances: Record<string, number> = { Brown: 1, Red: 2, Green: 0.5, Blue: 0.25, Violet: 0.1, Gray: 0.05, Gold: 5, Silver: 10 };
const tempco: Record<string, number> = { Black: 250, Brown: 100, Red: 50, Orange: 15, Yellow: 25, Green: 20, Blue: 10, Violet: 5, Gray: 1 };

function bandCalculator(precision: boolean) {
    const fields = [field('First digit', precision ? 'Brown' : 'Yellow', colors.slice(1)), field('Second digit', precision ? 'Black' : 'Violet', colors)];
    if (precision) fields.push(field('Third digit', 'Black', colors));
    fields.push(field('Multiplier', 'Red', multipliers), field('Tolerance', precision ? 'Brown' : 'Gold', Object.keys(tolerances)));
    if (precision) fields.push(field('Temperature coefficient (sixth band)', 'Absent', ['Absent', ...Object.keys(tempco)]));
    return calculator(precision ? '5 & 6-Band Precision Resistor Calculator' : '4-Band Resistor Color Code Calculator',
        'Read the nominal resistance and tolerance range from the band colors.',
        precision ? 'Read the three significant digits first, followed by multiplier and tolerance. Select the last color for a six-band resistor to read its temperature coefficient.' : 'Read from the end opposite the spaced tolerance band. The first two colors give the digits and the third sets the power-of-ten multiplier.',
        precision ? 'Brown, black, black, red and brown give 10 kΩ ±1%.' : 'Yellow, violet, red and gold give 4.7 kΩ ±5%.', fields, values => {
            const digits = precision ? 3 : 2;
            const significant = values.slice(0, digits).reduce((n, color) => n * 10 + colors.indexOf(color), 0);
            const resistance = significant * 10 ** (multipliers.indexOf(values[digits]) - 2);
            const tolerance = tolerances[values[digits + 1]];
            const results: Results = { Resistance: unit(resistance, 'Ω'), Tolerance: '±' + tolerance + '%',
                'Tolerance range': unit(resistance * (1 - tolerance / 100), 'Ω') + ' – ' + unit(resistance * (1 + tolerance / 100), 'Ω') };
            if (precision && values[5] !== 'Absent') results['Temperature coefficient'] = unit(tempco[values[5]], 'ppm/K');
            return results;
        });
}

const e96 = [100,102,105,107,110,113,115,118,121,124,127,130,133,137,140,143,147,150,154,158,162,165,169,174,178,182,187,191,196,200,205,210,215,221,226,232,237,243,249,255,261,267,274,280,287,294,301,309,316,324,332,340,348,357,365,374,383,392,402,412,422,432,442,453,464,475,487,499,511,523,536,549,562,576,590,604,619,634,649,665,681,698,715,732,750,768,787,806,825,845,866,887,909,931,953,976];
const e24 = [10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
const eiaMultiplier: Record<string, number> = { Z: 0.001, Y: 0.01, R: 0.01, X: 0.1, S: 0.1, A: 1, B: 10, H: 10, C: 100, D: 1000, E: 10000, F: 100000 };

export const electronicsPages = {
    'resistor-four-band': bandCalculator(false),
    'resistor-precision': bandCalculator(true),
    'smd-resistor': calculator('SMD Resistor Code (3-Digit, 4-Digit, EIA-96) Decoder', 'Decode a surface-mount resistance marking in ohms.',
        'Numeric markings use the last digit as the multiplier exponent. EIA-96 uses a two-digit table index and a multiplier letter. R between digits denotes a decimal point. A trailing R after two digits uses the EIA-96 multiplier convention.',
        '472 gives 4.7 kΩ, 1002 gives 10 kΩ and 01C gives 10 kΩ.', [field('Marking', '472')], ([raw]) => {
            const code = raw.trim().toUpperCase();
            if (/^0+$/.test(code)) return { Format: 'Zero-ohm link', Resistance: '0 Ω' };
            if (/^\d{3,4}$/.test(code)) return { Format: 'Numeric', Resistance: unit(Number(code.slice(0, -1)) * 10 ** Number(code.slice(-1)), 'Ω') };
            if (/^\d*R\d+$/.test(code)) return { Format: 'Decimal R', Resistance: unit(Number(code.replace('R', '.')), 'Ω') };
            const index = Number(code.slice(0, 2)) - 1;
            if (!/^\d{2}[ZYRXSABHCDEF]$/.test(code) || index < 0 || index >= 96 || !Object.hasOwn(eiaMultiplier, code[2])) throw new Error('Enter a 3-digit, 4-digit, decimal R or EIA-96 code.');
            return { Format: 'EIA-96', Resistance: unit(e96[index] * eiaMultiplier[code[2]], 'Ω') };
        }),
    'voltage-divider': calculator('Voltage Divider & Standard E12/E24 Resistor Matcher', 'Calculate unloaded output and find preferred resistors for a target voltage.',
        'R1 connects to the supply and R2 to ground. The matcher chooses the preferred R1 nearest the entered R1, then the preferred R2 that minimizes output error. Both calculations assume negligible load current.',
        'A 10 V supply with equal 10 kΩ resistors gives 5 V.', [field('Supply (V)', '10'), field('Upper R1 (Ω)', '10000'), field('Lower R2 (Ω)', '10000'), field('Target output (V)', '5'), field('Preferred series', 'E24', ['E12', 'E24'])],
        ([supply, upper, lower, target, series]) => {
            const vin = numeric(supply, 'Supply'), r1 = numeric(upper, 'R1'), r2 = numeric(lower, 'R2'), goal = numeric(target, 'Target');
            if (goal >= vin) throw new Error('Target voltage must be below the supply.');
            const preferred = series === 'E12' ? e24.filter((_, i) => i % 2 === 0) : e24;
            function nearest(ideal: number, error: (r: number) => number) {
                const exponent = Math.floor(Math.log10(ideal)) - 1;
                const candidates = [-1, 0, 1].flatMap(offset => preferred.map(n => n * 10 ** (exponent + offset)));
                return candidates.reduce((best, r) => error(r) < error(best) ? r : best);
            }
            const matched1 = nearest(r1, r => Math.abs(r - r1));
            const output = (a: number, b: number) => vin / (1 + a / b);
            const matched2 = nearest(matched1 * goal / (vin - goal), r => Math.abs(output(matched1, r) - goal));
            const actual = output(matched1, matched2);
            return { 'Entered divider output': unit(output(r1, r2), 'V'), 'Matched R1': unit(matched1, 'Ω'), 'Matched R2': unit(matched2, 'Ω'), 'Matched output': unit(actual, 'V'), 'Target error': unit(100 * (actual - goal) / goal, '%') };
        }),
    'differential-amplifier': calculator('Differential & Instrumentation Amplifier Calculator', 'Compare ideal gain and output for two amplifier topologies.',
        'For a difference amplifier, R and Rg form matched feedback/input ratios on both sides, giving G = R/Rg. For a three-op-amp instrumentation amplifier, the two first-stage feedback resistors are R and the output difference stage has unity gain, giving G = 1 + 2R/Rg. Both models use Vout = Vref + G(V+ − V−) and assume linear operation.',
        'With 10 kΩ feedback, 1 kΩ gain resistance and a 0.1 V differential input, the instrumentation circuit produces 2.1 V above reference.', [
            field('Topology', 'Difference amplifier', ['Difference amplifier', 'Instrumentation amplifier']), field('Positive input (V)', '0.2'), field('Negative input (V)', '0.1'), field('Feedback R (Ω)', '10000'), field('Input / gain resistor Rg (Ω)', '1000'), field('Reference (V)', '0')
        ], ([mode, plus, minus, r, rg, ref]) => {
            const ratio = numeric(r, 'R') / numeric(rg, 'Rg');
            const gain = mode === 'Difference amplifier' ? ratio : 1 + 2 * ratio;
            const difference = signed(plus, 'Positive input') - signed(minus, 'Negative input');
            return { Gain: unit(gain, 'V/V'), 'Differential input': unit(difference, 'V'), 'Ideal output': unit(signed(ref, 'Reference') + gain * difference, 'V') };
        }),
    'lm317-regulator': calculator('LM317 Adjustable Voltage Regulator Calculator', 'Calculate the nominal output voltage from the adjustment network.',
        'R1 runs from OUT to ADJ and R2 from ADJ to ground. Vout = Vref(1 + R2/R1) + Iadj × R2. Regulation also depends on input headroom, minimum load and temperature.',
        '240 Ω and 720 Ω give 5 V at a 1.25 V reference when adjustment current is zero.', [
            field('R1, OUT to ADJ (Ω)', '240'), field('R2, ADJ to ground (Ω)', '720'), field('Reference voltage (V)', '1.25'), field('Adjustment current (µA)', '50')
        ], ([upper, lower, reference, adjust]) => {
            const r1 = numeric(upper, 'R1'), r2 = nonnegative(lower, 'R2'), ref = numeric(reference, 'Reference voltage');
            return { 'Nominal output': unit(ref * (1 + r2 / r1) + nonnegative(adjust, 'Adjustment current') * 1e-6 * r2, 'V'), 'R1 current': unit(1000 * ref / r1, 'mA') };
        }),
    'zener-regulator': calculator('Zener Diode Shunt Regulator Calculator', 'Size the series resistor for a load and estimate worst-case no-load Zener power.',
        'At the specified supply, the series resistor carries the maximum load current plus the selected minimum Zener current. With the load disconnected, all resistor current flows through the diode. Supply and diode voltages are treated as constant.',
        'From 12 V to 5.1 V, a 20 mA load plus 5 mA of Zener current needs 276 Ω.', [
            field('Supply (V)', '12'), field('Zener voltage (V)', '5.1'), field('Maximum load (mA)', '20'), field('Minimum Zener current (mA)', '5')
        ], ([supply, zener, load, bias]) => {
            const vin = numeric(supply, 'Supply'), vz = numeric(zener, 'Zener voltage');
            if (vin <= vz) throw new Error('Supply must exceed the Zener voltage.');
            const amps = (nonnegative(load, 'Load') + numeric(bias, 'Zener current')) / 1000;
            return { 'Series resistor': unit((vin - vz) / amps, 'Ω'), 'Resistor dissipation': unit((vin - vz) * amps, 'W'), 'No-load Zener current': unit(amps * 1000, 'mA'), 'No-load Zener dissipation': unit(vz * amps, 'W') };
        }),
    'led-array': calculator('LED Current-Limiting Resistor Calculator (Array)', 'Size a separate series resistor for each parallel LED string.',
        'Each string contains the same number of series LEDs with the same forward voltage. Resistor power is given per string. Total supply current scales with the number of parallel strings.',
        'Two strings of three 2 V LEDs at 20 mA from 12 V each need 300 Ω and draw 40 mA in total.', [
            field('Supply (V)', '12'), field('Forward voltage per LED (V)', '2'), field('LEDs per series string', '3'), field('Parallel strings', '2'), field('Current per string (mA)', '20')
        ], ([supply, forward, series, parallel, current]) => {
            const drop = numeric(supply, 'Supply') - numeric(forward, 'Forward voltage') * count(series, 'LEDs per string');
            if (drop <= 0) throw new Error('Supply must exceed the total forward voltage of one string.');
            const strings = count(parallel, 'Parallel strings'), ma = numeric(current, 'Current per string');
            return { 'Resistance per string': unit(drop * 1000 / ma, 'Ω'), 'Resistor power per string': unit(drop * ma / 1000, 'W'), 'Resistors required': String(strings), 'Total supply current': unit(ma * strings, 'mA') };
        }),
    'decibel-gain': calculator('Decibel (dB / dBV / dBu) Gain & Attenuation Calculator', 'Compare RMS voltages and express the output level relative to 1 V and 0.775 V.',
        'Voltage gain is 20 log₁₀(Vout/Vin). Negative gain indicates attenuation. Output dBV uses 1 Vrms as its reference and dBu uses 0.775 Vrms. The equivalent power ratio assumes equal impedances.',
        'From 1 Vrms to 0.5 Vrms, gain is approximately −6.02 dB.', [field('Input RMS voltage (V)', '1'), field('Output RMS voltage (V)', '0.5')],
        ([input, output]) => {
            const vin = numeric(input, 'Input voltage'), vout = numeric(output, 'Output voltage'), ratio = vout / vin;
            return { 'Voltage ratio': unit(ratio, 'V/V'), 'Power ratio (equal impedances)': unit(ratio ** 2, 'W/W'), 'Gain / attenuation': unit(20 * Math.log10(ratio), 'dB'), 'Output in dBV': unit(20 * Math.log10(vout), 'dBV'), 'Output in dBu': unit(20 * Math.log10(vout / 0.775), 'dBu') };
        }),
    'pcb-trace-width': calculator('IPC-2221 External/Internal PCB Trace Width Calculator', 'Estimate copper trace width for a specified current and temperature rise.',
        'The IPC-2221 curve fit uses I = k × ΔT^0.44 × A^0.725, with area in square mils. External layers use k = 0.048 and internal layers use 0.024. Actual heating depends on stackup, nearby copper and airflow.',
        'At 1 A, a 10 °C rise and 35 µm copper, an external trace is approximately 0.30 mm wide.', [
            field('Layer', 'External', ['External', 'Internal']), field('Current (A)', '1'), field('Allowed temperature rise (°C)', '10'), field('Finished copper thickness (µm)', '35')
        ], ([layer, current, rise, thickness]) => {
            const k = layer === 'External' ? 0.048 : 0.024;
            const area = (numeric(current, 'Current') / (k * numeric(rise, 'Temperature rise') ** 0.44)) ** (1 / 0.725);
            const mil = area / (numeric(thickness, 'Copper thickness') / 25.4);
            return { 'Trace width': unit(mil * 0.0254, 'mm'), 'Trace width in mils': unit(mil, 'mil'), 'Copper cross-section': unit(area, 'mil²') };
        }),
    'pcb-via': calculator('PCB Via Current Capacity & Resistance Calculator', 'Estimate barrel resistance and current at a specified copper current density.',
        'Model the copper plating as a hollow cylinder around the finished hole. Resistance uses copper resistivity of 1.724 × 10⁻⁸ Ω·m at 20 °C. The current estimate multiplies plating area by your chosen current-density limit. Choose that limit from your board’s thermal design or fabrication guidance.',
        'A 0.30 mm finished hole with 25 µm plating through a 1.6 mm board has approximately 1.08 mΩ barrel resistance.', [
            field('Finished hole diameter (mm)', '0.30'), field('Barrel plating thickness (µm)', '25'), field('Via length (mm)', '1.6'), field('Assumed allowable current density (A/mm²)', '20')
        ], ([hole, plating, length, density]) => {
            const t = numeric(plating, 'Plating thickness') / 1000;
            const area = Math.PI * t * (numeric(hole, 'Hole diameter') + t);
            return { 'Copper cross-section': unit(area, 'mm²'), 'Barrel resistance at 20 °C': unit(0.01724 * numeric(length, 'Via length') / area, 'mΩ'), 'Current at selected density': unit(area * numeric(density, 'Allowable current density'), 'A') };
        }),
    'pcb-impedance': calculator('Microstrip & Stripline Characteristic Impedance (Z₀) Calculator', 'Estimate single-ended trace impedance above a plane or centered between two planes.',
        'Enter the dielectric gap h from the trace surface to the nearest plane. For centered stripline the full plane spacing is b = 2h + t. These logarithmic approximations assume a uniform dielectric and omit solder mask, copper roughness and etching effects.',
        'For a 0.30 mm wide microstrip, 0.18 mm gap, 35 µm copper and εr = 4.2, the estimate is about 50 Ω.', [
            field('Geometry', 'Microstrip', ['Microstrip', 'Centered stripline']), field('Trace width (mm)', '0.30'), field('Gap to reference plane (mm)', '0.18'), field('Trace thickness (µm)', '35'), field('Relative permittivity εr', '4.2')
        ], ([mode, width, gap, thickness, dielectric]) => {
            const w = numeric(width, 'Width'), h = numeric(gap, 'Plane gap'), t = numeric(thickness, 'Copper thickness') / 1000;
            const er = numeric(dielectric, 'Relative permittivity', 1, true);
            const effectiveWidth = 0.8 * w + t;
            const z = mode === 'Microstrip' ? 87 / Math.sqrt(er + 1.41) * Math.log(5.98 * h / effectiveWidth)
                : 60 / Math.sqrt(er) * Math.log(1.9 * (2 * h + t) / effectiveWidth);
            if (z <= 0) throw new Error('This geometry is outside the range of the logarithmic approximation.');
            return { 'Estimated characteristic impedance': unit(z, 'Ω') };
        }),
    'regulator-thermal': calculator('Linear Regulator Thermal Dissipation & Heatsink Calculator', 'Calculate regulator power loss and the thermal resistance budget for a heatsink.',
        'Assuming negligible quiescent current, P = (Vin − Vout) × I. Subtract junction-to-case and case-to-sink thermal resistance from (Tj,max − Ta)/P to find the maximum sink-to-ambient resistance.',
        'Dropping 12 V to 5 V at 0.5 A dissipates 3.5 W. With 100 °C of headroom and a 5 °C/W package and interface path, the sink budget is about 23.6 °C/W.', [
            field('Input voltage (V)', '12'), field('Output voltage (V)', '5'), field('Load current (A)', '0.5'), field('Ambient temperature (°C)', '25'), field('Maximum junction temperature (°C)', '125'), field('Junction-to-case (°C/W)', '4'), field('Case-to-sink (°C/W)', '1')
        ], ([input, output, current, ambient, junction, jc, cs]) => {
            const drop = numeric(input, 'Input voltage') - nonnegative(output, 'Output voltage');
            if (drop <= 0) throw new Error('Input voltage must exceed output voltage.');
            const headroom = signed(junction, 'Junction temperature') - signed(ambient, 'Ambient temperature');
            if (headroom <= 0) throw new Error('Maximum junction temperature must exceed ambient temperature.');
            const power = drop * numeric(current, 'Load current'), budget = headroom / power;
            const sink = budget - nonnegative(jc, 'Junction-to-case resistance') - nonnegative(cs, 'Case-to-sink resistance');
            return { 'Power dissipation': unit(power, 'W'), 'Total thermal resistance budget': unit(budget, '°C/W'), 'Maximum sink-to-ambient resistance': sink > 0 ? unit(sink, '°C/W') : 'No positive heatsink budget. Reduce dissipation or improve the package and interface thermal path.' };
        })
};
