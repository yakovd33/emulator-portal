import { networkingPages, developerPages } from './web-tool-pages';

interface DirectoryGroup {
    name: string;
    sections: { name: string; tools: { name: string; href?: string }[] }[];
}

export function searchDirectory(query: string) {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return directory.flatMap(group => group.sections.flatMap(section =>
        section.tools.filter(tool =>
            `${tool.name} ${section.name} ${group.name}`.toLowerCase().includes(needle)
        ).map(tool => ({ ...tool, group: group.name, section: section.name }))
    ));
}

export const directory: DirectoryGroup[] = [
    {
        name: "Emulators & Simulators",
        sections: [
            {
                name: "Microcontroller & CPU Instruction Simulators",
                tools: [
                    { name: "Intel 8051 Assembly Simulator", href: "8051_studio_mcs_51_assembly_simulator.html" },
                    { name: "AVR (ATmega328P) Simulator" },
                    { name: "Microchip PIC16F Simulator" },
                    { name: "Zilog Z80 Simulator" },
                    { name: "MOS 6502 Simulator" },
                    { name: "RISC-V (RV32I) Simulator" },
                    { name: "ARM Cortex-M0 Thumb Simulator" },
                    { name: "Intel 8086 Real-Mode Simulator" },
                    { name: "MIPS32 Simulator" },
                    { name: "LC-3 Educational CPU Simulator" }
                ]
            },
            {
                name: "Digital Logic & Architecture Visualizers",
                tools: [
                    { name: "Interactive Logic Gate Sandbox" },
                    { name: "Ripple-Carry & Carry-Lookahead Adder Visualizer" },
                    { name: "SR/D/JK/T Flip-Flop Timing Simulator" },
                    { name: "Shift Register (SISO/SIPO/PISO/PIPO) Visualizer" },
                    { name: "Multiplexer/Demultiplexer Interactive Trainer" },
                    { name: "ALU Operation Step-Through Simulator" },
                    { name: "Cache Memory Mapping (Direct/Set-Associative) Simulator" },
                    { name: "CPU Pipeline Hazard Visualizer" }
                ]
            },
            {
                name: "Hardware Bus & Protocol Waveform Emulators",
                tools: [
                    { name: "I²C Frame & ACK/NACK Timing Visualizer" },
                    { name: "SPI Modes (0, 1, 2, 3) Clock/Phase Simulator" },
                    { name: "UART Serial Frame & Parity Visualizer" },
                    { name: "CAN Bus Bit-Timing & Arbitration Simulator" },
                    { name: "1-Wire Protocol Timing Visualizer" },
                    { name: "PWM Duty Cycle & Dead-Time Simulator" }
                ]
            }
        ]
    },
    {
        name: "Embedded Firmware & Register Calculators",
        sections: [
            {
                name: "Microcontroller Timers & Clocks",
                tools: [
                    { name: "8051 Timer (THx/TLx) Reload Calculator", href: "/tools/8051-timer-reload" },
                    { name: "STM32 Timer Prescaler (PSC) & Auto-Reload (ARR) Calculator", href: "/tools/stm32-timer" },
                    { name: "AVR Timer/Counter OCR Calculator", href: "/tools/avr-timer-ocr" },
                    { name: "ESP32 LEDC PWM Frequency/Resolution Calculator", href: "/tools/esp32-ledc" },
                    { name: "PLL Clock Tree Multiplier/Divider Calculator", href: "/tools/pll-clock-tree" },
                    { name: "Watchdog Timer (WDT) Timeout Calculator", href: "/tools/watchdog-timeout" }
                ]
            },
            {
                name: "Communication & Baud Rate Calculators",
                tools: [
                    { name: "UART Baud Rate & Error % Calculator (UBRR / BRR)", href: "/tools/uart-baud-rate" },
                    { name: "CAN Bus Bit Timing & Sample Point Calculator", href: "/tools/can-bit-timing" },
                    { name: "I²C Pull-Up Resistor Min/Max Calculator", href: "/tools/i2c-pullup" },
                    { name: "SPI Clock Divider Calculator", href: "/tools/spi-divider" },
                    { name: "USB Full/High-Speed Descriptor & Endpoint Bandwidth Calculator", href: "/tools/usb-endpoint" },
                    { name: "Modbus RTU Frame & Inter-Frame Delay Calculator", href: "/tools/modbus-rtu-timing" }
                ]
            },
            {
                name: "Memory, Bitfields & Data Representation",
                tools: [
                    { name: "32-Bit Hardware Register & Bitmask (1 << n) Decoder", href: "/tools/register-bitmask" },
                    { name: "C Struct Padding & Memory Alignment Calculator", href: "/tools/struct-layout" },
                    { name: "Endianness (Big vs. Little Endian) Byte-Swap Visualizer", href: "/tools/endian-byte-swap" },
                    { name: "Stack & Heap RAM Usage Estimator", href: "/tools/ram-budget" },
                    { name: "Flash Memory Page/Sector Address Mapper", href: "/tools/flash-address-map" },
                    { name: "Fixed-Point (Q15 / Q31) to Float Converter", href: "/tools/fixed-point" }
                ]
            }
        ]
    },
    {
        name: "Digital Logic & Discrete Math Tools",
        sections: [
            {
                name: "Boolean Algebra & Minimization",
                tools: [
                    { name: "2-Variable Karnaugh Map (K-Map) Solver", href: "/tools/kmap-2" },
                    { name: "3-Variable K-Map Solver", href: "/tools/kmap-3" },
                    { name: "4-Variable K-Map Solver", href: "/tools/kmap-4" },
                    { name: "5-Variable K-Map Solver", href: "/tools/kmap-5" },
                    { name: "Quine-McCluskey Tabular Minimizer", href: "/tools/quine-mccluskey" },
                    { name: "Boolean Expression to Truth Table Generator", href: "/tools/boolean-truth-table" },
                    { name: "Truth Table to SOP/POS Canonical Form Converter", href: "/tools/canonical-sop-pos" },
                    { name: "NAND-Only / NOR-Only Gate Converter", href: "/tools/universal-gates" }
                ]
            },
            {
                name: "Number Systems & Binary Arithmetic",
                tools: [
                    { name: "8/16/32/64-Bit Signed/Unsigned Bit-Flipper", href: "/tools/bit-flipper" },
                    { name: "2’s Complement Calculator & Overflow Detector", href: "/tools/twos-complement" },
                    { name: "1’s Complement & Sign-Magnitude Calculator", href: "/tools/ones-complement" },
                    { name: "IEEE-754 Half-Precision (16-bit) Float Visualizer", href: "/tools/float16" },
                    { name: "IEEE-754 Single-Precision (32-bit) Float Visualizer", href: "/tools/float32" },
                    { name: "IEEE-754 Double-Precision (64-bit) Float Visualizer", href: "/tools/float64" },
                    { name: "Binary Addition/Subtraction/Multiplication Step-by-Step Calculator", href: "/tools/binary-arithmetic" },
                    { name: "Booth’s Multiplication Algorithm Visualizer", href: "/tools/booth-multiply" },
                    { name: "Non-Restoring Binary Division Visualizer", href: "/tools/nonrestoring-division" },
                    { name: "Gray Code to Binary Visualizer", href: "/tools/gray-code" }
                ]
            },
            {
                name: "Error Detection & Coding Theory",
                tools: [
                    { name: "Hamming Code ((7,4) & (15,11)) Encoder & Error Corrector", href: "/tools/hamming-code" },
                    { name: "Parity Bit (Even/Odd/LRC) Calculator", href: "/tools/parity-bit" },
                    { name: "Fletcher-16 / Adler-32 Checksum Calculator", href: "/tools/fletcher-adler" },
                    { name: "Reed-Solomon & BCH Syndrome Basics Visualizer", href: "/tools/rs-bch-syndromes" }
                ]
            }
        ]
    },
    {
        name: "Electronics & Hardware Engineering Calculators",
        sections: [
            {
                name: "Passive Components & Filters",
                tools: [
                    { name: "4-Band Resistor Color Code Calculator", href: "/tools/resistor-four-band" },
                    { name: "5 & 6-Band Precision Resistor Calculator", href: "/tools/resistor-precision" },
                    { name: "SMD Resistor Code (3-Digit, 4-Digit, EIA-96) Decoder", href: "/tools/smd-resistor" },
                    { name: "Ceramic Capacitor Code (104, 472) Decoder", href: "/tools/capacitor-code" },
                    { name: "Series & Parallel Resistor Calculator", href: "/tools/resistor-network" },
                    { name: "Series & Parallel Capacitor Calculator", href: "/tools/capacitor-network" },
                    { name: "RC Low-Pass / High-Pass Filter Cutoff Calculator", href: "/tools/rc-filter" },
                    { name: "RL Filter Cutoff Calculator", href: "/tools/rl-filter" },
                    { name: "LC Resonant Tank Frequency Calculator", href: "/tools/lc-resonance" },
                    { name: "Voltage Divider & Standard E12/E24 Resistor Matcher", href: "/tools/voltage-divider" }
                ]
            },
            {
                name: "Analog & Timing ICs",
                tools: [
                    { name: "555 Timer Astable (Oscillator) Calculator", href: "/tools/timer-astable" },
                    { name: "555 Timer Monostable (One-Shot) Calculator", href: "/tools/timer-monostable" },
                    { name: "Inverting & Non-Inverting Op-Amp Gain Calculator", href: "/tools/opamp-gain" },
                    { name: "Differential & Instrumentation Amplifier Calculator", href: "/tools/differential-amplifier" },
                    { name: "LM317 Adjustable Voltage Regulator Calculator", href: "/tools/lm317-regulator" },
                    { name: "Zener Diode Shunt Regulator Calculator", href: "/tools/zener-regulator" },
                    { name: "LED Current-Limiting Resistor Calculator (Single LED)", href: "/tools/led-resistor" },
                    { name: "LED Current-Limiting Resistor Calculator (Array)", href: "/tools/led-array" }
                ]
            },
            {
                name: "ADC, DAC & Signal Conversion",
                tools: [
                    { name: "ADC Resolution, LSB Step Size & Quantization Error Calculator", href: "/tools/adc-resolution" },
                    { name: "DAC R-2R Ladder Output Voltage Calculator", href: "/tools/dac-output" },
                    { name: "Nyquist Sampling Rate & Aliasing Frequency Calculator", href: "/tools/nyquist-aliasing" },
                    { name: "dBm to Watts / Volts RMS Converter", href: "/tools/dbm-converter" },
                    { name: "Decibel (dB / dBV / dBu) Gain & Attenuation Calculator", href: "/tools/decibel-gain" }
                ]
            },
            {
                name: "PCB Layout & Power",
                tools: [
                    { name: "IPC-2221 External/Internal PCB Trace Width Calculator", href: "/tools/pcb-trace-width" },
                    { name: "PCB Via Current Capacity & Resistance Calculator", href: "/tools/pcb-via" },
                    { name: "Microstrip & Stripline Characteristic Impedance (Z₀) Calculator", href: "/tools/pcb-impedance" },
                    { name: "Battery Life & mAh Runtime Estimator", href: "/tools/battery-life" },
                    { name: "Linear Regulator Thermal Dissipation & Heatsink Calculator", href: "/tools/regulator-thermal" }
                ]
            }
        ]
    },
    {
        name: "Converters (Data, Text & Display)",
        sections: [
            {
                name: "Base & Numeral System Converters",
                tools: [
                    { name: "Binary to Hexadecimal Converter", href: "/converter/binary-to-hexadecimal" },
                    { name: "Hexadecimal to Binary Converter", href: "/converter/hexadecimal-to-binary" },
                    { name: "Binary to Decimal Converter", href: "decimal_to_binary_converter.html?from=binary" },
                    { name: "Decimal to Binary Converter", href: "decimal_to_binary_converter.html" },
                    { name: "Hexadecimal to Decimal Converter", href: "/converter/hexadecimal-to-decimal" },
                    { name: "Decimal to Hexadecimal Converter", href: "/converter/decimal-to-hexadecimal" },
                    { name: "Octal to Binary/Hex Converter", href: "/tools/octal-converter" },
                    { name: "BCD (Binary-Coded Decimal) Converter", href: "/tools/bcd-converter" },
                    { name: "Excess-3 & Aiken Code Converter", href: "/tools/excess-3-aiken" },
                    { name: "Arbitrary Base (Base-2 to Base-62) Integer Converter", href: "/tools/arbitrary-base" }
                ]
            },
            {
                name: "Display & Font Matrix Generators",
                tools: [
                    { name: "7-Segment Display Hex/Binary Array Generator", href: "/tools/seven-segment" },
                    { name: "14 & 16-Segment Alphanumeric Display Generator", href: "/tools/alphanumeric-display" },
                    { name: "5×7 & 8×8 LED Dot-Matrix C-Array Generator", href: "/tools/dot-matrix" },
                    { name: "OLED/LCD Monochrome Bitmap (XBM / C byte array) Converter", href: "/tools/monochrome-bitmap" },
                    { name: "RGB565 (16-bit TFT) Color Picker & Hex Converter", href: "/tools/rgb565-converter" },
                    { name: "RGB888 to Hex/HSL/CMYK Converter", href: "/tools/rgb888-converter" }
                ]
            },
            {
                name: "Text, Character & File Encoding",
                tools: [
                    { name: "ASCII Table & Text-to-Hex/Binary Converter", href: "/tools/ascii-converter" },
                    { name: "UTF-8 / UTF-16 / Unicode Codepoint Inspector", href: "/tools/unicode-inspector" },
                    { name: "Base64 Encoder & Decoder (Text & File)", href: "/tools/base64" },
                    { name: "Base32 / Base58 (Bitcoin/IPFS) Encoder & Decoder", href: "/tools/base32-base58" },
                    { name: "URL Percent-Encoder / Decoder", href: "/tools/url-encoder" },
                    { name: "HTML Entity Encoder / Decoder", href: "/tools/html-entities" },
                    { name: "Hex Dump & C-Array (const uint8_t[]) Formatter", href: "/tools/hex-dump" },
                    { name: "Escape Sequence (\\x00, \\u0000) Converter", href: "/tools/escape-sequences" }
                ]
            },
            {
                name: "Data Storage & Bandwidth Units",
                tools: [
                    { name: "Bits & Bytes (KB vs. KiB, MB vs. MiB, GB vs. GiB) Converter", href: "/tools/data-size" },
                    { name: "Data Transfer Rate (Mbps to MB/s) Calculator", href: "/tools/data-rate" },
                    { name: "Video/Display Raw Bandwidth Calculator (Resolution × Refresh Rate × Color Depth)", href: "/tools/video-bandwidth" },
                    { name: "IP Camera & NVR Storage Retention Calculator", href: "/tools/camera-storage" }
                ]
            }
        ]
    },
    {
        name: "Cryptography, Hashes & Checksums",
        sections: [
            {
                name: "Cryptographic Hash Functions",
                tools: [
                    { name: "MD5 Hash Generator", href: "/tools/md5-hash" },
                    { name: "SHA-1 Hash Generator", href: "/tools/sha1-hash" },
                    { name: "SHA-256 Hash Generator", href: "/tools/sha256-hash" },
                    { name: "SHA-384 / SHA-512 Hash Generator", href: "/tools/sha512-hash" },
                    { name: "SHA-3 (Keccak) Hash Generator", href: "/tools/sha3-hash" },
                    { name: "BLAKE2b / BLAKE2s Hash Generator", href: "/tools/blake2-hash" },
                    { name: "RIPEMD-160 Hash Generator", href: "/tools/ripemd160-hash" },
                    { name: "File Checksum Verifier (Drag-and-Drop Local SHA256/MD5)", href: "/tools/file-checksum" }
                ]
            },
            {
                name: "CRC & Non-Cryptographic Checksums",
                tools: [
                    { name: "CRC-8 (Maxim / AUTOSAR) Calculator", href: "/tools/crc8" },
                    { name: "CRC-16 Modbus RTU Calculator", href: "/tools/crc16-modbus" },
                    { name: "CRC-16 CCITT / XMODEM Calculator", href: "/tools/crc16-ccitt" },
                    { name: "CRC-32 (IEEE 802.3 / ZIP) Calculator", href: "/tools/crc32" },
                    { name: "Custom Polynomial CRC Parameterized Calculator", href: "/tools/crc-custom" },
                    { name: "Luhn Algorithm (Credit Card / IMEI) Check Digit Calculator", href: "/tools/luhn" }
                ]
            },
            {
                name: "Keys, Tokens & Ciphers",
                tools: [
                    { name: "HMAC (SHA-256 / SHA-512) Signature Generator", href: "/tools/hmac-generator" },
                    { name: "JWT (JSON Web Token) Header/Payload Decoder", href: "/tools/jwt-decoder" },
                    { name: "UUID (v1, v4, v7) & ULID Generator/Inspector", href: "/tools/uuid-generator" },
                    { name: "Bcrypt / PBKDF2 Hash Tester", href: "/tools/password-hash" },
                    { name: "Caesar / ROT13 / Vigenère / XOR Cipher Visualizer", href: "/tools/classical-ciphers" },
                    { name: "Password Entropy & Crack-Time Estimator", href: "/tools/password-entropy" }
                ]
            }
        ]
    },
    {
        name: "Networking & Web Developer Utilities",
        sections: [
            {
                name: "IP & Subnetting",
                tools: Object.entries(networkingPages).map(([slug, page]) => ({ name: page.title, href: `/tools/${slug}` }))
            },
            {
                name: "Data Formats & Regex",
                tools: Object.entries(developerPages).map(([slug, page]) => ({ name: page.title, href: `/tools/${slug}` }))
            }
        ]
    }
];
