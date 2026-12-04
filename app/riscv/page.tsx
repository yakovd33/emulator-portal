import EmulatorRiscV from '../../components/emulator/EmulatorRiscV';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'RISC-V RV32I Assembly Simulator & Pipeline Lab | SiliconBench',
    'Write and run RISC-V RV32I assembly in your browser with x0–x31 ABI registers, a 5-stage pipeline & hazard forwarding visualizer, ECALL console, and 32-bit RAM inspector.'
);

export default function PageRiscV() {
    return <EmulatorRiscV />;
}
