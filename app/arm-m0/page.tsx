import EmulatorArmM0 from '../../components/emulator/EmulatorArmM0';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'ARM Cortex-M0+ Thumb-2 Assembly Simulator | SiliconBench',
    'Assemble and step through ARM Cortex-M0+ Thumb-2 code in your browser with R0–R15 registers, clickable APSR N/Z/C/V flags, SysTick timer, GPIO LEDs, Link Register trace, and SRAM inspector.'
);

export default function PageArmM0() {
    return <EmulatorArmM0 />;
}
