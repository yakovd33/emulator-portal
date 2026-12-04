import EmulatorLcdBus from '../../components/emulator/EmulatorLcdBus';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'LCD 16×2 & 7-Segment Bus Lab | SiliconBench',
    'Interactive Hitachi HD44780 16×2 character LCD and multiplexed 4-digit 7-segment bus simulator with 4-bit/8-bit modes, DDRAM/CGRAM editor, and step-by-step init log.'
);

export default function PageLcdBus() {
    return <EmulatorLcdBus />;
}
