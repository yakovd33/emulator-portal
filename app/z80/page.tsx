import EmulatorZ80 from '../../components/emulator/EmulatorZ80';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Zilog Z80 Assembly Simulator & IDE | SiliconBench',
    'Write, assemble, and step through Zilog Z80 assembly with main & shadow register banks (AF/BC/DE/HL), IX/IY index pointers, LDIR block transfers, I/O port LEDs, and a 64KB hex editor.'
);

export default function PageZ80() {
    return <EmulatorZ80 />;
}
