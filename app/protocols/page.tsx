import EmulatorProtocolBus from '../../components/emulator/EmulatorProtocolBus';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'UART / SPI / I2C Protocol Analyzer & Waveform Lab | SiliconBench',
    'Generate and decode UART, SPI (Modes 0–3), and I2C serial bus frames with configurable baud rates, CPOL/CPHA, START/ACK/NACK/STOP timing waveforms, and a live packet hex decoder.'
);

export default function PageProtocolBus() {
    return <EmulatorProtocolBus />;
}
