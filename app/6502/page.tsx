import Emulator6502 from '../../components/emulator/Emulator6502';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'MOS 6502 Assembly Simulator & 32×32 Screen | SiliconBench',
    'Assemble and step through MOS 6502 assembly with A/X/Y registers, NV-BDIZC flags, Zero-Page inspector, Page $01 stack trace, and a built-in 32×32 pixel memory-mapped screen.'
);

export default function Page6502() {
    return <Emulator6502 />;
}
