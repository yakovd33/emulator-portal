import EmulatorAVR from '../../components/emulator/EmulatorAVR';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'AVR ATmega328P / Arduino Assembly Simulator | SiliconBench',
    'Simulate Arduino Uno AVR assembly in your browser with R0–R31, X/Y/Z pointers, SREG flags, interactive PORTB/C/D pinout LEDs, Timer0, and a 2KB SRAM inspector.'
);

export default function PageAVR() {
    return <EmulatorAVR />;
}
