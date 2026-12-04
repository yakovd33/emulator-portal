import EmulatorChip8 from '../../components/emulator/EmulatorChip8';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'CHIP-8 / Super-CHIP VM Emulator | SiliconBench',
    'Write and step through CHIP-8 assembly in your browser with V0–VF registers, 64×32 monochrome XOR sprite display, built-in hex fontset, 16-key hex keypad, and 4KB memory inspector.'
);

export default function PageChip8() {
    return <EmulatorChip8 />;
}
