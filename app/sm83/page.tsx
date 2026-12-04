import EmulatorSm83 from '../../components/emulator/EmulatorSm83';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Game Boy / Sharp SM83 Assembly Simulator | SiliconBench',
    'Assemble and step through Game Boy Sharp SM83 code with playable demos, keyboard joypad, serial debug output, a 160×144 DMG display, and a 64KB memory map.'
);

export default function PageSm83() {
    return <EmulatorSm83 />;
}
