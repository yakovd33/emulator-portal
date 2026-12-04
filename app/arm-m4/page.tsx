import EmulatorArmM4 from '../../components/emulator/EmulatorArmM4';
import { pageMetadata } from '../../lib/metadata';

export const metadata = pageMetadata(
    'STM32 / ARM Cortex-M4F Assembly Simulator | SiliconBench',
    'Assemble and step through STM32 ARM Cortex-M4F Thumb-2 code in your browser with VFPv4-SP FPU (S0–S31), DSP/SIMD instructions (MLA, SADD16, QADD16, SSAT), STM32 GPIOA/RCC/NVIC, and SRAM.'
);

export default function PageArmM4() {
    return <EmulatorArmM4 />;
}
