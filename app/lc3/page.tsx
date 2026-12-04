import EmulatorLc3 from '../../components/emulator/EmulatorLc3';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'LC-3 Educational CPU Simulator & 16-bit Decoder | SiliconBench',
    'Assemble and step through LC-3 assembly in your browser with R0–R7 registers, N/Z/P condition codes, 16-bit binary instruction decoder, TRAP x20–x25 console, and x3000 memory inspector.'
);

export default function PageLc3() {
    return <EmulatorLc3 />;
}
