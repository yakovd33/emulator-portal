import EmulatorPdp11 from '../../components/emulator/EmulatorPdp11';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'DEC PDP-11 MACRO-11 Assembly Simulator | SiliconBench',
    'Simulate the classic DEC PDP-11 minicomputer in your browser with MACRO-11 octal syntax, orthogonal R0–R7 registers, interactive Front-Panel switches & LEDs, KL11 Teletype console, and core memory.'
);

export default function PagePdp11() {
    return <EmulatorPdp11 />;
}
