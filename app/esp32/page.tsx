import EmulatorEsp32 from '../../components/emulator/EmulatorEsp32';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'ESP32 / Xtensa LX6 Assembly Simulator | SiliconBench',
    'Simulate ESP32 Xtensa LX6 assembly in your browser with windowed A0–A15 registers, zero-overhead hardware LOOP, GPIO matrix LEDs, LEDC PWM duty bar, UART0 serial monitor, and DRAM inspector.'
);

export default function PageEsp32() {
    return <EmulatorEsp32 />;
}
