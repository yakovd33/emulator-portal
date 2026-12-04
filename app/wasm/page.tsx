import EmulatorWasm from '../../components/emulator/EmulatorWasm';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'WebAssembly (WAT / Wasm) Online Emulator | SiliconBench',
    'Write and step through WebAssembly Text Format (WAT) online in your browser with a live operand stack visualizer, locals & globals, structured control flow, host console, and linear memory hex/ASCII inspector.'
);

export default function PageWasm() {
    return <EmulatorWasm />;
}
