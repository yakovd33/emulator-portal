import Emulator8085 from '../../components/emulator/Emulator8085';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Intel 8085 Assembly Simulator & IDE | SiliconBench',
    'Write, assemble, and step through Intel 8085 assembly in your browser with live register pairs, PSW flags, I/O port LEDs, and a 64KB memory hex editor.'
);

export default function Page8085() {
    return <Emulator8085 />;
}
