import EmulatorM68k from '../../components/emulator/EmulatorM68k';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Motorola 68000 (m68k) Assembly Simulator | SiliconBench',
    'Write, assemble, and step through Motorola 68000 assembly with D0–D7 & A0–A7 registers, USP/SSP dual stacks, CCR/SR flags, big-endian memory inspector, and TRAP #0 console.'
);

export default function Page68000() {
    return <EmulatorM68k />;
}
