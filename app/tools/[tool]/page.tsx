import { notFound } from 'next/navigation';
import Brand from '../../../components/Brand';
import { pageMetadata } from '../../../lib/metadata';
import { toolPages } from '../../../lib/tool-pages';
import { toolDetails } from '../../../lib/tool-details';
import ToolForm from './ToolForm';
import DisplayTools from './DisplayTools';
import Base64Tool from './Base64Tool';
import HashTool from './HashTool';
import { isHashToolId } from '../../../lib/hash-tool-config';
import ChecksumTool from './ChecksumTool';
import { isChecksumToolId } from '../../../lib/checksums';
import KeyTools from './KeyTools';
import { isKeyToolId } from '../../../lib/key-tools';

import { webPages, networkingPages, developerPages, isWebTool, type WebToolId } from '../../../lib/web-tool-pages';
import WebTool from './WebTool';
import { engineeringPages, firmwareToolGroups, discreteToolGroups, isEngineeringTool } from '../../../lib/engineering-pages';

const pages = { ...toolPages, ...webPages, ...engineeringPages };
type PageId = keyof typeof pages;

export function generateStaticParams() {
    return Object.keys(pages).map(tool => ({ tool }));
}

async function getTool(params: PageProps<'/tools/[tool]'>['params']) {
    const { tool } = await params;
    if (!Object.hasOwn(pages, tool)) notFound();
    return tool as PageId;
}

export async function generateMetadata({ params }: PageProps<'/tools/[tool]'>) {
    const page = pages[await getTool(params)];
    return pageMetadata(`${page.title} | SiliconBench`, page.description);
}

const controls = ['NUL', 'SOH', 'STX', 'ETX', 'EOT', 'ENQ', 'ACK', 'BEL', 'BS', 'HT', 'LF', 'VT', 'FF', 'CR', 'SO', 'SI', 'DLE', 'DC1', 'DC2', 'DC3', 'DC4', 'NAK', 'SYN', 'ETB', 'CAN', 'EM', 'SUB', 'ESC', 'FS', 'GS', 'RS', 'US'];

const relatedToolGroups: PageId[][] = [
    ...firmwareToolGroups,
    discreteToolGroups[0],
    [...discreteToolGroups[1], 'twos-complement', 'ones-complement', 'gray-code'],
    [...discreteToolGroups[2], 'parity-bit'],
    Object.keys(networkingPages) as WebToolId[],
    Object.keys(developerPages) as WebToolId[],
    ['octal-converter', 'bcd-converter', 'excess-3-aiken', 'gray-code', 'arbitrary-base', 'twos-complement', 'ones-complement', 'parity-bit'],
    ['ascii-converter', 'unicode-inspector', 'base64', 'base32-base58', 'url-encoder', 'html-entities', 'escape-sequences', 'hex-dump'],
    ['rgb565-converter', 'rgb888-converter', 'seven-segment', 'alphanumeric-display', 'dot-matrix', 'monochrome-bitmap'],
    ['data-size', 'data-rate', 'video-bandwidth', 'camera-storage'],
    ['md5-hash', 'sha1-hash', 'sha256-hash', 'sha512-hash', 'sha3-hash', 'blake2-hash', 'ripemd160-hash', 'file-checksum'],
    ['crc8', 'crc16-modbus', 'crc16-ccitt', 'crc32', 'crc-custom', 'luhn'],
    ['hmac-generator', 'jwt-decoder', 'uuid-generator', 'password-hash', 'classical-ciphers', 'password-entropy'],
    ['resistor-four-band', 'resistor-precision', 'smd-resistor', 'voltage-divider', 'capacitor-code', 'resistor-network', 'capacitor-network', 'rc-filter', 'rl-filter', 'lc-resonance'],
    ['led-resistor', 'led-array', 'zener-regulator', 'lm317-regulator', 'differential-amplifier', 'timer-astable', 'timer-monostable', 'opamp-gain'],
    ['adc-resolution', 'dac-output', 'nyquist-aliasing', 'dbm-converter', 'decibel-gain'],
    ['pcb-trace-width', 'pcb-via', 'pcb-impedance', 'regulator-thermal', 'battery-life']
];

function AsciiTable() {
    return (
        <details className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
            <summary className="cursor-pointer text-lg font-bold text-slate-100">ASCII reference table (00–7F)</summary>
            <p className="mt-2 text-sm text-slate-400">Each cell shows the hexadecimal code and its character or control abbreviation.</p>
            <div className="mt-4 overflow-x-auto">
                <table className="w-full font-mono text-xs text-slate-300">
                    <caption className="sr-only">ASCII codes 00 to 7F</caption>
                    <tbody>{Array.from({ length: 16 }, (_, row) => (
                        <tr key={row}>{Array.from({ length: 8 }, (_, col) => {
                            const code = row * 8 + col;
                            const symbol = code < 32 ? controls[code] : code === 32 ? 'SP' : code === 127 ? 'DEL' : String.fromCharCode(code);
                            return <td key={code} className="border border-slate-800 px-2 py-1.5 whitespace-nowrap"><span className="text-sky-400">{code.toString(16).toUpperCase().padStart(2, '0')}</span> {symbol}</td>;
                        })}</tr>
                    ))}</tbody>
                </table>
            </div>
        </details>
    );
}

export default async function ToolPage({ params }: PageProps<'/tools/[tool]'>) {
    const id = await getTool(params);
    const page = pages[id];
    const details = isWebTool(id) || isEngineeringTool(id) ? undefined : toolDetails[id];
    const related = relatedToolGroups.find(group => group.includes(id));
    if (!related) throw new Error(`Missing related tools for ${id}`);
    return (
        <>
            <header className="sticky top-0 z-40 bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-800/90">
                <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Brand href="/index.html" subtitle="Engineering Tools" />
                    <a href="/index.html#tool-directory" className="text-xs font-semibold text-sky-300 hover:text-sky-200">← Tool Directory</a>
                </div>
            </header>
            <main className="bg-grid-pattern border-b border-slate-800 min-h-[calc(100vh-4rem)]">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
                    <span className="inline-flex rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-mono text-sky-300">ENGINEERING TOOLS</span>
                    <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-100">{page.title}</h1>
                    <p className="mt-3 text-sm text-slate-400">{page.description} All calculations run locally in your browser.</p>
                    {isWebTool(id) || isEngineeringTool(id) ? <WebTool key={id} id={id} fields={pages[id].fields} /> : isKeyToolId(id) ? <KeyTools key={id} id={id} /> : isChecksumToolId(id) ? <ChecksumTool key={id} id={id} /> : isHashToolId(id) ? <HashTool key={id} id={id} /> : id === 'base64' ? <Base64Tool /> : id === 'seven-segment' || id === 'alphanumeric-display' || id === 'dot-matrix' || id === 'monochrome-bitmap' ? <DisplayTools id={id} /> : <ToolForm key={id} id={id} page={toolPages[id]} />}
                    <div className="mt-12 space-y-6">
                        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-slate-100">How it works</h2>
                            <p className="mt-3 text-sm leading-relaxed text-slate-400">{page.guide}</p>
                            {id === 'pcb-trace-width' && <a href="https://www.digikey.com/en/resources/conversion-calculators/conversion-calculator-pcb-trace-width" className="text-sm text-sky-300 hover:underline">DigiKey trace width equations</a>}
                            {id === 'pcb-impedance' && <a href="https://www.ti.com/lit/an/snla035/snla035.pdf" className="text-sm text-sky-300 hover:underline">Texas Instruments transmission line design guide</a>}
                            <div className="mt-5 rounded-xl border border-sky-500/25 bg-sky-500/5 p-4">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">Example</h3>
                                <p className="mt-2 text-sm text-slate-200">{page.example}</p>
                            </div>
                        </section>
                        {details && <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-slate-100">How to use this tool</h2>
                            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-300 marker:text-sky-400">
                                {details.steps.map(step => <li key={step}>{step}</li>)}
                            </ol>
                            <h3 className="mt-6 text-sm font-bold text-slate-100">Useful notes and limitations</h3>
                            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-400 marker:text-sky-400">
                                {details.notes.map(note => <li key={note}>{note}</li>)}
                            </ul>
                        </section>}
                        {id === 'ascii-converter' && <AsciiTable />}
                        <nav aria-label="Related engineering tools" className="border-t border-slate-800 pt-6">
                            <h2 className="text-lg font-bold text-slate-100">Related tools</h2>
                            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                                {related.filter(key => key !== id).map(key => <li key={key}><a className="text-sky-300 hover:text-sky-200 hover:underline" href={`/tools/${key}`}>{pages[key].title}</a></li>)}
                            </ul>
                        </nav>
                    </div>
                </div>
            </main>
        </>
    );
}
