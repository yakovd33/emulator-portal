import { convertBase, type NumberBase } from '../../lib/convert';
import { baseNames } from '../../lib/converter-pages';

type Guide = {
    steps: string[];
    example: string;
    inputs: string[];
};

const guides: Record<NumberBase, Partial<Record<NumberBase, Guide>>> = {
    2: {
        10: {
            steps: [
                'Assign each bit a power of 2, starting with 2⁰ at the rightmost whole-number digit.',
                'Add the place values wherever the bit is 1. Digits after the point use negative powers of 2.'
            ],
            example: '1010.101₂ = 8 + 2 + ½ + ⅛ = 10.625₁₀.',
            inputs: ['1010', '101010', '11111111', '1010.101']
        },
        16: {
            steps: [
                'Group the binary digits in fours, starting at the radix point and moving outward.',
                'Pad incomplete groups with zeros on the outside, then replace each group with its hexadecimal digit.'
            ],
            example: '101010₂ becomes 0010 1010₂. The groups are 2 and A, so the result is 2A₁₆.',
            inputs: ['1010', '101010', '11111111', '1010.101']
        }
    },
    10: {
        2: {
            steps: [
                'Divide the whole number by 2 repeatedly, recording each remainder. Read the remainders from bottom to top.',
                'For a fractional part, multiply it by 2 repeatedly and read each whole-number digit from top to bottom.'
            ],
            example: '42 ÷ 2 gives remainders 0, 1, 0, 1, 0, 1. Reading backward gives 101010₂.',
            inputs: ['10', '42', '255', '10.625']
        },
        16: {
            steps: [
                'Divide the whole number by 16 repeatedly, recording each remainder. Read the remainders from bottom to top.',
                'Write remainders 10–15 as A–F. For a fraction, multiply the fractional part by 16 repeatedly and read the whole-number digits in order.'
            ],
            example: '42 ÷ 16 = 2 remainder 10 (A), so 42₁₀ = 2A₁₆.',
            inputs: ['10', '42', '255', '10.625']
        }
    },
    16: {
        2: {
            steps: [
                'Replace every hexadecimal digit with its four-bit binary equivalent.',
                'Keep the radix point in place. Leading zeros in the whole-number part can be omitted.'
            ],
            example: '2A₁₆ = 0010 1010₂, or 101010₂ without the leading zeros.',
            inputs: ['A', '2A', 'FF', 'A.A']
        },
        10: {
            steps: [
                'Replace A–F with their decimal values 10–15 and assign each digit a power of 16.',
                'Multiply each digit by its place value and add the results. Digits after the radix point use negative powers of 16.'
            ],
            example: '2A₁₆ = (2 × 16) + (10 × 1) = 42₁₀.',
            inputs: ['A', '2A', 'FF', 'A.A']
        }
    }
};

const links: { from: NumberBase; to: NumberBase; href: string }[] = [
    { from: 2, to: 10, href: '/converter?from=binary' },
    { from: 10, to: 2, href: '/converter' },
    { from: 2, to: 16, href: '/converter/binary-to-hexadecimal' },
    { from: 16, to: 2, href: '/converter/hexadecimal-to-binary' },
    { from: 16, to: 10, href: '/converter/hexadecimal-to-decimal' },
    { from: 10, to: 16, href: '/converter/decimal-to-hexadecimal' }
];

export default function ConverterGuide({ from, to }: { from: NumberBase; to: NumberBase }) {
    const guide = guides[from][to];
    if (!guide) throw new Error(`Unsupported conversion: base ${from} to base ${to}`);
    const source = baseNames[from];
    const target = baseNames[to];

    return (
        <div className="mt-12 space-y-8 text-sm leading-relaxed text-slate-400">
            <section aria-labelledby="conversion-guide-title" className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
                <h2 id="conversion-guide-title" className="text-xl font-bold text-slate-100">How to convert {source.toLowerCase()} to {target.toLowerCase()}</h2>
                <p className="mt-3">{source} is base {from}; {target.toLowerCase()} is base {to}. The same value can be written in either number system using different digits and place values.</p>
                <ol className="mt-4 list-decimal space-y-2 pl-5 marker:text-sky-400">
                    {guide.steps.map(step => <li key={step}>{step}</li>)}
                </ol>
                <div className="mt-5 rounded-xl border border-sky-500/25 bg-sky-500/5 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">Worked example</h3>
                    <p className="mt-2 text-slate-200">{guide.example}</p>
                </div>
            </section>

            <section aria-labelledby="conversion-table-title" className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
                <h2 id="conversion-table-title" className="text-xl font-bold text-slate-100">{source} to {target.toLowerCase()} conversion examples</h2>
                <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-700 text-xs uppercase tracking-wider text-slate-400">
                            <tr><th scope="col" className="pb-3 pr-4">{source} (base {from})</th><th scope="col" className="pb-3">{target} (base {to})</th></tr>
                        </thead>
                        <tbody className="font-mono text-slate-200">
                            {guide.inputs.map(value => <tr key={value} className="border-b border-slate-800 last:border-0"><td className="py-2.5 pr-4">{value}</td><td className="py-2.5 text-sky-300">{convertBase(value, from, to).result}</td></tr>)}
                        </tbody>
                    </table>
                </div>
            </section>

            <section aria-labelledby="conversion-questions-title">
                <h2 id="conversion-questions-title" className="text-xl font-bold text-slate-100">Common questions</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                        <h3 className="font-semibold text-slate-200">Can I convert fractions and negative numbers?</h3>
                        <p className="mt-2">Yes. Enter a leading minus sign for negative values and a point for fractions. This converts the numeric value, not a fixed-width two’s complement bit pattern.</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                        <h3 className="font-semibold text-slate-200">What do parentheses or an ellipsis mean?</h3>
                        <p className="mt-2">Parentheses identify repeating fractional digits, such as decimal 0.(3) or binary 0.(01). An ellipsis means the output was truncated rather than rounded.</p>
                    </div>
                </div>
                <p className="mt-4 text-xs text-slate-500">Enter digits without prefixes such as 0x or 0b. Hexadecimal digits A–F can be uppercase or lowercase.</p>
            </section>

            <nav aria-label="Related number converters" className="border-t border-slate-800 pt-6">
                <h2 className="text-lg font-bold text-slate-100">Related converters</h2>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    {links.filter(link => link.from !== from || link.to !== to).map(link => (
                        <li key={link.href}><a href={link.href} className="text-sky-300 hover:text-sky-200 hover:underline">{baseNames[link.from]} to {baseNames[link.to]}</a></li>
                    ))}
                </ul>
            </nav>
        </div>
    );
}
