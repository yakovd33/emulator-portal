import Emulator555 from '../../components/emulator/Emulator555';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    '555 Timer & Analog Lab Simulator | SiliconBench',
    'Interactive NE555 Astable, Monostable, and Bistable circuit simulator with R1/R2/C sliders, live RC charge curve, duty cycle readout, and dual-channel oscilloscope.'
);

export default function Page555() {
    return <Emulator555 />;
}
