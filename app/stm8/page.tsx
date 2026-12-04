import EmulatorStm8 from '../../components/emulator/EmulatorStm8';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'STM8S / STM8 MCU Assembly Simulator | SiliconBench',
    'Assemble and step through STM8S 8-bit MCU code in your browser with A/X/Y/SP registers, 24-bit PC, hardware MUL/DIV, atomic BSET/BRES bit ops, GPIO LEDs, TIM1 PWM, and SRAM.'
);

export default function PageStm8() {
    return <EmulatorStm8 />;
}
