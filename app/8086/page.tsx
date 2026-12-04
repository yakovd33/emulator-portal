import Emulator8086 from '../../components/emulator/Emulator8086';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Intel 8086 / x86-16 Assembly Simulator & IDE | SiliconBench',
    'Write and debug 16-bit x86 assembly in your browser with 8086 Studio: AX-DX high/low split view, segmented 1MB memory, FLAGS, live stack frames, and INT 21H console.'
);

export default function Page8086() {
    return <Emulator8086 />;
}
