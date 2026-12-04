import EmulatorLogicGates from '../../components/emulator/EmulatorLogicGates';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'Digital Logic Gate Sandbox & Truth Table Generator | SiliconBench',
    'Wire AND, OR, XOR, NAND, NOR, NOT, MUX, and D-Flip-Flop gates on an interactive browser canvas with live truth tables, clock pulses, and signal propagation.'
);

export default function PageLogicGates() {
    return <EmulatorLogicGates />;
}
