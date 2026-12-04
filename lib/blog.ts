export type BlogSection = {
    heading: string;
    paragraphs: string[];
    bullets?: string[];
};

export type BlogPost = {
    slug: string;
    title: string;
    description: string;
    excerpt: string;
    category: string;
    publishedAt: string;
    readingTime: string;
    sections: BlogSection[];
    faqs: { question: string; answer: string }[];
    relatedSlugs: string[];
    relatedLinks: { label: string; href: string }[];
};

export const blogPosts: BlogPost[] = [
    {
        slug: '8051-microcontroller-architecture',
        title: '8051 Microcontroller Architecture: A Beginner’s Guide',
        description: 'Learn how the 8051 microcontroller works, including its CPU, memory, registers, I/O ports, timers, and serial interface.',
        excerpt: 'Understand the classic 8051 architecture from the inside out: how its CPU, memory map, ports, timers, and serial hardware fit together.',
        category: 'Microcontrollers',
        publishedAt: '2026-12-04',
        readingTime: '7 min read',
        sections: [
            {
                heading: 'What is the 8051?',
                paragraphs: [
                    'The 8051 is an 8-bit microcontroller architecture introduced by Intel and widely adopted in teaching, industrial control, and embedded products. Unlike a general-purpose computer, a microcontroller combines a processor core with memory and peripherals on one chip. That integration makes the 8051 a useful way to learn how software interacts directly with hardware.',
                    'The original 8051 uses a Harvard-style organization: program instructions and data occupy separate address spaces. The CPU fetches an instruction from program memory, decodes it, and operates on registers, internal RAM, or a peripheral. This separation is important when reading an 8051 memory map because code addresses and data addresses are not interchangeable.'
                ]
            },
            {
                heading: 'CPU registers and memory',
                paragraphs: [
                    'The accumulator (A) is the central operand for arithmetic, logic, and many data-transfer instructions. Register B supports multiplication and division, while the program status word stores condition flags and register-bank selection. The data pointer (DPTR) is a 16-bit register commonly used to address external data or look up values in program memory. The stack pointer tracks the internal RAM location used by calls, interrupts, and PUSH/POP operations.',
                    'The original device provides 128 bytes of internal RAM, including four banks of working registers, bit-addressable locations, general-purpose RAM, and the stack area. Special function registers (SFRs) occupy a separate address range and control features such as ports, timers, serial communication, and interrupts. Exact memory size and peripheral details vary across modern 8051-compatible chips.'
                ]
            },
            {
                heading: 'Ports, timers, and serial communication',
                paragraphs: [
                    'Four 8-bit I/O ports let firmware read input pins and drive output pins. Port behavior depends on the specific chip and board wiring, so consult the device datasheet before connecting external hardware. Timers provide precise delays, count external events, and generate baud-rate timing; they are more reliable for real-time work than software delay loops.',
                    'The built-in serial interface supports asynchronous communication with another device, often through a UART-to-USB adapter. Interrupts let the processor respond to timer overflows, serial events, or external pin changes without constantly polling each source. Together, these peripherals turn the 8051 from a simple CPU into a complete embedded controller.'
                ]
            },
            {
                heading: 'A practical way to learn the architecture',
                paragraphs: [
                    'Start with a small program that loads a value into A, performs an arithmetic operation, and stores the result. Then inspect how the accumulator and status flags change after each instruction. Next, write to a port register and trace a timer setup. Working one peripheral at a time makes the link between assembly instructions and hardware behavior easier to see.',
                    'A browser-based simulator is useful for practicing instruction flow before setting up a physical board. For real projects, confirm the instruction-set variant, clock rate, pin assignments, and peripheral register definitions in the exact manufacturer datasheet.'
                ],
                bullets: [
                    'Follow the data: identify each source operand, destination, and affected flag.',
                    'Keep a memory map beside your code, especially when using the stack and SFRs.',
                    'Treat datasheets as the source of truth for device-specific behavior.'
                ]
            }
        ],
        faqs: [
            { question: 'Is the 8051 still used today?', answer: 'The original chip is mostly a teaching and historical reference, but many modern 8051-compatible microcontrollers remain available for cost-sensitive control tasks and legacy designs.' },
            { question: 'How much memory does an 8051 have?', answer: 'The original Intel 8051 has 4 KB of on-chip program ROM and 128 bytes of internal RAM. Compatible devices often provide different amounts, so check the specific part number.' }
        ],
        relatedSlugs: ['8051-assembly-language-tutorial', 'what-is-an-instruction-set-architecture'],
        relatedLinks: [{ label: 'Open the 8051 assembly simulator', href: '/8051_studio_mcs_51_assembly_simulator.html' }]
    },
    {
        slug: '8051-assembly-language-tutorial',
        title: '8051 Assembly Language Tutorial: Your First Program',
        description: 'Learn 8051 assembly fundamentals with registers, MOV instructions, arithmetic, loops, flags, and a practical first program.',
        excerpt: 'A hands-on introduction to 8051 assembly: understand the instruction format, move data, build a loop, and debug one instruction at a time.',
        category: 'Assembly Programming',
        publishedAt: '2026-12-04',
        readingTime: '8 min read',
        sections: [
            {
                heading: 'How an assembly instruction works',
                paragraphs: [
                    'Assembly language gives readable names to the operations a processor executes. An 8051 instruction commonly contains a mnemonic and zero, one, or two operands. For example, MOV A, #25H loads the immediate hexadecimal value 25H into the accumulator. The # symbol means the operand is a literal value rather than a memory address.',
                    'Operand syntax matters. MOV A, 25H reads from a direct address, while MOV A, #25H loads the number 25H itself. Confusing immediate data with a direct address is a frequent early bug. Keep track of whether an operand names a register, a constant, an internal RAM location, or a special function register.'
                ]
            },
            {
                heading: 'Write a small counting loop',
                paragraphs: [
                    'A useful first exercise is to count down a register and stop at zero. Initialize R0 with a small value, decrement it, and branch back while it is not zero. This demonstrates data movement, arithmetic, a conditional branch, and the program counter without requiring any external hardware.',
                    'A typical sequence uses MOV R0, #05H, a loop label, DJNZ R0, loop, and a final instruction such as SJMP to halt in a simulator. DJNZ decrements its operand and branches if the result is nonzero. Because the instruction both changes the value and controls flow, step through it to see exactly when the branch is taken.'
                ],
                bullets: [
                    'Initialize every register your program depends on.',
                    'Use labels instead of calculating branch addresses by hand.',
                    'Check the destination and loop condition after each branch.'
                ]
            },
            {
                heading: 'Understand flags and debugging',
                paragraphs: [
                    'The program status word contains flags that report certain arithmetic outcomes. For example, addition can set the carry flag when a result exceeds the accumulator’s 8-bit range. Not every instruction updates every flag, so check the instruction reference instead of assuming a previous flag still describes the latest value.',
                    'When a result looks wrong, stop at the earliest instruction where the register or memory differs from expectation. Verify the operand form, current register-bank selection, and whether a value was interpreted as a literal or address. Single-stepping is often faster than reading a long program and guessing where it went off track.'
                ]
            },
            {
                heading: 'From simulator to physical board',
                paragraphs: [
                    'After the basic loop works, try a lookup table, a subroutine, or a port output. A simulator can help you learn the instruction set and follow CPU state, but it does not replace checking board-specific wiring or peripheral timing. Real 8051-family devices differ in memory size, oscillator settings, and peripheral implementations.',
                    'Before flashing a physical board, assemble with a toolchain that targets the exact device, review the generated listing, and verify pin and register definitions in the datasheet.'
                ]
            }
        ],
        faqs: [
            { question: 'What does the # symbol mean in 8051 assembly?', answer: 'It marks immediate data. MOV A, #25H loads the literal value 25H, whereas MOV A, 25H reads from the direct address 25H.' },
            { question: 'What is DJNZ used for?', answer: 'DJNZ decrements a register or direct memory location and branches to a label if the resulting value is not zero. It is commonly used for compact loops.' }
        ],
        relatedSlugs: ['8051-microcontroller-architecture', 'what-is-an-instruction-set-architecture'],
        relatedLinks: [{ label: 'Practice in the 8051 assembly simulator', href: '/8051_studio_mcs_51_assembly_simulator.html' }]
    },
    {
        slug: '6502-vs-z80',
        title: '6502 vs Z80: Key Differences Between Two Classic 8-Bit CPUs',
        description: 'Compare the MOS 6502 and Zilog Z80 instruction sets, registers, memory models, performance, and typical applications.',
        excerpt: 'A practical 6502 vs Z80 comparison for retro-computing and architecture learners, covering registers, instruction design, and programming trade-offs.',
        category: 'Computer Architecture',
        publishedAt: '2026-12-04',
        readingTime: '7 min read',
        sections: [
            {
                heading: 'The short version',
                paragraphs: [
                    'The MOS 6502 and Zilog Z80 are influential 8-bit processor families, but they make different design choices. The 6502 has a compact register set and a relatively small, regular instruction model. The Z80 adds more registers, alternate register sets, and a larger instruction set with many ways to address data.',
                    'Neither processor is universally better. The right comparison depends on the target machine, available memory, clock rate, peripherals, software library, and whether you are learning assembly or maintaining an existing system.'
                ]
            },
            {
                heading: 'Registers and instruction style',
                paragraphs: [
                    'The 6502 centers on the accumulator A and two index registers X and Y, alongside the stack pointer, status flags, and program counter. Its zero-page addressing mode gives fast access to the first 256 bytes of memory, so programmers often place frequently used variables there. This can make assembly concise, but register pressure means code may move values through memory more often.',
                    'The Z80 provides primary 8-bit registers that can be paired for 16-bit operations, index registers IX and IY, and an alternate register set. This flexibility can reduce some memory traffic and supports a broad set of instruction patterns. The trade-off is a larger instruction encoding and a more extensive set of details to learn.'
                ]
            },
            {
                heading: 'Memory, timing, and ecosystem',
                paragraphs: [
                    'Both processors can address 64 KB in their classic configurations, but systems around them may extend memory through banking or external logic. The 6502’s zero page and memory-oriented instructions shaped many programs; the Z80’s register pairs, block operations, and I/O instructions shaped a different style. Timing depends on the specific variant and instruction path, not just the headline clock frequency.',
                    'For retro-computing, ecosystem is decisive. Existing software, operating system, board design, assembler support, and peripherals usually matter more than an abstract instruction-set ranking. For learning, implementing the same short task on both processors is an effective way to compare addressing modes and state changes.'
                ],
                bullets: [
                    'Choose 6502 when you want to study a compact, memory-centric 8-bit design.',
                    'Choose Z80 when its richer register set or a Z80-based platform fits your project.',
                    'Compare instruction cycles and system clock details from the exact chip documentation.'
                ]
            },
            {
                heading: 'Try both instruction sets',
                paragraphs: [
                    'Write a short loop that adds an array of bytes, then compare how each CPU handles the pointer, accumulator, and loop counter. Watch the program counter and flags as you step through each instruction. This concrete comparison builds a better understanding than memorizing feature lists.'
                ]
            }
        ],
        faqs: [
            { question: 'Is the Z80 faster than the 6502?', answer: 'It depends on the specific processor variant, clock rate, instruction sequence, and system memory timing. Compare cycles for the exact workload rather than comparing clock speeds alone.' },
            { question: 'Which processor is easier to learn?', answer: 'Many beginners find the 6502’s smaller register set approachable, while others prefer the Z80’s extra registers. The best starting point is often the processor used by the platform or course you care about.' }
        ],
        relatedSlugs: ['what-is-an-instruction-set-architecture', 'risc-v-instruction-set-explained'],
        relatedLinks: [
            { label: 'Explore the 6502 simulator', href: '/6502' },
            { label: 'Explore the Z80 simulator', href: '/z80' }
        ]
    },
    {
        slug: 'risc-v-instruction-set-explained',
        title: 'RISC-V Instruction Set Explained: Architecture, Extensions, and Uses',
        description: 'Understand the open RISC-V instruction set architecture, its base integer sets, extensions, registers, and common embedded uses.',
        excerpt: 'Learn what makes RISC-V an open ISA, how the base instruction set and extensions fit together, and what to check when targeting a processor.',
        category: 'Computer Architecture',
        publishedAt: '2026-12-04',
        readingTime: '8 min read',
        sections: [
            {
                heading: 'What is RISC-V?',
                paragraphs: [
                    'RISC-V is an instruction set architecture (ISA): a specification for the instructions software can ask a processor to execute. The ISA is distinct from a particular CPU implementation. Different organizations can design processors that implement the same RISC-V profile while making different choices about pipeline depth, caches, power, and physical design.',
                    'RISC-V is notable for its open, modular specification. A system can begin with a base integer instruction set and add standardized extensions for features such as multiplication, atomic operations, or floating point. This modular approach helps serve microcontrollers, application processors, accelerators, and teaching systems.'
                ]
            },
            {
                heading: 'Base ISA and extensions',
                paragraphs: [
                    'The base profile defines essential operations and a set of general-purpose registers. Common base names include RV32I and RV64I, where the number indicates the integer register width. Letter extensions add capabilities; for example, M denotes integer multiplication and division, while F and D introduce single- and double-precision floating point.',
                    'A target is not simply “RISC-V” in the abstract. Toolchains and binaries must agree on the supported base, extensions, ABI, and execution environment. A program compiled for a processor with an extension may fail on a smaller core that omits it. Check the hardware manual and compiler target flags before building firmware.'
                ],
                bullets: [
                    'Confirm the register width and base ISA.',
                    'Check which extensions are implemented in silicon.',
                    'Match compiler settings and ABI to the target platform.'
                ]
            },
            {
                heading: 'Why the open ISA matters',
                paragraphs: [
                    'An open ISA can make it easier for educators, researchers, and companies to study processor design without relying on a single proprietary instruction specification. It also creates room for specialized implementations. Openness does not automatically make a chip open-source: the RTL, physical layout, peripherals, and licensing terms are separate questions.',
                    'RISC-V is used in education, embedded control, storage, and other computing areas. Whether it is a good fit depends on available tools, software support, power and performance requirements, and long-term maintenance—not only on the openness of the instruction set.'
                ]
            },
            {
                heading: 'Learn by tracing instructions',
                paragraphs: [
                    'Begin with integer operations, branches, and loads and stores. Follow the source and destination registers, calculate branch conditions, and inspect memory addresses. Then compare a base-only program with one that uses an extension. A step-through simulator makes it easier to observe register changes and understand how an ISA maps to program behavior.'
                ]
            }
        ],
        faqs: [
            { question: 'Is RISC-V a processor or an instruction set?', answer: 'RISC-V is an instruction set architecture. A processor core is a hardware implementation that follows that specification.' },
            { question: 'Does every RISC-V chip support the same instructions?', answer: 'No. Implementations support a defined base ISA and selected extensions. Software must target the features available on the specific processor.' }
        ],
        relatedSlugs: ['what-is-an-instruction-set-architecture', '6502-vs-z80'],
        relatedLinks: [{ label: 'Explore the RISC-V simulator', href: '/riscv' }]
    },
    {
        slug: 'arm-cortex-m0-vs-m4',
        title: 'ARM Cortex-M0 vs Cortex-M4: Which Microcontroller Core Fits?',
        description: 'Compare Cortex-M0 and Cortex-M4 microcontroller cores, including performance, DSP features, power, toolchains, and project fit.',
        excerpt: 'Choose between Cortex-M0 and Cortex-M4 using practical criteria: instruction features, signal processing needs, power budget, and chip-level peripherals.',
        category: 'Microcontrollers',
        publishedAt: '2026-12-04',
        readingTime: '7 min read',
        sections: [
            {
                heading: 'Core differences at a glance',
                paragraphs: [
                    'Cortex-M0 and Cortex-M4 are Arm processor core families designed for microcontrollers, but they target different levels of capability. Cortex-M0 focuses on a compact implementation for cost- and power-conscious applications. Cortex-M4 adds a richer instruction set and optional digital signal processing (DSP) instructions; some Cortex-M4 implementations also include a floating-point unit.',
                    'The core is only one part of a microcontroller. Flash size, SRAM, timers, ADCs, communication interfaces, clocking, package, and vendor support can make two chips with the same core very different in practice.'
                ]
            },
            {
                heading: 'When Cortex-M0 is a good fit',
                paragraphs: [
                    'A Cortex-M0 device is often suitable for simple control logic, sensor polling, low-complexity state machines, and products where a small bill of materials matters. Many tasks do not benefit from advanced DSP operations, so selecting a more capable core may add cost or energy use without improving the user-visible result.',
                    'Estimate the actual workload before choosing. Measure interrupt frequency, memory use, worst-case execution time, and sleep requirements. A smaller core with adequate peripherals and well-optimized firmware can outperform an unnecessarily complex chip for a straightforward control task.'
                ]
            },
            {
                heading: 'When Cortex-M4 is worth considering',
                paragraphs: [
                    'Cortex-M4 is attractive for workloads that repeatedly process numeric samples, such as audio filtering, motor control, or sensor fusion. DSP instructions can accelerate common multiply-accumulate and packed arithmetic patterns. If the chosen device includes a floating-point unit, floating-point-heavy code may benefit, but the exact gain depends on the implementation, compiler, and workload.',
                    'Check compiler support and the selected instruction and floating-point ABI. A project can compile successfully yet fail on a device that lacks the required feature. Also compare memory bandwidth and peripheral throughput; a faster core cannot compensate for a slow or undersized data path.'
                ],
                bullets: [
                    'Prefer Cortex-M0 for simple control and tight cost or power constraints.',
                    'Evaluate Cortex-M4 for signal processing or more demanding real-time work.',
                    'Compare complete part numbers, not core labels alone.'
                ]
            },
            {
                heading: 'Make the decision with a prototype',
                paragraphs: [
                    'Port the most demanding part of your firmware to candidate devices and measure CPU load, memory use, power, and latency. Include worst-case inputs and interrupt activity. This turns “which core is faster?” into a measurable engineering decision tied to the product requirements.'
                ]
            }
        ],
        faqs: [
            { question: 'Does every Cortex-M4 have a floating-point unit?', answer: 'No. Floating-point hardware is optional on Cortex-M4 implementations, so verify the exact microcontroller specification and toolchain configuration.' },
            { question: 'Is Cortex-M4 always faster than Cortex-M0?', answer: 'It offers more capabilities, but whole-system performance depends on clock, memory, peripherals, compiler, and workload. Measure the target application.' }
        ],
        relatedSlugs: ['choosing-a-microcontroller', 'what-is-an-instruction-set-architecture'],
        relatedLinks: [
            { label: 'Explore the Cortex-M0 simulator', href: '/arm-m0' },
            { label: 'Explore the Cortex-M4 simulator', href: '/arm-m4' }
        ]
    },
    {
        slug: 'avr-vs-pic-microcontrollers',
        title: 'AVR vs PIC Microcontrollers: How to Choose for a Project',
        description: 'Compare AVR and PIC microcontrollers by architecture, development tools, peripherals, cost, and beginner-friendliness.',
        excerpt: 'A practical AVR vs PIC comparison that looks beyond core names to development workflow, peripherals, chip availability, and project constraints.',
        category: 'Microcontrollers',
        publishedAt: '2026-12-04',
        readingTime: '7 min read',
        sections: [
            {
                heading: 'AVR and PIC are microcontroller families',
                paragraphs: [
                    'AVR and PIC refer to broad families of microcontrollers, not to one interchangeable chip. Both families include devices with different memory sizes, clock options, peripherals, packages, and instruction-set details. Comparing a specific AVR to a specific PIC is more useful than trying to declare one family universally superior.',
                    'Both can control sensors, LEDs, motors, and communication interfaces. The right choice depends on the exact part, the development environment you already know, manufacturing constraints, and the libraries or examples available for your application.'
                ]
            },
            {
                heading: 'Compare tools and learning resources',
                paragraphs: [
                    'AVR became especially visible in hobbyist education through accessible development boards and a large community of tutorials. PIC devices have a long history in industrial and educational projects, with vendor-supported development tools and a wide range of peripherals. Availability and software support can change over time, so check current toolchain versions and supply sources.',
                    'For a first project, the easiest chip is often the one with a clear board, reliable programmer, and examples that match the exact device. Check whether the project needs a proprietary IDE, a command-line compiler, a debugger, or specific programming hardware before committing.'
                ]
            },
            {
                heading: 'Choose by peripheral and product requirements',
                paragraphs: [
                    'List required I/O pins, ADC resolution and channels, timer modes, PWM outputs, serial interfaces, memory, operating voltage, and sleep current. Then compare actual datasheets and total system cost, including the programmer, board, connectors, and production programming method.',
                    'Also consider portability. Code written for one family’s registers and peripherals will not usually compile unchanged for the other. If you expect to move between vendors, isolate hardware access behind a small driver layer and keep application logic independent of register details.'
                ],
                bullets: [
                    'Select a specific chip based on its peripheral set and operating limits.',
                    'Confirm current supply, programmer support, and long-term availability.',
                    'Evaluate documentation and examples for the exact model and package.'
                ]
            },
            {
                heading: 'A simple selection process',
                paragraphs: [
                    'Build a short prototype that exercises the hardest requirement: perhaps a timer-driven PWM output, a sensor interface, or a low-power wake-up cycle. Measure resource use and test the programmer/debugger workflow. That small experiment can expose toolchain or peripheral issues before they become expensive design changes.'
                ]
            }
        ],
        faqs: [
            { question: 'Are AVR and PIC code compatible?', answer: 'Generally no. They use different architectures, toolchains, and peripheral registers. Application logic may be portable if hardware-specific code is separated behind an interface.' },
            { question: 'Which is better for beginners, AVR or PIC?', answer: 'Either can teach embedded fundamentals. Choose based on the board, course, community resources, and toolchain you can access for the specific device.' }
        ],
        relatedSlugs: ['choosing-a-microcontroller', '8051-microcontroller-architecture'],
        relatedLinks: [
            { label: 'Explore the AVR simulator', href: '/avr' },
            { label: 'Explore the PIC16 simulator', href: '/pic16' }
        ]
    },
    {
        slug: 'what-is-an-instruction-set-architecture',
        title: 'What Is an Instruction Set Architecture (ISA)?',
        description: 'Learn what an instruction set architecture is and how instructions, registers, memory addressing, and implementations relate.',
        excerpt: 'A clear explanation of the ISA boundary between software and processor hardware, with examples from 8-bit, ARM, and RISC-V systems.',
        category: 'Computer Architecture',
        publishedAt: '2026-12-04',
        readingTime: '6 min read',
        sections: [
            {
                heading: 'An ISA is a software–hardware contract',
                paragraphs: [
                    'An instruction set architecture defines the operations a processor exposes to software. It specifies details such as instruction encodings, registers, data types, memory behavior, and how software observes exceptions or interrupts. Assembly language is a human-readable representation of many of those operations.',
                    'An ISA is not the same thing as a specific processor chip. Multiple processor designs can implement one ISA while differing in pipeline, cache, execution units, clock rate, power use, and physical layout. Software compiled for a compatible ISA can often run across those implementations, subject to operating-system, ABI, and hardware requirements.'
                ]
            },
            {
                heading: 'Instructions, registers, and addressing',
                paragraphs: [
                    'Instructions tell the processor to perform work such as adding values, comparing operands, loading from memory, storing to memory, or branching to another part of a program. Registers are small storage locations directly available to instructions. The ISA defines how many are visible and what roles, if any, they have.',
                    'Addressing modes describe how an instruction identifies its operands. A value might be in a register, encoded directly in the instruction, or located in memory using an address or offset. These rules shape assembly code and influence how compilers generate machine instructions.'
                ],
                bullets: [
                    'Instruction set: which operations and encodings software can use.',
                    'Microarchitecture: how a particular chip executes those operations.',
                    'ABI: conventions that let separately compiled software components work together.'
                ]
            },
            {
                heading: 'Why different ISAs exist',
                paragraphs: [
                    'ISAs balance compatibility, implementation complexity, code size, performance, power, and ecosystem needs. A small embedded core may prioritize low cost and predictable behavior. A desktop or server ISA may emphasize compatibility and high throughput. Open instruction sets such as RISC-V also make the specification available for broad implementation and study.',
                    'The ISA alone does not determine real-world speed. Memory latency, compiler quality, cache behavior, peripherals, and workload all matter. Comparing processors means evaluating the complete system and the task it must perform.'
                ]
            },
            {
                heading: 'Learn an ISA by stepping through code',
                paragraphs: [
                    'Choose a short program and trace the program counter, registers, flags, and memory after each instruction. Then change one operand and predict the result before stepping. This develops an accurate mental model of how high-level code becomes machine state and how branches alter execution.'
                ]
            }
        ],
        faqs: [
            { question: 'Is an ISA the same as a CPU?', answer: 'No. An ISA is a specification that software targets; a CPU is a hardware implementation that executes instructions from that specification.' },
            { question: 'Can the same ISA have different processors?', answer: 'Yes. Many processors can implement a compatible ISA while differing in performance, power, pipeline design, cache, and optional features.' }
        ],
        relatedSlugs: ['risc-v-instruction-set-explained', '6502-vs-z80'],
        relatedLinks: [
            { label: 'Explore the RISC-V simulator', href: '/riscv' },
            { label: 'Browse all chip simulators', href: '/#catalog' }
        ]
    },
    {
        slug: 'binary-to-hexadecimal-conversion',
        title: 'How to Convert Binary to Hexadecimal: Step-by-Step Guide',
        description: 'Convert binary numbers to hexadecimal by grouping bits into nibbles, with worked examples and common mistakes to avoid.',
        excerpt: 'Learn a reliable binary-to-hex method: split bits into groups of four, convert each nibble, and handle leading zeros and fractional values.',
        category: 'Number Systems',
        publishedAt: '2026-12-04',
        readingTime: '6 min read',
        sections: [
            {
                heading: 'Why binary and hexadecimal pair naturally',
                paragraphs: [
                    'Binary uses only 0 and 1, which makes it a natural way to represent digital signals but can make long values difficult to read. Hexadecimal uses sixteen symbols (0–9 and A–F) and maps neatly to binary because each hexadecimal digit represents exactly four bits. This makes hex a compact, reversible view of binary data.',
                    'The conversion does not require decimal arithmetic. Instead, group bits into four-bit nibbles, convert each group to one hexadecimal digit, and keep the groups in the same left-to-right order.'
                ]
            },
            {
                heading: 'Convert a binary integer to hexadecimal',
                paragraphs: [
                    'Start at the rightmost bit and split the binary integer into groups of four. If the leftmost group has fewer than four bits, add leading zeros to that group. Convert each nibble using the values 0000 = 0 through 1001 = 9 and 1010 = A through 1111 = F.',
                    'For example, binary 11010110 becomes 1101 0110. The nibble 1101 is D and 0110 is 6, so the hexadecimal value is D6. To check the result, convert each hex digit back to four bits and confirm the original sequence.'
                ],
                bullets: [
                    'Pad only the leftmost integer group with zeros.',
                    'Map each four-bit group independently.',
                    'Keep leading zeroes if the value represents a fixed-width field or byte.'
                ]
            },
            {
                heading: 'Convert binary fractions',
                paragraphs: [
                    'For a binary fraction, group bits in fours moving outward from the binary point. Add trailing zeros to the rightmost fractional group when needed. For example, 0.1011₂ is 0.B₁₆ because 1011 maps to B. The point stays in the same position between the integer and fractional groups.',
                    'A fixed-width value and a mathematical number are not always displayed the same way: 00001111 and 1111 represent the same integer, but the leading zeros may be meaningful when showing a byte or register.'
                ]
            },
            {
                heading: 'Check the result with a converter',
                paragraphs: [
                    'A converter is handy for longer values and for checking your work, but understanding the nibble method makes results easier to debug. When converting signed or fractional values, also confirm the intended representation; two’s complement and fixed-point formats add meaning beyond the base conversion.'
                ]
            }
        ],
        faqs: [
            { question: 'How many binary bits are in one hexadecimal digit?', answer: 'Exactly four bits. One hexadecimal digit represents values from 0000 through 1111 in binary.' },
            { question: 'Do I add zeros on the left or right?', answer: 'For an integer, pad the leftmost group on the left. For bits after a binary point, pad the last group on the right.' }
        ],
        relatedSlugs: ['what-is-an-instruction-set-architecture', 'logic-gates-truth-tables'],
        relatedLinks: [
            { label: 'Convert binary to hexadecimal', href: '/converter/binary-to-hexadecimal' },
            { label: 'Convert hexadecimal to binary', href: '/converter/hexadecimal-to-binary' }
        ]
    },
    {
        slug: 'logic-gates-truth-tables',
        title: 'Logic Gates and Truth Tables: AND, OR, NOT, NAND, and XOR',
        description: 'Understand digital logic gates with simple truth tables, Boolean expressions, and practical examples for beginners.',
        excerpt: 'A beginner-friendly guide to the core logic gates, how to read their truth tables, and how simple gates combine into digital circuits.',
        category: 'Digital Logic',
        publishedAt: '2026-12-04',
        readingTime: '7 min read',
        sections: [
            {
                heading: 'What a logic gate does',
                paragraphs: [
                    'A logic gate takes one or more binary inputs and produces a binary output according to a rule. In digital circuits, 0 and 1 correspond to voltage ranges rather than perfect mathematical values, but Boolean logic is a useful model for reasoning about the circuit.',
                    'A truth table lists every possible input combination and the corresponding output. With two inputs there are four combinations: 00, 01, 10, and 11. Reading a truth table is often the fastest way to verify a Boolean expression or understand a gate symbol.'
                ]
            },
            {
                heading: 'Core gates and their behavior',
                paragraphs: [
                    'AND outputs 1 only when both inputs are 1. OR outputs 1 when either input is 1, including when both are 1. NOT has one input and flips it: 0 becomes 1, and 1 becomes 0. These three gates form a foundation for describing many digital functions.',
                    'NAND is the inverse of AND, while NOR is the inverse of OR. XOR outputs 1 when its two inputs differ; XNOR outputs 1 when they match. NAND and NOR are called universal gates because networks built from either one can implement any Boolean function.'
                ],
                bullets: [
                    'AND: 00→0, 01→0, 10→0, 11→1',
                    'OR: 00→0, 01→1, 10→1, 11→1',
                    'XOR: 00→0, 01→1, 10→1, 11→0'
                ]
            },
            {
                heading: 'From a truth table to a circuit',
                paragraphs: [
                    'For a practical example, imagine an output that turns on only when a safety switch and a start signal are both active. The Boolean expression is output = safety AND start. Its truth table makes the behavior explicit and helps catch incorrect assumptions before wiring or coding.',
                    'For a more complex function, write the desired output for every input combination, then simplify the expression or use a logic minimizer. Consider active-low signals carefully: a pin named RESET_N may be asserted when its value is 0, so its physical meaning differs from a plain high-true signal.'
                ]
            },
            {
                heading: 'Test and simplify logic',
                paragraphs: [
                    'Build a truth table first, then compare each row with your intended behavior. If you have several inputs, use a simulator to enumerate combinations and confirm the output. For physical hardware, account for propagation delay, voltage thresholds, and unused input pins in addition to the logical function.'
                ]
            }
        ],
        faqs: [
            { question: 'What is the difference between OR and XOR?', answer: 'OR is true when at least one input is true; XOR is true only when the inputs differ. With two true inputs, OR is 1 and XOR is 0.' },
            { question: 'Why are NAND gates called universal?', answer: 'Any Boolean function can be constructed using only NAND gates, including the NOT, AND, and OR operations.' }
        ],
        relatedSlugs: ['what-is-an-instruction-set-architecture', 'binary-to-hexadecimal-conversion'],
        relatedLinks: [{ label: 'Use the digital logic simulator', href: '/logic' }]
    },
    {
        slug: 'choosing-a-microcontroller',
        title: 'How to Choose a Microcontroller for Your Embedded Project',
        description: 'Choose a microcontroller with a practical checklist for I/O, memory, peripherals, power, development tools, cost, and availability.',
        excerpt: 'A step-by-step microcontroller selection guide that starts with project requirements and ends with a measured prototype.',
        category: 'Embedded Systems',
        publishedAt: '2026-12-04',
        readingTime: '8 min read',
        sections: [
            {
                heading: 'Start with requirements, not brand names',
                paragraphs: [
                    'Write down what the product must do before comparing chips. Count digital inputs and outputs, identify analog sensors, list communication protocols, estimate data rates, and define response-time and sleep-power requirements. Also note supply voltage, operating temperature, package constraints, and any safety or certification needs.',
                    'Separate must-haves from preferences. A requirement such as “read two sensors over I²C while generating a PWM output” is testable; “use a popular microcontroller” is not. Clear requirements prevent spending time on a chip that lacks a critical peripheral or pin.'
                ]
            },
            {
                heading: 'Estimate memory, performance, and peripherals',
                paragraphs: [
                    'Estimate flash for code and constants, RAM for buffers and runtime state, and nonvolatile storage for settings or logs. Leave room for future features and a bootloader if needed. If timing is important, identify the worst-case workload and interrupt rate rather than relying only on a headline clock speed.',
                    'Check the datasheet for peripheral count, pin multiplexing, ADC behavior, timer modes, DMA, communication interfaces, and operating limits. A peripheral may exist but not be routable to the pins available in the chosen package. Verify the pin map early.'
                ],
                bullets: [
                    'Confirm every required signal can be assigned to an available pin.',
                    'Check voltage compatibility between the MCU and connected devices.',
                    'Budget margin for memory, execution time, and power.'
                ]
            },
            {
                heading: 'Evaluate the development and supply chain',
                paragraphs: [
                    'A microcontroller is only useful if your team can build, debug, program, and support it. Review compiler quality, debugger availability, documentation, example code, operating-system support, and licensing. A familiar architecture can reduce development risk, but tool availability should be confirmed for the exact part and board.',
                    'Check distributor stock, lifecycle notices, package availability, and second-source options where appropriate. Include the cost of the chip, programmer, connectors, PCB area, and assembly—not just the unit price shown in a catalog.'
                ]
            },
            {
                heading: 'Prototype the hardest requirement',
                paragraphs: [
                    'Shortlist two or three candidate parts and test the part most likely to cause trouble: a low-power sleep cycle, high-rate sensor input, exact PWM timing, or tight memory constraint. Measure current, latency, memory use, and development friction. A small prototype gives stronger evidence than comparing marketing specifications alone.',
                    'Before production, test worst-case temperatures and input conditions, review the security and update strategy, and verify the selected part’s lifecycle plan. Document why the chosen device meets the requirements so future design changes have a clear baseline.'
                ]
            }
        ],
        faqs: [
            { question: 'How much RAM does my microcontroller project need?', answer: 'It depends on stack use, buffers, protocol libraries, and runtime state. Measure a representative build and keep headroom for worst-case call depth and future changes.' },
            { question: 'Should I choose the fastest microcontroller?', answer: 'Not necessarily. Select enough performance for the measured workload, with margin, while also considering power, cost, memory, peripherals, tools, and availability.' }
        ],
        relatedSlugs: ['avr-vs-pic-microcontrollers', 'arm-cortex-m0-vs-m4'],
        relatedLinks: [
            { label: 'Browse microcontroller simulators', href: '/#catalog' },
            { label: 'Explore the ESP32 simulator', href: '/esp32' }
        ]
    }
];

export function getBlogPost(slug: string): BlogPost | undefined {
    return blogPosts.find((post) => post.slug === slug);
}
