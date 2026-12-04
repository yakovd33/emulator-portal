import EmulatorPic16 from '../../components/emulator/EmulatorPic16';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Microchip PIC16F84A Simulator & Assembler | SiliconBench',
    'Assemble and step through PIC16F84A assembly in your browser with WREG, STATUS RP0 banking, Bank 0/1 SFRs, interactive PORTA/PORTB LEDs, 8-level hardware stack, and 64B EEPROM.'
);

export default function PagePic16() {
    return <EmulatorPic16 />;
}
