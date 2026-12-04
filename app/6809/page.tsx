import EmulatorM6809 from '../../components/emulator/EmulatorM6809';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Motorola 6809 Assembly Simulator | SiliconBench',
    'Assemble and step through Motorola 6809 code in your browser with A/B/D accumulators, X/Y index registers, dual U & S stacks, Direct Page (DP), LEAX indexed modes, and 64KB big-endian memory.'
);

export default function PageM6809() {
    return <EmulatorM6809 />;
}
