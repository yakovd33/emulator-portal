import EmulatorMips32 from '../../components/emulator/EmulatorMips32';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'MIPS32 R2000 Assembly Simulator & Pipeline | SiliconBench',
    'Assemble and step through MIPS32 R2000 assembly with $t0–$t9, $s0–$s7, HI/LO multiply/divide registers, 5-stage pipeline visualizer, branch delay slot toggle, and syscall console.'
);

export default function PageMips32() {
    return <EmulatorMips32 />;
}
