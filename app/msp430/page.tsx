import EmulatorMsp430 from '../../components/emulator/EmulatorMsp430';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'TI MSP430 16-Bit Assembly Simulator | SiliconBench',
    'Simulate TI MSP430 16-bit ultra-low-power RISC assembly in your browser with R0–R15 registers, SR & LPM0–LPM4 power modes, Port 1/2 I/O LEDs, Timer_A, and RAM inspector.'
);

export default function PageMsp430() {
    return <EmulatorMsp430 />;
}
