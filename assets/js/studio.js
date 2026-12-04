(function () {
    'use strict';

    // --------------------------------------------------------------------
    // 1. PRESET 8051 DEMO PROGRAMS
    // --------------------------------------------------------------------
    const PRESETS = {
        led_chaser: [
            '; 1) LED Chaser & Shift (MOV A, #01H; RL A; MOV P1, A; DJNZ)',
            '        ORG 0000H',
            '        MOV A, #01H       ; Start with bit 0 HIGH (00000001b)',
            '        MOV P1, A         ; Output to Port 1 LEDs',
            '        MOV R0, #08H      ; Rotate 8 times',
            'LOOP:   RL A              ; Rotate Accumulator Left',
            '        MOV P1, A         ; Update Port 1 LEDs',
            '        DJNZ R0, LOOP     ; Decrement R0 and repeat',
            '        SJMP $            ; Done',
            '        END'
        ].join('\n'),

        add16_carry: [
            '; 2) 16-Bit Addition & Carry (ADD, ADDC, CY flag, DPTR)',
            '; Computes 12A4H + 0F88H = 222CH and stores result in DPTR',
            '        ORG 0000H',
            '        CLR C             ; Clear Carry flag',
            '        MOV A, #0A4H      ; Low byte of 12A4H',
            '        ADD A, #88H       ; A4H + 88H = 2CH, CY = 1',
            '        MOV DPL, A        ; Store low byte (2CH) in DPL',
            '        MOV A, #12H       ; High byte of 12A4H',
            '        ADDC A, #0FH      ; 12H + 0FH + CY(1) = 22H, CY = 0',
            '        MOV DPH, A        ; Store high byte (22H) in DPH',
            '        MOV P2, DPH       ; Display high byte on P2',
            '        MOV P1, DPL       ; Display low byte on P1',
            '        SJMP $',
            '        END'
        ].join('\n'),

        bubble_sort: [
            '; 3) Bubble Sort in Internal RAM (30H..33H -> Ascending)',
            '; Sorts [42H, 15H, 38H, 09H] into [09H, 15H, 38H, 42H]',
            '        ORG 0000H',
            '        MOV 30H, #42H     ; Unsorted array in RAM 30H..33H',
            '        MOV 31H, #15H',
            '        MOV 32H, #38H',
            '        MOV 33H, #09H',
            '        MOV R2, #03H      ; Outer pass count = N - 1',
            'OUTER:  MOV R0, #30H      ; Pointer to start of array',
            '        MOV R3, #03H      ; Inner comparisons = N - 1',
            'INNER:  MOV A, @R0        ; A = RAM[R0]',
            '        MOV R1, A         ; Save RAM[R0] in R1',
            '        INC R0            ; Point to next element',
            '        MOV A, @R0        ; A = RAM[R0+1]',
            '        CLR C',
            '        SUBB A, R1        ; CY=1 if RAM[R0+1] < RAM[R0]',
            '        JNC NOSWAP        ; Already in order',
            '        MOV A, @R0        ; Swap RAM[R0] and RAM[R0-1]',
            '        XCH A, R1',
            '        MOV @R0, A',
            '        DEC R0',
            '        MOV A, R1',
            '        MOV @R0, A',
            '        INC R0',
            'NOSWAP: DJNZ R3, INNER',
            '        DJNZ R2, OUTER',
            '        MOV P1, 30H       ; Smallest value (09H) on P1',
            '        SJMP $',
            '        END'
        ].join('\n'),

        factorial_stack: [
            '; 4) Factorial via Stack & Subroutine (LCALL, PUSH, POP, MUL AB)',
            '; Computes 5! = 120 (78H) using recursive stack frames',
            '        ORG 0000H',
            '        MOV SP, #40H      ; Place Stack at RAM 40H',
            '        MOV R1, #05H      ; N = 5',
            '        MOV A, #01H       ; Result accumulator = 1',
            '        LCALL FACT        ; Call recursive FACT(5)',
            '        MOV P1, A         ; Display 78H (120) on Port 1',
            '        SJMP $',
            'FACT:   CJNE R1, #01H, REC',
            '        RET               ; Base case: N == 1',
            'REC:    PUSH 01H          ; Push R1 (Bank 0 -> RAM 01H)',
            '        DEC R1            ; N = N - 1',
            '        LCALL FACT        ; Recursive call',
            '        POP 0F0H          ; Pop saved N into B (SFR F0H)',
            '        MUL AB            ; A = A * B',
            '        RET',
            '        END'
        ].join('\n'),

        bit_flags: [
            '; 5) Bit-Addressable Flags & Ports (SETB, CLR, CPL, JB, JNB)',
            '        ORG 0000H',
            '        MOV P1, #00H      ; Clear Port 1',
            '        SETB P1.0         ; Set P1.0 HIGH',
            '        SETB 20H.3        ; Set bit 3 of RAM 20H',
            '        SETB C            ; Set Carry Flag (CY = 1)',
            '        JB 20H.3, IS_SET  ; Jump if bit 20H.3 is 1',
            '        CLR P1.0',
            'IS_SET: CPL P1.7          ; Toggle P1.7 HIGH',
            '        CLR C             ; Clear Carry Flag',
            '        JNB CY, DONE      ; Jump if CY == 0',
            '        SETB P1.4',
            'DONE:   MOV 21H, 20H      ; Copy RAM 20H -> 21H',
            '        SJMP $',
            '        END'
        ].join('\n')
    };

    // --------------------------------------------------------------------
    // 2. ARCHITECTURE (?) DOCUMENTATION
    // --------------------------------------------------------------------
    const ARCH_DOCS = {
        core_registers: {
            title: '8051 Core CPU Registers',
            badge: '8-Bit Harvard',
            body: 'The MCS-51 core uses an 8-bit ALU and Accumulator paired with 16-bit pointers (PC and DPTR) separating 64KB Code ROM from Internal RAM.'
        },
        reg_a: {
            title: 'Accumulator (A / ACC)',
            badge: '8-Bit • SFR E0H',
            body: 'Primary 8-bit arithmetic, logic, and data-transfer register. Bit-addressable as ACC.0–ACC.7. Automatically updates the Parity flag (P) in PSW.'
        },
        reg_b: {
            title: 'B Register',
            badge: '8-Bit • SFR F0H',
            body: '8-bit auxiliary math register used with A for hardware unsigned multiplication (MUL AB) and division (DIV AB), or as general scratchpad.'
        },
        reg_pc: {
            title: 'Program Counter (PC)',
            badge: '16-Bit Pointer',
            body: '16-bit address register (0000H–FFFFH) pointing to the next instruction byte in Code ROM. Resets to 0000H.'
        },
        reg_sp: {
            title: 'Stack Pointer (SP)',
            badge: '8-Bit • SFR 81H',
            body: '8-bit pointer into Internal RAM. Resets to 07H so the first PUSH/LCALL increments SP to 08H (above Register Bank 0). Grows upward.'
        },
        reg_dptr: {
            title: 'Data Pointer (DPTR)',
            badge: '16-Bit • DPH:DPL',
            body: '16-bit register composed of DPH (83H) and DPL (82H) for indexing Code ROM tables (MOVC) and external data memory (MOVX).'
        },
        psw: {
            title: 'Program Status Word (PSW)',
            badge: '8-Bit • SFR D0H',
            body: 'Holds ALU condition flags (CY, AC, OV, P), user flags (F0, F1), and the 2-bit Register Bank selector (RS1:RS0). Bit-addressable at D0H–D7H.'
        },
        flag_CY: {
            title: 'Carry Flag (CY / PSW.7)',
            badge: '1-Bit • Bit D7H',
            body: 'Set on unsigned carry out of bit 7 (ADD/ADDC) or borrow into bit 7 (SUBB/CJNE). Also acts as the 1-bit Boolean accumulator.'
        },
        flag_AC: {
            title: 'Auxiliary Carry (AC / PSW.6)',
            badge: '1-Bit • Bit D6H',
            body: 'Set on carry out of bit 3 (lower nibble) during addition or borrow into bit 3 during subtraction. Used by DA A for BCD adjustment.'
        },
        flag_F0: {
            title: 'User Flag 0 (F0 / PSW.5)',
            badge: '1-Bit • Bit D5H',
            body: 'General-purpose user-definable status bit in PSW available to firmware.'
        },
        flag_RS1: {
            title: 'Register Bank Select 1 (RS1 / PSW.4)',
            badge: '1-Bit • Bit D4H',
            body: 'High bit of the 2-bit bank selector (RS1:RS0) choosing which 8-byte block of Internal RAM (00H–1FH) maps to R0–R7.'
        },
        flag_RS0: {
            title: 'Register Bank Select 0 (RS0 / PSW.3)',
            badge: '1-Bit • Bit D3H',
            body: 'Low bit of the 2-bit bank selector (RS1:RS0). Toggling RS0 switches between even and odd register banks.'
        },
        flag_OV: {
            title: 'Overflow Flag (OV / PSW.2)',
            badge: '1-Bit • Bit D2H',
            body: 'Set on signed 8-bit 2’s complement overflow (-128..+127), MUL AB product > 255, or DIV AB divide-by-zero.'
        },
        flag_F1: {
            title: 'User Flag 1 (F1 / PSW.1)',
            badge: '1-Bit • Bit D1H',
            body: 'User-definable general-purpose status bit in PSW bit 1.'
        },
        flag_P: {
            title: 'Parity Flag (P / PSW.0)',
            badge: '1-Bit • Hardware',
            body: 'Hardware even-parity bit of Accumulator A: set to 1 when A has an odd number of 1-bits so total 1-bits across A+P is always even.'
        },
        working_regs: {
            title: 'Working Registers (R0–R7)',
            badge: '4 Banks × 8 Bytes',
            body: 'Eight 8-bit registers mapped to Internal RAM 00H–1FH according to PSW bits RS1:RS0. R0 and R1 also act as indirect RAM pointers (@R0, @R1).'
        },
        io_ports: {
            title: 'Bidirectional I/O Ports (P0–P3)',
            badge: '4 × 8-Bit Latches',
            body: 'Four bit-addressable 8-bit ports: P0 (80H), P1 (90H), P2 (A0H), and P3 (B0H). Click any pin LED to toggle its logic state.'
        },
        ram_map: {
            title: 'Internal RAM (128 Bytes)',
            badge: '00H–7FH',
            body: '00H–1FH: 4 Register Banks (R0–R7). 20H–2FH: 16 Bit-Addressable bytes (bits 00H–7FH). 30H–7FH: 80 bytes of general Scratchpad & Stack.'
        },
        sfr_map: {
            title: 'Special Function Registers (SFRs)',
            badge: '80H–FFH',
            body: 'Hardware-mapped control and data registers including ACC, B, PSW, SP, DPTR (DPH/DPL), I/O Ports (P0–P3), Timers, Serial, and Interrupts.'
        },
        rom_map: {
            title: 'Code ROM / Machine Code',
            badge: '64KB Address Space',
            body: 'Non-volatile program memory addressed by the 16-bit Program Counter (PC). Shows assembled byte addresses, opcodes, and source lines.'
        },
        linter: {
            title: 'Real-Time 8051 Assembly Linter',
            badge: 'Static & Semantic',
            body: 'Validates mnemonics, operand counts, register bounds (R0–R7, @R0/@R1), immediate ranges (#0–#255 / #0–#65535), bit addresses, labels, and relative jump offsets (-128..+127).'
        }
    };

    // --------------------------------------------------------------------
    // 3. COMPLETE 8051 ISA REFERENCE
    // --------------------------------------------------------------------
    const ISA_REFERENCE = [
        { mnemonic: 'MOV', category: 'Data Transfer', syntax: 'MOV dest, src', bytes: '1–3', cycles: '1–2', flags: 'None', desc: 'Copies an 8-bit value from source to destination (register, direct RAM/SFR, @R0/@R1, or #immediate).', example: 'MOV A, #55H\nMOV R0, A' },
        { mnemonic: 'MOV DPTR', category: 'Data Transfer', syntax: 'MOV DPTR, #data16', bytes: '3', cycles: '2', flags: 'None', desc: 'Loads the 16-bit Data Pointer (DPH:DPL) with a 16-bit immediate value.', example: 'MOV DPTR, #1234H' },
        { mnemonic: 'MOVC', category: 'Data Transfer', syntax: 'MOVC A, @A+DPTR | @A+PC', bytes: '1', cycles: '2', flags: 'None', desc: 'Reads a constant byte from Code ROM into A using indexed addressing.', example: 'MOV DPTR, #0010H\nCLR A\nMOVC A, @A+DPTR' },
        { mnemonic: 'MOVX', category: 'Data Transfer', syntax: 'MOVX A, @DPTR | @Ri', bytes: '1', cycles: '2', flags: 'None', desc: 'Transfers a byte between Accumulator A and external data RAM.', example: 'MOV DPTR, #0100H\nMOVX A, @DPTR' },
        { mnemonic: 'PUSH', category: 'Data Transfer', syntax: 'PUSH direct', bytes: '2', cycles: '2', flags: 'None', desc: 'Increments SP by 1 and stores the byte at direct address onto the stack.', example: 'MOV SP, #40H\nPUSH ACC' },
        { mnemonic: 'POP', category: 'Data Transfer', syntax: 'POP direct', bytes: '2', cycles: '2', flags: 'None', desc: 'Copies the byte at [SP] into direct address, then decrements SP by 1.', example: 'POP ACC' },
        { mnemonic: 'XCH', category: 'Data Transfer', syntax: 'XCH A, Rn | direct | @Ri', bytes: '1–2', cycles: '1', flags: 'P', desc: 'Exchanges the 8-bit contents of A with the source operand.', example: 'MOV A, #12H\nMOV R1, #34H\nXCH A, R1' },
        { mnemonic: 'XCHD', category: 'Data Transfer', syntax: 'XCHD A, @Ri', bytes: '1', cycles: '1', flags: 'P', desc: 'Exchanges only the lower nibbles (bits 3..0) between A and @R0/@R1.', example: 'MOV R0, #30H\nXCHD A, @R0' },

        { mnemonic: 'ADD', category: 'Arithmetic', syntax: 'ADD A, src', bytes: '1–2', cycles: '1', flags: 'CY, AC, OV, P', desc: 'Adds source byte to Accumulator A and updates CY, AC, OV, and P.', example: 'MOV A, #25H\nADD A, #15H' },
        { mnemonic: 'ADDC', category: 'Arithmetic', syntax: 'ADDC A, src', bytes: '1–2', cycles: '1', flags: 'CY, AC, OV, P', desc: 'Adds source byte plus Carry Flag (CY) to A for multi-byte math.', example: 'ADDC A, #01H' },
        { mnemonic: 'SUBB', category: 'Arithmetic', syntax: 'SUBB A, src', bytes: '1–2', cycles: '1', flags: 'CY, AC, OV, P', desc: 'Subtracts source byte and Carry Flag (borrow) from Accumulator A.', example: 'CLR C\nMOV A, #50H\nSUBB A, #20H' },
        { mnemonic: 'INC', category: 'Arithmetic', syntax: 'INC A | Rn | direct | @Ri | DPTR', bytes: '1–2', cycles: '1–2', flags: 'P (if A)', desc: 'Increments the target register, direct RAM/SFR, @Ri, or 16-bit DPTR by 1.', example: 'INC A\nINC R0\nINC DPTR' },
        { mnemonic: 'DEC', category: 'Arithmetic', syntax: 'DEC A | Rn | direct | @Ri', bytes: '1–2', cycles: '1', flags: 'P (if A)', desc: 'Decrements the target operand by 1 (wraps 00H to FFH).', example: 'DEC R0' },
        { mnemonic: 'MUL AB', category: 'Arithmetic', syntax: 'MUL AB', bytes: '1', cycles: '4', flags: 'CY=0, OV, P', desc: 'Unsigned 8×8 multiply of A and B. Low byte -> A, High byte -> B. OV=1 if B != 0.', example: 'MOV A, #0AH\nMOV B, #05H\nMUL AB' },
        { mnemonic: 'DIV AB', category: 'Arithmetic', syntax: 'DIV AB', bytes: '1', cycles: '4', flags: 'CY=0, OV, P', desc: 'Unsigned 8-bit division A / B. Quotient -> A, Remainder -> B. OV=1 if B == 0.', example: 'MOV A, #19H\nMOV B, #04H\nDIV AB' },
        { mnemonic: 'DA A', category: 'Arithmetic', syntax: 'DA A', bytes: '1', cycles: '1', flags: 'CY, P', desc: 'Decimal-adjusts A after BCD addition using AC and CY.', example: 'MOV A, #29H\nADD A, #18H\nDA A' },

        { mnemonic: 'ANL', category: 'Logic', syntax: 'ANL dest, src', bytes: '1–3', cycles: '1–2', flags: 'P (if A)', desc: 'Bitwise AND between destination and source (or Carry and bit).', example: 'ANL A, #0FH' },
        { mnemonic: 'ORL', category: 'Logic', syntax: 'ORL dest, src', bytes: '1–3', cycles: '1–2', flags: 'P (if A)', desc: 'Bitwise OR between destination and source (or Carry and bit).', example: 'ORL A, #80H' },
        { mnemonic: 'XRL', category: 'Logic', syntax: 'XRL dest, src', bytes: '1–3', cycles: '1–2', flags: 'P (if A)', desc: 'Bitwise XOR between destination and source.', example: 'XRL A, #0FFH' },
        { mnemonic: 'CLR A', category: 'Logic', syntax: 'CLR A', bytes: '1', cycles: '1', flags: 'P', desc: 'Clears Accumulator A to 00H.', example: 'CLR A' },
        { mnemonic: 'CPL A', category: 'Logic', syntax: 'CPL A', bytes: '1', cycles: '1', flags: 'P', desc: 'Inverts every bit in Accumulator A (1’s complement).', example: 'CPL A' },
        { mnemonic: 'RL / RLC', category: 'Logic', syntax: 'RL A | RLC A', bytes: '1', cycles: '1', flags: 'CY (RLC)', desc: 'Rotates A left 1 bit (RL wraps b7->b0; RLC rotates through Carry).', example: 'RL A' },
        { mnemonic: 'RR / RRC', category: 'Logic', syntax: 'RR A | RRC A', bytes: '1', cycles: '1', flags: 'CY (RRC)', desc: 'Rotates A right 1 bit (RR wraps b0->b7; RRC rotates through Carry).', example: 'RR A' },
        { mnemonic: 'SWAP A', category: 'Logic', syntax: 'SWAP A', bytes: '1', cycles: '1', flags: 'None', desc: 'Swaps upper and lower 4-bit nibbles of Accumulator A.', example: 'MOV A, #12H\nSWAP A' },

        { mnemonic: 'SJMP', category: 'Branching', syntax: 'SJMP rel_label', bytes: '2', cycles: '2', flags: 'None', desc: 'Short relative jump within -128..+127 bytes of the next instruction.', example: 'SJMP $' },
        { mnemonic: 'LJMP / AJMP', category: 'Branching', syntax: 'LJMP addr16 | AJMP addr11', bytes: '2–3', cycles: '2', flags: 'None', desc: 'Unconditional jump to a 16-bit (LJMP) or 11-bit page (AJMP) address.', example: 'LJMP START' },
        { mnemonic: 'JMP', category: 'Branching', syntax: 'JMP @A+DPTR', bytes: '1', cycles: '2', flags: 'None', desc: 'Indirect computed jump to address A + DPTR.', example: 'JMP @A+DPTR' },
        { mnemonic: 'JZ / JNZ', category: 'Branching', syntax: 'JZ label | JNZ label', bytes: '2', cycles: '2', flags: 'None', desc: 'Jumps to relative label if Accumulator A == 0 (JZ) or A != 0 (JNZ).', example: 'JZ ZERO_LBL' },
        { mnemonic: 'JC / JNC', category: 'Branching', syntax: 'JC label | JNC label', bytes: '2', cycles: '2', flags: 'None', desc: 'Jumps to relative label if Carry Flag CY == 1 (JC) or CY == 0 (JNC).', example: 'JC OVERFLOW' },
        { mnemonic: 'CJNE', category: 'Branching', syntax: 'CJNE op1, op2, label', bytes: '3', cycles: '2', flags: 'CY', desc: 'Compares op1 and op2; jumps if not equal. Sets CY=1 if op1 < op2.', example: 'CJNE A, #10H, NOT_EQ' },
        { mnemonic: 'DJNZ', category: 'Branching', syntax: 'DJNZ Rn|direct, label', bytes: '2–3', cycles: '2', flags: 'None', desc: 'Decrements operand by 1 and jumps to label if the result is not zero.', example: 'DJNZ R0, LOOP' },
        { mnemonic: 'LCALL / ACALL', category: 'Branching', syntax: 'LCALL label | ACALL label', bytes: '2–3', cycles: '2', flags: 'None', desc: 'Pushes return PC onto stack and jumps to subroutine.', example: 'LCALL SUB_1' },
        { mnemonic: 'RET / RETI', category: 'Branching', syntax: 'RET | RETI', bytes: '1', cycles: '2', flags: 'None', desc: 'Pops 16-bit return address from stack back into PC.', example: 'RET' },
        { mnemonic: 'NOP', category: 'Branching', syntax: 'NOP', bytes: '1', cycles: '1', flags: 'None', desc: 'No operation; consumes 1 machine cycle.', example: 'NOP' },

        { mnemonic: 'SETB', category: 'Bit Ops', syntax: 'SETB C | bit', bytes: '1–2', cycles: '1', flags: 'CY (if C)', desc: 'Sets Carry Flag or any bit-addressable RAM/SFR bit to 1.', example: 'SETB P1.0\nSETB C' },
        { mnemonic: 'CLR bit', category: 'Bit Ops', syntax: 'CLR C | bit', bytes: '1–2', cycles: '1', flags: 'CY (if C)', desc: 'Clears Carry Flag or any bit-addressable RAM/SFR bit to 0.', example: 'CLR P1.0\nCLR C' },
        { mnemonic: 'CPL bit', category: 'Bit Ops', syntax: 'CPL C | bit', bytes: '1–2', cycles: '1', flags: 'CY (if C)', desc: 'Inverts (toggles) Carry Flag or any bit-addressable bit.', example: 'CPL P1.7' },
        { mnemonic: 'JB / JNB / JBC', category: 'Bit Ops', syntax: 'JB bit, rel | JNB bit, rel | JBC bit, rel', bytes: '3', cycles: '2', flags: 'None', desc: 'Jumps if bit is 1 (JB), 0 (JNB), or 1 and clears it (JBC).', example: 'JB P1.0, PIN_HI' }
    ];

    // --------------------------------------------------------------------
    // 4. SFR DEFINITIONS & BIT-ADDRESSABLE MAPS
    // --------------------------------------------------------------------
    const SFR_LIST = [
        { name: 'ACC',  addr: 0xE0, bitAddr: true },
        { name: 'B',    addr: 0xF0, bitAddr: true },
        { name: 'PSW',  addr: 0xD0, bitAddr: true },
        { name: 'SP',   addr: 0x81, bitAddr: false },
        { name: 'DPL',  addr: 0x82, bitAddr: false },
        { name: 'DPH',  addr: 0x83, bitAddr: false },
        { name: 'P0',   addr: 0x80, bitAddr: true },
        { name: 'P1',   addr: 0x90, bitAddr: true },
        { name: 'P2',   addr: 0xA0, bitAddr: true },
        { name: 'P3',   addr: 0xB0, bitAddr: true },
        { name: 'TMOD', addr: 0x89, bitAddr: false },
        { name: 'TCON', addr: 0x88, bitAddr: true },
        { name: 'TH0',  addr: 0x8C, bitAddr: false },
        { name: 'TL0',  addr: 0x8A, bitAddr: false },
        { name: 'TH1',  addr: 0x8D, bitAddr: false },
        { name: 'TL1',  addr: 0x8B, bitAddr: false },
        { name: 'IE',   addr: 0xA8, bitAddr: true },
        { name: 'IP',   addr: 0xB8, bitAddr: true },
        { name: 'SCON', addr: 0x98, bitAddr: true },
        { name: 'SBUF', addr: 0x99, bitAddr: false },
        { name: 'PCON', addr: 0x87, bitAddr: false }
    ];

    const SFR_NAME_TO_ADDR = {};
    const SFR_ADDR_TO_NAME = {};
    const BIT_ADDR_SFRS = {};
    const BIT_ADDR_SFR_BASES = new Set();
    SFR_LIST.forEach(function (s) {
        SFR_NAME_TO_ADDR[s.name] = s.addr;
        SFR_ADDR_TO_NAME[s.addr] = s.name;
        if (s.bitAddr) {
            BIT_ADDR_SFRS[s.name] = s.addr;
            BIT_ADDR_SFR_BASES.add(s.addr);
        }
    });

    const NAMED_BITS = {
        CY: { type: 'sfr', addr: 0xD0, bit: 7 },
        C:  { type: 'sfr', addr: 0xD0, bit: 7 },
        AC: { type: 'sfr', addr: 0xD0, bit: 6 },
        F0: { type: 'sfr', addr: 0xD0, bit: 5 },
        RS1:{ type: 'sfr', addr: 0xD0, bit: 4 },
        RS0:{ type: 'sfr', addr: 0xD0, bit: 3 },
        OV: { type: 'sfr', addr: 0xD0, bit: 2 },
        F1: { type: 'sfr', addr: 0xD0, bit: 1 },
        P:  { type: 'sfr', addr: 0xD0, bit: 0 },
        TF1:{ type: 'sfr', addr: 0x88, bit: 7 },
        TR1:{ type: 'sfr', addr: 0x88, bit: 6 },
        TF0:{ type: 'sfr', addr: 0x88, bit: 5 },
        TR0:{ type: 'sfr', addr: 0x88, bit: 4 },
        EA: { type: 'sfr', addr: 0xA8, bit: 7 }
    };

    const PSW_META = [
        { name: 'CY',  bit: 7, key: 'flag_CY' },
        { name: 'AC',  bit: 6, key: 'flag_AC' },
        { name: 'F0',  bit: 5, key: 'flag_F0' },
        { name: 'RS1', bit: 4, key: 'flag_RS1' },
        { name: 'RS0', bit: 3, key: 'flag_RS0' },
        { name: 'OV',  bit: 2, key: 'flag_OV' },
        { name: 'F1',  bit: 1, key: 'flag_F1' },
        { name: 'P',   bit: 0, key: 'flag_P' }
    ];

    // --------------------------------------------------------------------
    // 5. SYNTAX HIGHLIGHTER TOKENIZER (INLINE HTML, ZERO DOUBLE BREAKS)
    // --------------------------------------------------------------------
    const DIRECTIVES_SET = new Set(['ORG', 'DB', 'EQU', 'END']);
    const OPCODES_SET = new Set([
        'MOV', 'MOVX', 'MOVC', 'PUSH', 'POP', 'XCH', 'XCHD',
        'ADD', 'ADDC', 'SUBB', 'INC', 'DEC', 'MUL', 'DIV', 'DA',
        'ANL', 'ORL', 'XRL', 'CLR', 'CPL', 'RL', 'RLC', 'RR', 'RRC', 'SWAP',
        'SETB', 'SJMP', 'LJMP', 'AJMP', 'JMP', 'JZ', 'JNZ', 'JC', 'JNC',
        'JB', 'JNB', 'JBC', 'CJNE', 'DJNZ', 'ACALL', 'LCALL', 'RET', 'RETI', 'NOP'
    ]);
    const REGS_SET = new Set([
        'A', 'B', 'AB', 'DPTR', 'C', 'CY', 'SP', 'PSW', 'ACC', 'DPH', 'DPL',
        'P0', 'P1', 'P2', 'P3', 'R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7',
        'TMOD', 'TCON', 'TH0', 'TL0', 'TH1', 'TL1', 'IE', 'IP', 'SCON', 'SBUF', 'PCON'
    ]);

    function escapeHTML(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function highlightLine(line) {
        var semiIdx = line.indexOf(';');
        var codePart = semiIdx === -1 ? line : line.slice(0, semiIdx);
        var commentPart = semiIdx === -1 ? '' : line.slice(semiIdx);

        // Tokenize codePart cleanly preserving all whitespace
        var tokenRegex = /([A-Za-z_][A-Za-z0-9_]*\s*:)|(@A\+DPTR|@A\+PC|@DPTR|@R[0-7])|(\/?(?:[A-Za-z0-9_]+)\.[0-7])|(#(?:0[xX][0-9A-Fa-f]+|[0-9][0-9A-Fa-f]*[hH]|[01]+[bB]|[0-9]+[dD]?))|(0[xX][0-9A-Fa-f]+|[0-9][0-9A-Fa-f]*[hH]|[01]+[bB]|\b[0-9]+[dD]?\b)|([A-Za-z_][A-Za-z0-9_]*)|([,\$])|(\s+|.)/g;

        var out = codePart.replace(tokenRegex, function (match, gLabel, gIndirect, gBit, gImm, gNum, gWord, gPunct) {
            if (gLabel) {
                return '<span class="tok-label">' + escapeHTML(gLabel) + '</span>';
            }
            if (gIndirect) {
                return '<span class="tok-reg">' + escapeHTML(gIndirect) + '</span>';
            }
            if (gBit) {
                return '<span class="tok-bit">' + escapeHTML(gBit) + '</span>';
            }
            if (gImm || gNum) {
                return '<span class="tok-imm">' + escapeHTML(match) + '</span>';
            }
            if (gWord) {
                var up = gWord.toUpperCase();
                if (DIRECTIVES_SET.has(up)) return '<span class="tok-directive">' + escapeHTML(gWord) + '</span>';
                if (OPCODES_SET.has(up)) return '<span class="tok-opcode">' + escapeHTML(gWord) + '</span>';
                if (REGS_SET.has(up)) return '<span class="tok-reg">' + escapeHTML(gWord) + '</span>';
                return '<span class="tok-ident">' + escapeHTML(gWord) + '</span>';
            }
            if (gPunct) {
                return '<span class="tok-punct">' + escapeHTML(gPunct) + '</span>';
            }
            return escapeHTML(match);
        });

        if (commentPart) {
            out += '<span class="tok-comment">' + escapeHTML(commentPart) + '</span>';
        }
        return out;
    }

    // --------------------------------------------------------------------
    // 6. CPU STATE & HELPERS
    // --------------------------------------------------------------------
    const cpu = {
        ram: new Uint8Array(128),
        sfr: new Uint8Array(256),
        xram: new Uint8Array(65536),
        rom: new Uint8Array(65536),
        pc: 0x0000,
        cycles: 0,
        running: false,
        timerId: null,
        speedHz: 10,
        selectedBankView: null,
        activeMemTab: 'ram',
        cursorLine: 1,
        cursorCol: 1,
        lastChanged: { regs: {}, ram: {}, sfr: {} },
        assembled: { instructions: [], addrToInst: {}, lineToAddr: {}, labels: {}, diagnostics: [], totalBytes: 0 }
    };

    var stepHistory = [];
    var MAX_STEP_HISTORY = 1000;

    function hex2(v) { return ((v & 0xFF).toString(16).toUpperCase()).padStart(2, '0'); }
    function hex4(v) { return ((v & 0xFFFF).toString(16).toUpperCase()).padStart(4, '0'); }
    function bin8(v) { return ((v & 0xFF).toString(2)).padStart(8, '0'); }

    function updateParity() {
        var a = cpu.sfr[0xE0];
        var ones = 0;
        for (var i = 0; i < 8; i++) {
            if ((a >> i) & 1) ones++;
        }
        if (ones % 2 === 1) cpu.sfr[0xD0] |= 0x01;
        else cpu.sfr[0xD0] &= 0xFE;
    }

    function clearStepHistory() {
        stepHistory = [];
        updateStepBackButton();
    }

    function captureStepSnapshot(inst) {
        var xramIndex = -1;
        if (inst.op === 'MOVX' && inst.ops[0].toUpperCase() !== 'A') {
            xramIndex = inst.ops[0].toUpperCase() === '@DPTR'
                ? getDPTR()
                : readReg(parseInt(inst.ops[0][2], 10));
        }

        return {
            pc: cpu.pc,
            cycles: cpu.cycles,
            ram: cpu.ram.slice(),
            sfr: cpu.sfr.slice(),
            xramIndex: xramIndex,
            xramValue: xramIndex === -1 ? 0 : cpu.xram[xramIndex],
            lastChanged: {
                regs: Object.assign({}, cpu.lastChanged.regs),
                ram: Object.assign({}, cpu.lastChanged.ram),
                sfr: Object.assign({}, cpu.lastChanged.sfr)
            }
        };
    }

    function resetCPU() {
        stopExecution();
        cpu.ram.fill(0);
        cpu.sfr.fill(0);
        cpu.xram.fill(0);
        cpu.sfr[0x81] = 0x07; // SP resets to 07H
        cpu.sfr[0x80] = 0xFF; // P0..P3 reset to FFH
        cpu.sfr[0x90] = 0xFF;
        cpu.sfr[0xA0] = 0xFF;
        cpu.sfr[0xB0] = 0xFF;
        cpu.pc = cpu.assembled.instructions.length > 0 ? cpu.assembled.instructions[0].addr : 0x0000;
        cpu.cycles = 0;
        cpu.lastChanged = { regs: {}, ram: {}, sfr: {} };
        clearStepHistory();
        updateParity();
    }

    function getActiveBank() { return (cpu.sfr[0xD0] >> 3) & 0x03; }
    function readReg(n) { return cpu.ram[(getActiveBank() * 8) + n]; }

    function writeReg(n, val) {
        var addr = (getActiveBank() * 8) + n;
        var v = val & 0xFF;
        if (cpu.ram[addr] !== v) {
            cpu.ram[addr] = v;
            cpu.lastChanged.ram[addr] = true;
        }
    }

    function readDirect(addr) {
        addr = addr & 0xFF;
        return addr < 0x80 ? cpu.ram[addr] : cpu.sfr[addr];
    }

    function writeDirect(addr, val) {
        addr = addr & 0xFF;
        var v = val & 0xFF;
        if (addr < 0x80) {
            if (cpu.ram[addr] !== v) {
                cpu.ram[addr] = v;
                cpu.lastChanged.ram[addr] = true;
            }
        } else {
            if (cpu.sfr[addr] !== v) {
                cpu.sfr[addr] = v;
                cpu.lastChanged.sfr[addr] = true;
                if (addr === 0xE0) cpu.lastChanged.regs.A = true;
                if (addr === 0xF0) cpu.lastChanged.regs.B = true;
                if (addr === 0x81) cpu.lastChanged.regs.SP = true;
                if (addr === 0x82 || addr === 0x83) cpu.lastChanged.regs.DPTR = true;
            }
            if (addr === 0xE0) updateParity();
        }
    }

    function getDPTR() { return ((cpu.sfr[0x83] << 8) | cpu.sfr[0x82]) & 0xFFFF; }

    function setDPTR(val) {
        var v = val & 0xFFFF;
        var hi = (v >> 8) & 0xFF;
        var lo = v & 0xFF;
        if (cpu.sfr[0x83] !== hi || cpu.sfr[0x82] !== lo) {
            cpu.sfr[0x83] = hi;
            cpu.sfr[0x82] = lo;
            cpu.lastChanged.regs.DPTR = true;
            cpu.lastChanged.sfr[0x83] = true;
            cpu.lastChanged.sfr[0x82] = true;
        }
    }

    function getFlag(bit) { return (cpu.sfr[0xD0] >> bit) & 1; }

    function setFlag(bit, val) {
        if (val) cpu.sfr[0xD0] |= (1 << bit);
        else cpu.sfr[0xD0] &= ~(1 << bit);
        cpu.lastChanged.sfr[0xD0] = true;
    }

    // --------------------------------------------------------------------
    // 7. NUMBER, OPERAND & BIT PARSERS
    // --------------------------------------------------------------------
    function parseNumber(token, symbols) {
        if (token === undefined || token === null) return null;
        var s = token.trim().toUpperCase();
        if (!s) return null;
        if (symbols && Object.prototype.hasOwnProperty.call(symbols, s)) return symbols[s];
        if (/^0X[0-9A-F]+$/.test(s)) return parseInt(s.slice(2), 16);
        if (/^[0-9][0-9A-F]*H$/.test(s)) return parseInt(s.slice(0, -1), 16);
        if (/^[01]+B$/.test(s)) return parseInt(s.slice(0, -1), 2);
        if (/^[0-9]+D?$/.test(s)) return parseInt(s.replace(/D$/, ''), 10);
        return null;
    }

    function parseBitSpec(token, symbols) {
        var raw = token.trim().toUpperCase();
        var negated = false;
        if (raw.startsWith('/')) {
            negated = true;
            raw = raw.slice(1).trim();
        }
        if (NAMED_BITS[raw]) {
            return { type: NAMED_BITS[raw].type, addr: NAMED_BITS[raw].addr, bit: NAMED_BITS[raw].bit, negated: negated };
        }
        if (raw.indexOf('.') !== -1) {
            var parts = raw.split('.');
            if (parts.length !== 2) return null;
            var baseStr = parts[0].trim();
            var bitToken = parts[1].trim();
            if (!/^[0-7]$/.test(bitToken)) return null;
            var bitNum = parseInt(bitToken, 10);
            if (BIT_ADDR_SFRS[baseStr] !== undefined) {
                return { type: 'sfr', addr: BIT_ADDR_SFRS[baseStr], bit: bitNum, negated: negated };
            }
            var num = parseNumber(baseStr, symbols);
            if (num !== null) {
                if (num >= 0x20 && num <= 0x2F) return { type: 'ram', addr: num, bit: bitNum, negated: negated };
                if (BIT_ADDR_SFR_BASES.has(num)) return { type: 'sfr', addr: num, bit: bitNum, negated: negated };
            }
            return null;
        }
        var bitAddr = parseNumber(raw, symbols);
        if (bitAddr !== null && bitAddr >= 0x00 && bitAddr <= 0x7F) {
            return { type: 'ram', addr: 0x20 + (bitAddr >> 3), bit: bitAddr & 7, negated: negated };
        }
        if (bitAddr !== null && bitAddr >= 0x80 && bitAddr <= 0xFF && BIT_ADDR_SFR_BASES.has(bitAddr & 0xF8)) {
            return { type: 'sfr', addr: bitAddr & 0xF8, bit: bitAddr & 7, negated: negated };
        }
        return null;
    }

    function readBit(spec) {
        var byteVal = spec.type === 'ram' ? cpu.ram[spec.addr] : cpu.sfr[spec.addr];
        var b = (byteVal >> spec.bit) & 1;
        return spec.negated ? (b ^ 1) : b;
    }

    function writeBit(spec, val) {
        var v = val ? 1 : 0;
        if (spec.type === 'ram') {
            var oldR = cpu.ram[spec.addr];
            var nextR = v ? (oldR | (1 << spec.bit)) : (oldR & ~(1 << spec.bit));
            if (oldR !== nextR) {
                cpu.ram[spec.addr] = nextR;
                cpu.lastChanged.ram[spec.addr] = true;
            }
        } else {
            var oldS = cpu.sfr[spec.addr];
            var nextS = v ? (oldS | (1 << spec.bit)) : (oldS & ~(1 << spec.bit));
            if (oldS !== nextS) {
                cpu.sfr[spec.addr] = nextS;
                cpu.lastChanged.sfr[spec.addr] = true;
                if (spec.addr === 0xE0) updateParity();
            }
        }
    }

    function classifyOperand(op, symbols) {
        var raw = op.trim();
        var u = raw.toUpperCase();
        if (u === 'A') return { kind: 'A', raw: u };
        if (u === 'AB') return { kind: 'AB', raw: u };
        if (u === 'DPTR') return { kind: 'DPTR', raw: u };
        if (u === 'C') return { kind: 'C', raw: u };
        if (u === '@A+DPTR') return { kind: 'AT_A_DPTR', raw: u };
        if (u === '@A+PC') return { kind: 'AT_A_PC', raw: u };
        if (u === '@DPTR') return { kind: 'AT_DPTR', raw: u };
        if (/^R[0-7]$/.test(u)) return { kind: 'RN', reg: parseInt(u[1], 10), raw: u };
        if (/^R[8-9]$/.test(u) || /^R[0-9]{2,}$/.test(u)) return { kind: 'BAD_REG', raw: u };
        if (u === '@R0' || u === '@R1') return { kind: 'AT_RI', reg: parseInt(u[2], 10), raw: u };
        if (/^@R[2-9]$/.test(u)) return { kind: 'BAD_INDIRECT', raw: u };
        if (u.startsWith('#')) {
            var val = parseNumber(u.slice(1), symbols);
            return { kind: 'IMM', val: val, raw: u };
        }
        if (SFR_NAME_TO_ADDR[u] !== undefined) return { kind: 'DIRECT', addr: SFR_NAME_TO_ADDR[u], raw: u };
        var num = parseNumber(u, symbols);
        if (num !== null) return { kind: 'DIRECT', addr: num, raw: u };
        return { kind: 'SYMBOL', name: u, raw: u };
    }

    // --------------------------------------------------------------------
    // 8. TWO-PASS ASSEMBLER & REAL-TIME LINTER
    // --------------------------------------------------------------------
    const VALID_OPCODES = new Set([
        'MOV', 'MOVX', 'MOVC', 'PUSH', 'POP', 'XCH', 'XCHD',
        'ADD', 'ADDC', 'SUBB', 'INC', 'DEC', 'MUL', 'DIV', 'DA',
        'ANL', 'ORL', 'XRL', 'CLR', 'CPL', 'RL', 'RLC', 'RR', 'RRC', 'SWAP',
        'SETB', 'SJMP', 'LJMP', 'AJMP', 'JMP', 'JZ', 'JNZ', 'JC', 'JNC',
        'JB', 'JNB', 'JBC', 'CJNE', 'DJNZ', 'ACALL', 'LCALL', 'RET', 'RETI', 'NOP',
        'ORG', 'END', 'DB', 'EQU'
    ]);
    const REL_JUMP_OPS = new Set(['SJMP', 'JZ', 'JNZ', 'JC', 'JNC', 'JB', 'JNB', 'JBC', 'CJNE', 'DJNZ']);

    function estimateInstructionSize(op, ops) {
        if (op === 'NOP' || op === 'RET' || op === 'RETI' || op === 'MUL' || op === 'DIV' || op === 'DA' ||
            op === 'RL' || op === 'RLC' || op === 'RR' || op === 'RRC' || op === 'SWAP' || op === 'MOVC' || op === 'MOVX' || op === 'XCHD') return 1;
        if (op === 'LJMP' || op === 'LCALL' || op === 'CJNE' || op === 'JB' || op === 'JNB' || op === 'JBC') return 3;
        if (op === 'SJMP' || op === 'AJMP' || op === 'ACALL' || op === 'JZ' || op === 'JNZ' || op === 'JC' || op === 'JNC' || op === 'PUSH' || op === 'POP') return 2;
        if (op === 'JMP') return 1;
        if (op === 'MOV') {
            if (ops[0] && ops[1] && (/^C$/i.test(ops[0].trim()) || /^C$/i.test(ops[1].trim()))) return 2;
            if (ops[0] && ops[0].trim().toUpperCase() === 'DPTR') return 3;
            if (ops[0] && ops[1] && ops[1].trim().startsWith('#') && !/^R[0-7]$|^A$|^@R[01]$/i.test(ops[0].trim())) return 3;
            if (ops[0] && ops[1] && !/^R[0-7]$|^A$|^@R[01]$/i.test(ops[0].trim()) && !/^R[0-7]$|^A$|^@R[01]$/i.test(ops[1].trim())) return 3;
            if (ops[0] && ops[1] && (/^A$/i.test(ops[0].trim()) && /^R[0-7]$|^@R[01]$/i.test(ops[1].trim()))) return 1;
            if (ops[0] && ops[1] && (/^R[0-7]$|^@R[01]$/i.test(ops[0].trim()) && /^A$/i.test(ops[1].trim()))) return 1;
            return 2;
        }
        if (op === 'DJNZ') return (ops[0] && /^R[0-7]$/i.test(ops[0].trim())) ? 2 : 3;
        if (op === 'INC' || op === 'DEC' || op === 'CLR' || op === 'CPL' || op === 'SETB') {
            if (ops[0] && /^A$|^C$|^DPTR$|^R[0-7]$|^@R[01]$/i.test(ops[0].trim())) return 1;
            return 2;
        }
        if (op === 'ADD' || op === 'ADDC' || op === 'SUBB' || op === 'XCH') {
            return (ops[1] && /^R[0-7]$|^@R[01]$/i.test(ops[1].trim())) ? 1 : 2;
        }
        if (op === 'ANL' || op === 'ORL' || op === 'XRL') {
            if (ops[0] && /^A$/i.test(ops[0].trim()) && ops[1] && /^R[0-7]$|^@R[01]$/i.test(ops[1].trim())) return 1;
            if (ops[0] && !/^A$|^C$/i.test(ops[0].trim()) && ops[1] && ops[1].trim().startsWith('#')) return 3;
            return 2;
        }
        return 2;
    }

    function hasValidOperandForm(op, args, symbols) {
        var operands = args.map(function (arg) { return classifyOperand(arg, symbols); });
        var dest = operands[0] && operands[0].kind;
        var src = operands[1] && operands[1].kind;
        var accumulatorSources = ['A', 'DIRECT', 'RN', 'AT_RI', 'IMM'];
        switch (op) {
            case 'MOV':
                if (dest === 'C') return !!parseBitSpec(args[1], symbols);
                if (src === 'C') return !!parseBitSpec(args[0], symbols);
                if (dest === 'DPTR') return src === 'IMM';
                if (dest === 'A') return accumulatorSources.indexOf(src) !== -1;
                if (dest === 'DIRECT') return accumulatorSources.indexOf(src) !== -1;
                if (dest === 'RN' || dest === 'AT_RI') return ['A', 'DIRECT', 'IMM'].indexOf(src) !== -1;
                return false;
            case 'MOVC':
                return dest === 'A' && (src === 'AT_A_DPTR' || src === 'AT_A_PC');
            case 'MOVX':
                return (dest === 'A' && (src === 'AT_DPTR' || src === 'AT_RI')) ||
                    (src === 'A' && (dest === 'AT_DPTR' || dest === 'AT_RI'));
            case 'JMP':
                return dest === 'AT_A_DPTR';
            case 'XCH':
                return dest === 'A' && ['RN', 'DIRECT', 'AT_RI'].indexOf(src) !== -1;
            case 'XCHD':
                return dest === 'A' && src === 'AT_RI';
            case 'ADD':
            case 'ADDC':
            case 'SUBB':
                return dest === 'A' && accumulatorSources.indexOf(src) !== -1;
            case 'ANL':
            case 'ORL':
            case 'XRL':
                if (dest === 'A') return accumulatorSources.indexOf(src) !== -1;
                if (dest === 'DIRECT') return src === 'A' || src === 'IMM';
                return op !== 'XRL' && dest === 'C' && !!parseBitSpec(args[1], symbols);
            case 'DEC':
                return ['A', 'DIRECT', 'RN', 'AT_RI'].indexOf(dest) !== -1;
            case 'RL': case 'RLC': case 'RR': case 'RRC': case 'SWAP': case 'DA':
                return dest === 'A';
            case 'PUSH':
            case 'POP':
                return dest === 'DIRECT';
            case 'DJNZ':
                return dest === 'RN' || dest === 'DIRECT';
            case 'CJNE':
                return (dest === 'A' && (src === 'DIRECT' || src === 'IMM')) ||
                    ((dest === 'RN' || dest === 'AT_RI') && src === 'IMM');
            default:
                return true;
        }
    }

    function isReservedSymbol(name) {
        return VALID_OPCODES.has(name) || classifyOperand(name, null).kind !== 'SYMBOL' ||
            Object.prototype.hasOwnProperty.call(NAMED_BITS, name);
    }

    function assembleAndLint(source) {
        var lines = source.split('\n');
        var diagnostics = [];
        var labels = {};
        var symbols = {};
        var parsedLines = [];
        var loc = 0x0000;
        var hitEnd = false;

        for (var i = 0; i < lines.length; i++) {
            var lineNum = i + 1;
            var rawLine = lines[i];
            var noComment = rawLine.split(';')[0].trim();
            if (!noComment) continue;
            if (hitEnd) {
                diagnostics.push({ line: lineNum, severity: 'warning', msg: 'Code after END is ignored.' });
                continue;
            }

            var equMatch = noComment.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+EQU(?:\s+(.+))?$/i);
            if (equMatch) {
                var symName = equMatch[1].toUpperCase();
                var symValue = equMatch[2] ? equMatch[2].trim() : '';
                var symVal = parseNumber(symValue, symbols);
                if (isReservedSymbol(symName)) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: 'Reserved name "' + symName + '" cannot be defined as a symbol.' });
                } else if (Object.prototype.hasOwnProperty.call(symbols, symName) || Object.prototype.hasOwnProperty.call(labels, symName)) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: 'Duplicate symbol "' + symName + '".' });
                } else if (symVal === null) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: symValue ? 'Invalid numeric value in EQU directive: ' + symValue : 'EQU requires a numeric value.' });
                } else {
                    symbols[symName] = symVal;
                }
                continue;
            }

            var rest = noComment;
            var labelMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/);
            if (labelMatch) {
                var lbl = labelMatch[1].toUpperCase();
                if (isReservedSymbol(lbl)) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: 'Reserved name "' + lbl + '" cannot be used as a label.' });
                } else if (Object.prototype.hasOwnProperty.call(labels, lbl)) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: 'Duplicate label "' + lbl + '".' });
                } else if (Object.prototype.hasOwnProperty.call(symbols, lbl)) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: 'Duplicate symbol "' + lbl + '".' });
                } else {
                    labels[lbl] = loc;
                }
                rest = labelMatch[2].trim();
                if (!rest) continue;
            }

            var parts = rest.match(/^([A-Za-z]+)(?:\s+(.*))?$/);
            if (!parts) {
                diagnostics.push({ line: lineNum, severity: 'error', msg: 'Syntax error: cannot parse "' + rest + '".' });
                continue;
            }

            var op = parts[1].toUpperCase();
            var argStr = (parts[2] || '').trim();
            var ops = argStr ? argStr.split(',').map(function (s) { return s.trim(); }) : [];

            if (!VALID_OPCODES.has(op)) {
                diagnostics.push({ line: lineNum, severity: 'error', msg: 'Unknown 8051 instruction or directive "' + op + '".' });
                continue;
            }

            if (op === 'ORG') {
                var orgVal = parseNumber(ops[0], symbols);
                if (ops.length !== 1 || orgVal === null || orgVal < 0 || orgVal > 0xFFFF) {
                    diagnostics.push({ line: lineNum, severity: 'error', msg: 'ORG requires a valid 16-bit address (0000H–FFFFH).' });
                } else {
                    loc = orgVal;
                }
                continue;
            }

            if (op === 'END') {
                if (ops.length) diagnostics.push({ line: lineNum, severity: 'error', msg: 'END does not accept operands.' });
                hitEnd = true;
                continue;
            }

            if (op === 'DB') {
                var dbBytes = [];
                if (!ops.length) diagnostics.push({ line: lineNum, severity: 'error', msg: 'DB requires at least one byte.' });
                ops.forEach(function (item) {
                    var v = parseNumber(item, symbols);
                    if (v === null || v < 0 || v > 255) {
                        diagnostics.push({ line: lineNum, severity: 'error', msg: 'DB byte out of range (0–255): ' + item });
                    } else {
                        dbBytes.push(v & 0xFF);
                    }
                });
                parsedLines.push({ line: lineNum, addr: loc, op: 'DB', ops: ops, size: dbBytes.length, bytes: dbBytes, source: rawLine.trim() });
                loc += dbBytes.length;
                continue;
            }

            var size = estimateInstructionSize(op, ops);
            parsedLines.push({ line: lineNum, addr: loc, op: op, ops: ops, size: size, bytes: [], source: rawLine.trim() });
            loc += size;
        }

        var instructions = [];
        var addrToInst = {};
        var lineToAddr = {};
        var totalBytes = 0;
        var romOwners = new Int32Array(65536);
        cpu.rom.fill(0);

        function writeCodeBytes(inst) {
            var overlap = -1;
            if (inst.bytes.length && inst.addr + inst.bytes.length > 0x10000) {
                diagnostics.push({ line: inst.line, severity: 'error', msg: 'Code exceeds the 16-bit ROM address space (0000H–FFFFH).' });
            }
            for (var index = 0; index < inst.bytes.length; index++) {
                var address = inst.addr + index;
                if (address > 0xFFFF) break;
                if (romOwners[address]) {
                    if (overlap === -1) overlap = address;
                } else {
                    romOwners[address] = inst.line;
                    cpu.rom[address] = inst.bytes[index];
                }
            }
            if (overlap !== -1) {
                diagnostics.push({ line: inst.line, severity: 'error', msg: 'Code address ' + hex4(overlap) + 'H overlaps line ' + romOwners[overlap] + '.' });
            }
        }

        for (var j = 0; j < parsedLines.length; j++) {
            var inst = parsedLines[j];
            var ln = inst.line;
            var op2 = inst.op;
            var args = inst.ops;

            if (op2 === 'DB') {
                writeCodeBytes(inst);
                totalBytes += inst.bytes.length;
                instructions.push(inst);
                lineToAddr[ln] = inst.addr;
                continue;
            }

            var expected = getExpectedOperandCount(op2);
            if (expected !== null && args.length !== expected) {
                diagnostics.push({ line: ln, severity: 'error', msg: op2 + ' expects ' + expected + ' operand(s), found ' + args.length + '.' });
            }

            var previousErrors = diagnostics.length;
            args.forEach(function (arg, idx) {
                var isBranchTarget = idx === args.length - 1 &&
                    (REL_JUMP_OPS.has(op2) || op2 === 'LJMP' || op2 === 'AJMP' || op2 === 'LCALL' || op2 === 'ACALL');
                var first = args[0] ? args[0].toUpperCase() : '';
                var second = args[1] ? args[1].toUpperCase() : '';
                var isBitOperand = (idx === 0 && (op2 === 'SETB' || op2 === 'JB' || op2 === 'JNB' || op2 === 'JBC' ||
                    ((op2 === 'CLR' || op2 === 'CPL') && first !== 'A'))) ||
                    (op2 === 'MOV' && ((idx === 1 && first === 'C') || (idx === 0 && second === 'C'))) ||
                    ((op2 === 'ANL' || op2 === 'ORL') && idx === 1 && first === 'C');
                if (isBitOperand) {
                    var bit = parseBitSpec(arg, symbols);
                    if (!bit) {
                        diagnostics.push({ line: ln, severity: 'error', msg: 'Invalid bit address "' + arg + '". Use C, CY, P1.0, 20H.0–2FH.7, or bit-addressable SFR.' });
                    } else if (bit.negated && !((op2 === 'ANL' || op2 === 'ORL') && idx === 1 && first === 'C')) {
                        diagnostics.push({ line: ln, severity: 'error', msg: 'Complemented bit operands are only valid with ANL C or ORL C.' });
                    }
                    return;
                }
                var cl = classifyOperand(arg, symbols);
                if (cl.kind === 'BAD_REG') {
                    diagnostics.push({ line: ln, severity: 'error', msg: 'Invalid register "' + cl.raw + '". Valid working registers are R0–R7.' });
                } else if (cl.kind === 'BAD_INDIRECT') {
                    diagnostics.push({ line: ln, severity: 'error', msg: 'Invalid indirect register "' + cl.raw + '". Only @R0 and @R1 are allowed.' });
                } else if (cl.kind === 'IMM') {
                    if (cl.val === null) {
                        diagnostics.push({ line: ln, severity: 'error', msg: 'Invalid immediate value "' + cl.raw + '".' });
                    } else if (op2 === 'MOV' && idx === 1 && args[0].toUpperCase() === 'DPTR') {
                        if (cl.val < 0 || cl.val > 0xFFFF) {
                            diagnostics.push({ line: ln, severity: 'error', msg: '16-bit immediate out of range (0–65535): ' + cl.raw });
                        }
                    } else if (cl.val < 0 || cl.val > 0xFF) {
                        diagnostics.push({ line: ln, severity: 'error', msg: '8-bit immediate out of range (0–255): ' + cl.raw });
                    }
                } else if (cl.kind === 'DIRECT' && (cl.addr < 0 || cl.addr > 0xFF)) {
                    if (!isBranchTarget) {
                        diagnostics.push({ line: ln, severity: 'error', msg: 'Direct address out of range (00H–FFH): ' + cl.raw });
                    }
                } else if (cl.kind === 'SYMBOL' && !isBranchTarget) {
                    diagnostics.push({ line: ln, severity: 'error', msg: 'Unrecognized operand "' + cl.raw + '". Use a valid register, address, or EQU symbol.' });
                }
            });

            if (args.length === expected && diagnostics.length === previousErrors &&
                !hasValidOperandForm(op2, args, symbols)) {
                diagnostics.push({ line: ln, severity: 'error', msg: 'Invalid operands for ' + op2 + ': ' + args.join(', ') + (op2 === 'JMP' ? '. Use JMP @A+DPTR.' : '. See the ISA Guide for valid forms.') });
            }

            if (REL_JUMP_OPS.has(op2) || op2 === 'LJMP' || op2 === 'AJMP' || op2 === 'LCALL' || op2 === 'ACALL') {
                var targetToken = args[args.length - 1];
                if (targetToken) {
                    var targetAddr = resolveTargetAddress(targetToken, inst.addr, labels, symbols);
                    if (targetAddr === null) {
                        diagnostics.push({ line: ln, severity: 'error', msg: 'Undefined jump/call label "' + targetToken + '".' });
                    } else if (targetAddr < 0 || targetAddr > 0xFFFF) {
                        diagnostics.push({ line: ln, severity: 'error', msg: 'Jump/call target "' + targetToken + '" is outside the 16-bit code address space.' });
                    } else if (REL_JUMP_OPS.has(op2)) {
                        var nextAddr = (inst.addr + inst.size) & 0xFFFF;
                        var offset = ((targetAddr - nextAddr + 0x8000) & 0xFFFF) - 0x8000;
                        if (offset < -128 || offset > 127) {
                            diagnostics.push({ line: ln, severity: 'error', msg: 'Relative jump target "' + targetToken + '" out of range (' + offset + ' bytes; limit is -128..+127).' });
                        }
                    } else if ((op2 === 'AJMP' || op2 === 'ACALL') &&
                        (targetAddr & 0xF800) !== (((inst.addr + inst.size) & 0xFFFF) & 0xF800)) {
                        diagnostics.push({ line: ln, severity: 'error', msg: op2 + ' target "' + targetToken + '" must be in the same 2KB page as the next instruction.' });
                    }
                }
            }

            var opByte = opcodeSignatureByte(op2);
            inst.bytes = [opByte];
            for (var k = 1; k < inst.size; k++) {
                inst.bytes.push((inst.addr + k * 17 + opByte) & 0xFF);
            }
            writeCodeBytes(inst);

            totalBytes += inst.size;
            instructions.push(inst);
            addrToInst[inst.addr] = inst;
            lineToAddr[ln] = inst.addr;
        }

        if (!hitEnd && lines.some(function (l) { return l.split(';')[0].trim().length > 0; })) {
            diagnostics.push({ line: lines.length, severity: 'warning', msg: 'Missing END directive at end of program.' });
        }

        return {
            instructions: instructions,
            addrToInst: addrToInst,
            lineToAddr: lineToAddr,
            labels: labels,
            symbols: symbols,
            diagnostics: diagnostics,
            totalBytes: totalBytes
        };
    }

    function getExpectedOperandCount(op) {
        if (op === 'NOP' || op === 'RET' || op === 'RETI') return 0;
        if (op === 'INC' || op === 'DEC' || op === 'CLR' || op === 'CPL' || op === 'SETB' ||
            op === 'RL' || op === 'RLC' || op === 'RR' || op === 'RRC' || op === 'SWAP' ||
            op === 'DA' || op === 'MUL' || op === 'DIV' || op === 'PUSH' || op === 'POP' ||
            op === 'SJMP' || op === 'LJMP' || op === 'AJMP' || op === 'JMP' ||
            op === 'JZ' || op === 'JNZ' || op === 'JC' || op === 'JNC' ||
            op === 'ACALL' || op === 'LCALL') return 1;
        if (op === 'MOV' || op === 'MOVC' || op === 'MOVX' || op === 'XCH' || op === 'XCHD' ||
            op === 'ADD' || op === 'ADDC' || op === 'SUBB' || op === 'ANL' || op === 'ORL' || op === 'XRL' ||
            op === 'DJNZ' || op === 'JB' || op === 'JNB' || op === 'JBC') return 2;
        if (op === 'CJNE') return 3;
        return null;
    }

    function opcodeSignatureByte(op) {
        var map = {
            NOP: 0x00, AJMP: 0x01, LJMP: 0x02, RR: 0x03, INC: 0x04, JBC: 0x10, ACALL: 0x11,
            LCALL: 0x12, RRC: 0x13, DEC: 0x14, JB: 0x20, RET: 0x22, RL: 0x23, ADD: 0x24,
            JNB: 0x30, RETI: 0x32, RLC: 0x33, ADDC: 0x34, JC: 0x40, ORL: 0x42, JNC: 0x50,
            ANL: 0x52, JZ: 0x60, XRL: 0x62, JNZ: 0x70, JMP: 0x73, MOV: 0x74, SJMP: 0x80,
            DIV: 0x84, MOVC: 0x93, SUBB: 0x94, MUL: 0xA4, CPL: 0xB2, CJNE: 0xB4, PUSH: 0xC0,
            CLR: 0xC2, SWAP: 0xC4, XCH: 0xC5, POP: 0xD0, SETB: 0xD2, DA: 0xD4, DJNZ: 0xD5,
            XCHD: 0xD6, MOVX: 0xE0
        };
        return map[op] !== undefined ? map[op] : 0x00;
    }

    function resolveTargetAddress(token, currentAddr, labels, symbols) {
        var u = token.trim().toUpperCase();
        if (u === '$') return currentAddr;
        if (labels[u] !== undefined) return labels[u];
        return parseNumber(u, symbols);
    }

    // --------------------------------------------------------------------
    // 9. 8051 CPU EXECUTION ENGINE
    // --------------------------------------------------------------------
    function readOperandValue(opStr, symbols) {
        var cl = classifyOperand(opStr, symbols);
        if (cl.kind === 'A') return cpu.sfr[0xE0];
        if (cl.kind === 'RN') return readReg(cl.reg);
        if (cl.kind === 'AT_RI') return cpu.ram[readReg(cl.reg) & 0x7F];
        if (cl.kind === 'DIRECT') return readDirect(cl.addr);
        if (cl.kind === 'IMM') return cl.val & 0xFF;
        return 0;
    }

    function writeOperandValue(opStr, val, symbols) {
        var cl = classifyOperand(opStr, symbols);
        var v = val & 0xFF;
        if (cl.kind === 'A') {
            writeDirect(0xE0, v);
        } else if (cl.kind === 'RN') {
            writeReg(cl.reg, v);
        } else if (cl.kind === 'AT_RI') {
            var ptr = readReg(cl.reg) & 0x7F;
            if (cpu.ram[ptr] !== v) {
                cpu.ram[ptr] = v;
                cpu.lastChanged.ram[ptr] = true;
            }
        } else if (cl.kind === 'DIRECT') {
            writeDirect(cl.addr, v);
        }
    }

    function stepInstruction() {
        var hasErrors = cpu.assembled.diagnostics.some(function (d) { return d.severity === 'error'; });
        if (hasErrors) {
            stopExecution();
            showToast('Fix linter errors before running.');
            return false;
        }

        var inst = cpu.assembled.addrToInst[cpu.pc];
        if (!inst) {
            stopExecution();
            showToast('Program reached end of ROM.');
            return false;
        }

        var stepSnapshot = captureStepSnapshot(inst);
        cpu.lastChanged = { regs: {}, ram: {}, sfr: {} };
        var syms = cpu.assembled.symbols;
        var lbls = cpu.assembled.labels;
        var op = inst.op;
        var args = inst.ops;
        var nextPC = (inst.addr + inst.size) & 0xFFFF;
        var cyclesUsed = 1;

        var a, b, v, res, cIn, sum, diff, bitSpec, target, sp, lo, hi;

        switch (op) {
            case 'NOP':
                break;

            case 'MOV':
                if (args[0].toUpperCase() === 'DPTR') {
                    setDPTR(parseNumber(args[1].slice(1), syms));
                    cyclesUsed = 2;
                } else if (args[0].toUpperCase() === 'C') {
                    bitSpec = parseBitSpec(args[1], syms);
                    if (bitSpec) setFlag(7, readBit(bitSpec));
                } else if (args[1].toUpperCase() === 'C') {
                    bitSpec = parseBitSpec(args[0], syms);
                    if (bitSpec) writeBit(bitSpec, getFlag(7));
                    cyclesUsed = 2;
                } else {
                    writeOperandValue(args[0], readOperandValue(args[1], syms), syms);
                }
                break;

            case 'MOVC':
                a = cpu.sfr[0xE0];
                if (args[1].toUpperCase() === '@A+DPTR') {
                    writeDirect(0xE0, cpu.rom[(a + getDPTR()) & 0xFFFF]);
                } else {
                    writeDirect(0xE0, cpu.rom[(a + nextPC) & 0xFFFF]);
                }
                cyclesUsed = 2;
                break;

            case 'MOVX':
                if (args[0].toUpperCase() === 'A') {
                    if (args[1].toUpperCase() === '@DPTR') writeDirect(0xE0, cpu.xram[getDPTR()]);
                    else writeDirect(0xE0, cpu.xram[readReg(parseInt(args[1][2], 10))]);
                } else {
                    if (args[0].toUpperCase() === '@DPTR') cpu.xram[getDPTR()] = cpu.sfr[0xE0];
                    else cpu.xram[readReg(parseInt(args[0][2], 10))] = cpu.sfr[0xE0];
                }
                cyclesUsed = 2;
                break;

            case 'PUSH':
                sp = (cpu.sfr[0x81] + 1) & 0xFF;
                writeDirect(0x81, sp);
                v = readOperandValue(args[0], syms);
                writeDirect(sp & 0x7F, v);
                cyclesUsed = 2;
                break;

            case 'POP':
                sp = cpu.sfr[0x81];
                v = readDirect(sp & 0x7F);
                writeOperandValue(args[0], v, syms);
                writeDirect(0x81, (sp - 1) & 0xFF);
                cyclesUsed = 2;
                break;

            case 'XCH':
                a = cpu.sfr[0xE0];
                v = readOperandValue(args[1], syms);
                writeDirect(0xE0, v);
                writeOperandValue(args[1], a, syms);
                break;

            case 'XCHD':
                a = cpu.sfr[0xE0];
                v = readOperandValue(args[1], syms);
                writeDirect(0xE0, (a & 0xF0) | (v & 0x0F));
                writeOperandValue(args[1], (v & 0xF0) | (a & 0x0F));
                break;

            case 'ADD':
            case 'ADDC':
                a = cpu.sfr[0xE0];
                v = readOperandValue(args[1], syms);
                cIn = (op === 'ADDC') ? getFlag(7) : 0;
                sum = a + v + cIn;
                res = sum & 0xFF;
                setFlag(7, sum > 0xFF ? 1 : 0);
                setFlag(6, ((a & 0x0F) + (v & 0x0F) + cIn) > 0x0F ? 1 : 0);
                setFlag(2, (((~(a ^ v)) & (a ^ res)) & 0x80) ? 1 : 0);
                writeDirect(0xE0, res);
                break;

            case 'SUBB':
                a = cpu.sfr[0xE0];
                v = readOperandValue(args[1], syms);
                cIn = getFlag(7);
                diff = a - v - cIn;
                res = diff & 0xFF;
                setFlag(7, diff < 0 ? 1 : 0);
                setFlag(6, ((a & 0x0F) - (v & 0x0F) - cIn) < 0 ? 1 : 0);
                setFlag(2, (((a ^ v) & (a ^ res)) & 0x80) ? 1 : 0);
                writeDirect(0xE0, res);
                break;

            case 'INC':
                if (args[0].toUpperCase() === 'DPTR') {
                    setDPTR(getDPTR() + 1);
                    cyclesUsed = 2;
                } else {
                    writeOperandValue(args[0], (readOperandValue(args[0], syms) + 1) & 0xFF, syms);
                }
                break;

            case 'DEC':
                writeOperandValue(args[0], (readOperandValue(args[0], syms) - 1) & 0xFF, syms);
                break;

            case 'MUL':
                a = cpu.sfr[0xE0];
                b = cpu.sfr[0xF0];
                res = a * b;
                writeDirect(0xE0, res & 0xFF);
                writeDirect(0xF0, (res >> 8) & 0xFF);
                setFlag(7, 0);
                setFlag(2, res > 0xFF ? 1 : 0);
                cyclesUsed = 4;
                break;

            case 'DIV':
                a = cpu.sfr[0xE0];
                b = cpu.sfr[0xF0];
                setFlag(7, 0);
                if (b === 0) {
                    setFlag(2, 1);
                } else {
                    writeDirect(0xE0, Math.floor(a / b));
                    writeDirect(0xF0, a % b);
                    setFlag(2, 0);
                }
                cyclesUsed = 4;
                break;

            case 'DA':
                a = cpu.sfr[0xE0];
                var carry = getFlag(7);
                if ((a & 0x0F) > 9 || getFlag(6)) {
                    a += 0x06;
                    if (a > 0xFF) carry = 1;
                }
                if (((a & 0xF0) >> 4) > 9 || carry) {
                    a += 0x60;
                    if (a > 0xFF) carry = 1;
                }
                setFlag(7, carry);
                writeDirect(0xE0, a & 0xFF);
                break;

            case 'ANL':
                if (args[0].toUpperCase() === 'C') {
                    bitSpec = parseBitSpec(args[1], syms);
                    if (bitSpec) setFlag(7, getFlag(7) & readBit(bitSpec));
                    cyclesUsed = 2;
                } else {
                    writeOperandValue(args[0], readOperandValue(args[0], syms) & readOperandValue(args[1], syms), syms);
                }
                break;

            case 'ORL':
                if (args[0].toUpperCase() === 'C') {
                    bitSpec = parseBitSpec(args[1], syms);
                    if (bitSpec) setFlag(7, getFlag(7) | readBit(bitSpec));
                    cyclesUsed = 2;
                } else {
                    writeOperandValue(args[0], readOperandValue(args[0], syms) | readOperandValue(args[1], syms), syms);
                }
                break;

            case 'XRL':
                writeOperandValue(args[0], readOperandValue(args[0], syms) ^ readOperandValue(args[1], syms), syms);
                break;

            case 'CLR':
                if (args[0].toUpperCase() === 'A') {
                    writeDirect(0xE0, 0x00);
                } else {
                    bitSpec = parseBitSpec(args[0], syms);
                    if (bitSpec) writeBit(bitSpec, 0);
                }
                break;

            case 'CPL':
                if (args[0].toUpperCase() === 'A') {
                    writeDirect(0xE0, (~cpu.sfr[0xE0]) & 0xFF);
                } else {
                    bitSpec = parseBitSpec(args[0], syms);
                    if (bitSpec) writeBit(bitSpec, readBit(bitSpec) ^ 1);
                }
                break;

            case 'SETB':
                bitSpec = parseBitSpec(args[0], syms);
                if (bitSpec) writeBit(bitSpec, 1);
                break;

            case 'RL':
                a = cpu.sfr[0xE0];
                writeDirect(0xE0, ((a << 1) | (a >> 7)) & 0xFF);
                break;

            case 'RLC':
                a = cpu.sfr[0xE0];
                cIn = getFlag(7);
                setFlag(7, (a >> 7) & 1);
                writeDirect(0xE0, ((a << 1) | cIn) & 0xFF);
                break;

            case 'RR':
                a = cpu.sfr[0xE0];
                writeDirect(0xE0, ((a >> 1) | (a << 7)) & 0xFF);
                break;

            case 'RRC':
                a = cpu.sfr[0xE0];
                cIn = getFlag(7);
                setFlag(7, a & 1);
                writeDirect(0xE0, ((a >> 1) | (cIn << 7)) & 0xFF);
                break;

            case 'SWAP':
                a = cpu.sfr[0xE0];
                writeDirect(0xE0, ((a & 0x0F) << 4) | ((a & 0xF0) >> 4));
                break;

            case 'SJMP':
            case 'LJMP':
            case 'AJMP':
                target = resolveTargetAddress(args[0], inst.addr, lbls, syms);
                if (target !== null) nextPC = target;
                cyclesUsed = 2;
                break;

            case 'JMP':
                nextPC = (cpu.sfr[0xE0] + getDPTR()) & 0xFFFF;
                cyclesUsed = 2;
                break;

            case 'JZ':
                if (cpu.sfr[0xE0] === 0) nextPC = resolveTargetAddress(args[0], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'JNZ':
                if (cpu.sfr[0xE0] !== 0) nextPC = resolveTargetAddress(args[0], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'JC':
                if (getFlag(7) === 1) nextPC = resolveTargetAddress(args[0], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'JNC':
                if (getFlag(7) === 0) nextPC = resolveTargetAddress(args[0], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'JB':
            case 'JNB':
            case 'JBC':
                bitSpec = parseBitSpec(args[0], syms);
                if (bitSpec) {
                    var bv = readBit(bitSpec);
                    if ((op === 'JB' && bv === 1) || (op === 'JNB' && bv === 0) || (op === 'JBC' && bv === 1)) {
                        if (op === 'JBC') writeBit(bitSpec, 0);
                        nextPC = resolveTargetAddress(args[1], inst.addr, lbls, syms);
                    }
                }
                cyclesUsed = 2;
                break;

            case 'CJNE':
                var v1 = readOperandValue(args[0], syms);
                var v2 = readOperandValue(args[1], syms);
                setFlag(7, v1 < v2 ? 1 : 0);
                if (v1 !== v2) nextPC = resolveTargetAddress(args[2], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'DJNZ':
                v = (readOperandValue(args[0], syms) - 1) & 0xFF;
                writeOperandValue(args[0], v, syms);
                if (v !== 0) nextPC = resolveTargetAddress(args[1], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'ACALL':
            case 'LCALL':
                sp = (cpu.sfr[0x81] + 1) & 0xFF;
                writeDirect(sp & 0x7F, nextPC & 0xFF);
                sp = (sp + 1) & 0xFF;
                writeDirect(sp & 0x7F, (nextPC >> 8) & 0xFF);
                writeDirect(0x81, sp);
                nextPC = resolveTargetAddress(args[0], inst.addr, lbls, syms);
                cyclesUsed = 2;
                break;

            case 'RET':
            case 'RETI':
                sp = cpu.sfr[0x81];
                hi = readDirect(sp & 0x7F);
                sp = (sp - 1) & 0xFF;
                lo = readDirect(sp & 0x7F);
                sp = (sp - 1) & 0xFF;
                writeDirect(0x81, sp);
                nextPC = ((hi << 8) | lo) & 0xFFFF;
                cyclesUsed = 2;
                break;
        }

        if (cpu.pc !== nextPC) {
            cpu.pc = nextPC;
            cpu.lastChanged.regs.PC = true;
        }
        cpu.cycles += cyclesUsed;
        stepHistory.push(stepSnapshot);
        if (stepHistory.length > MAX_STEP_HISTORY) stepHistory.shift();
        updateStepBackButton();
        renderAll();
        scrollToActiveLine();
        return true;
    }

    function updateStepBackButton() {
        var button = document.getElementById('btn-step-back');
        if (button) button.disabled = stepHistory.length === 0;
    }

    function stepBackward() {
        stopExecution();
        if (stepHistory.length === 0) return false;

        var snapshot = stepHistory.pop();
        cpu.ram.set(snapshot.ram);
        cpu.sfr.set(snapshot.sfr);
        if (snapshot.xramIndex !== -1) cpu.xram[snapshot.xramIndex] = snapshot.xramValue;
        cpu.pc = snapshot.pc;
        cpu.cycles = snapshot.cycles;
        cpu.lastChanged = snapshot.lastChanged;
        updateStepBackButton();
        renderAll();
        scrollToActiveLine();
        return true;
    }

    function startExecution() {
        var hasErrors = cpu.assembled.diagnostics.some(function (d) { return d.severity === 'error'; });
        if (hasErrors) {
            showToast('Fix linter errors before running.');
            return;
        }
        cpu.running = true;
        updateRunButtonUI();
        var interval = Math.max(10, Math.round(1000 / cpu.speedHz));
        cpu.timerId = setInterval(function () {
            if (!stepInstruction()) stopExecution();
        }, interval);
    }

    function stopExecution() {
        cpu.running = false;
        if (cpu.timerId !== null) {
            clearInterval(cpu.timerId);
            cpu.timerId = null;
        }
        updateRunButtonUI();
    }

    function updateRunButtonUI() {
        var playIcon = document.getElementById('icon-run-play');
        var pauseIcon = document.getElementById('icon-run-pause');
        var lbl = document.getElementById('run-btn-label');
        var btn = document.getElementById('btn-run');
        if (cpu.running) {
            playIcon.classList.add('hidden');
            pauseIcon.classList.remove('hidden');
            lbl.textContent = 'Pause';
            btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
            btn.classList.add('bg-amber-600', 'hover:bg-amber-500');
        } else {
            playIcon.classList.remove('hidden');
            pauseIcon.classList.add('hidden');
            lbl.textContent = 'Run';
            btn.classList.remove('bg-amber-600', 'hover:bg-amber-500');
            btn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
        }
    }

    // --------------------------------------------------------------------
    // 10. UI RENDERING FUNCTIONS
    // --------------------------------------------------------------------
    function renderAll() {
        renderEditorAndHighlight();
        renderLinterPanel();
        renderCoreRegisters();
        renderPSWFlags();
        renderWorkingRegisters();
        renderPorts();
        renderRAMGrid();
        renderSFRGrid();
        renderROMTable();
        document.getElementById('stat-cycles').textContent = String(cpu.cycles);
        document.getElementById('stat-bytes').textContent = cpu.assembled.totalBytes + ' B';
        document.getElementById('ide-inst-count').textContent = String(cpu.assembled.instructions.length);
        document.getElementById('ide-pc-val').textContent = hex4(cpu.pc) + 'H';
    }

    function updateCursorPos() {
        var ta = document.getElementById('code-textarea');
        var pos = ta.selectionStart || 0;
        var before = ta.value.slice(0, pos);
        var lines = before.split('\n');
        cpu.cursorLine = lines.length;
        cpu.cursorCol = lines[lines.length - 1].length + 1;
        document.getElementById('ide-cursor-pos').textContent = 'Ln ' + cpu.cursorLine + ', Col ' + cpu.cursorCol;
        renderEditorLineBackgrounds();
    }

    function renderEditorAndHighlight() {
        var ta = document.getElementById('code-textarea');
        var pre = document.getElementById('code-highlight');
        var gutter = document.getElementById('editor-gutter');
        var lines = ta.value.split('\n');
        var lineCount = Math.max(lines.length, 1);

        // Auto-size textarea & highlight height so single outer container handles scrolling
        var targetHeight = (lineCount * 24) + 28;
        ta.style.height = targetHeight + 'px';
        pre.style.minHeight = targetHeight + 'px';

        var activeInst = cpu.assembled.addrToInst[cpu.pc];
        var activeLine = activeInst ? activeInst.line : -1;

        var diagByLine = {};
        var errorsByLine = {};
        cpu.assembled.diagnostics.forEach(function (d) {
            if (!diagByLine[d.line] || d.severity === 'error') {
                diagByLine[d.line] = d.severity;
            }
            if (d.severity === 'error') {
                if (!errorsByLine[d.line]) errorsByLine[d.line] = [];
                errorsByLine[d.line].push(d.msg);
            }
        });

        var maxColumns = 0;
        pre.innerHTML = lines.map(function (line, index) {
            var messages = errorsByLine[index + 1];
            var suffix = messages ? '  × ' + messages.join(' | ') : '';
            var columns = 0;
            (line + suffix).split('').forEach(function (character) {
                columns += character === '\t' ? 4 - (columns % 4) : 1;
            });
            maxColumns = Math.max(maxColumns, columns);
            return highlightLine(line) + (suffix ? '<span class="text-rose-400">' + escapeHTML(suffix) + '</span>' : '');
        }).join('\n') + '\n';
        document.getElementById('editor-stage').style.minWidth = Object.keys(errorsByLine).length
            ? 'calc(' + maxColumns + 'ch + 32px)' : '';

        var gutterFrag = document.createDocumentFragment();
        for (var i = 1; i <= lineCount; i++) {
            var gRow = document.createElement('div');
            gRow.className = 'h-[24px] leading-[24px] flex items-center justify-end gap-1';
            if (i === activeLine) {
                gRow.className += ' text-sky-400 font-bold';
                gRow.textContent = '▶ ' + i;
            } else if (diagByLine[i] === 'error') {
                gRow.className += ' text-rose-400 font-bold';
                gRow.textContent = '● ' + i;
            } else if (diagByLine[i] === 'warning') {
                gRow.className += ' text-amber-400';
                gRow.textContent = '▲ ' + i;
            } else if (i === cpu.cursorLine) {
                gRow.className += ' text-slate-300';
                gRow.textContent = String(i);
            } else {
                gRow.textContent = String(i);
            }
            if (errorsByLine[i]) {
                gRow.title = errorsByLine[i].join('\n');
                gRow.setAttribute('aria-label', 'Line ' + i + ': ' + errorsByLine[i].join(' '));
            }
            gutterFrag.appendChild(gRow);
        }
        gutter.innerHTML = '';
        gutter.appendChild(gutterFrag);

        renderEditorLineBackgrounds();
    }

    function renderEditorLineBackgrounds() {
        var bg = document.getElementById('editor-line-bg');
        var activeInst = cpu.assembled.addrToInst[cpu.pc];
        var activeLine = activeInst ? activeInst.line : -1;

        var diagByLine = {};
        cpu.assembled.diagnostics.forEach(function (d) {
            if (!diagByLine[d.line] || d.severity === 'error') {
                diagByLine[d.line] = d.severity;
            }
        });

        var frag = document.createDocumentFragment();

        function addBand(lineNum, cls) {
            if (lineNum < 1) return;
            var el = document.createElement('div');
            el.style.position = 'absolute';
            el.style.left = '0';
            el.style.right = '0';
            el.style.top = (12 + (lineNum - 1) * 24) + 'px';
            el.style.height = '24px';
            el.className = cls;
            frag.appendChild(el);
        }

        // Subtle cursor line highlight
        if (cpu.cursorLine !== activeLine && !diagByLine[cpu.cursorLine]) {
            addBand(cpu.cursorLine, 'bg-slate-800/35');
        }

        // Error / warning line tints
        Object.keys(diagByLine).forEach(function (lnStr) {
            var ln = parseInt(lnStr, 10);
            if (diagByLine[ln] === 'error') {
                addBand(ln, 'bg-rose-500/15 border-l-2 border-rose-500');
            } else {
                addBand(ln, 'bg-amber-500/12 border-l-2 border-amber-400');
            }
        });

        // Active PC line highlight
        if (activeLine >= 1) {
            addBand(activeLine, 'bg-sky-500/20 border-l-2 border-sky-400');
        }

        bg.innerHTML = '';
        bg.appendChild(frag);
    }

    function scrollToActiveLine() {
        var activeInst = cpu.assembled.addrToInst[cpu.pc];
        if (!activeInst) return;
        var scroller = document.getElementById('editor-scroll-container');
        var y = (activeInst.line - 1) * 24;
        if (y < scroller.scrollTop || y > scroller.scrollTop + scroller.clientHeight - 48) {
            scroller.scrollTop = Math.max(0, y - 72);
        }
    }

    var updateLinterForDiagnostics = function () {};

    function renderLinterPanel() {
        var diags = cpu.assembled.diagnostics;
        var errCount = diags.filter(function (d) { return d.severity === 'error'; }).length;
        var warnCount = diags.filter(function (d) { return d.severity === 'warning'; }).length;
        var badge = document.getElementById('lint-badge');
        var statusPill = document.getElementById('linter-status-pill');
        var preview = document.getElementById('linter-preview');
        var out = document.getElementById('linter-output');

        if (errCount > 0) {
            badge.textContent = '✕ ' + errCount + ' Error' + (errCount === 1 ? '' : 's');
            badge.className = 'px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/15 text-rose-400 border border-rose-500/35';
            statusPill.textContent = '✕ ' + errCount + ' Error' + (errCount === 1 ? '' : 's') + ' · ' + warnCount + ' Warning' + (warnCount === 1 ? '' : 's');
            statusPill.className = 'shrink-0 text-[11px] font-mono font-semibold text-rose-400';
            preview.textContent = '— Ln ' + diags[0].line + ': ' + diags[0].msg;
        } else if (warnCount > 0) {
            badge.textContent = '▲ ' + warnCount + ' Warning' + (warnCount === 1 ? '' : 's');
            badge.className = 'px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-400 border border-amber-500/35';
            statusPill.textContent = '▲ 0 Errors · ' + warnCount + ' Warning' + (warnCount === 1 ? '' : 's');
            statusPill.className = 'shrink-0 text-[11px] font-mono font-semibold text-amber-400';
            preview.textContent = '— Ln ' + diags[0].line + ': ' + diags[0].msg;
        } else {
            badge.textContent = '✓ Ready';
            badge.className = 'px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
            statusPill.textContent = '✓ 0 Errors · 0 Warnings';
            statusPill.className = 'shrink-0 text-[11px] font-mono font-semibold text-emerald-400';
            preview.textContent = '';
        }

        out.innerHTML = '';
        if (diags.length === 0) {
            var ok = document.createElement('div');
            ok.className = 'text-emerald-400/90 px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20';
            ok.textContent = '✓ Assembly syntax and semantics valid. Ready to step or run.';
            out.appendChild(ok);
            updateLinterForDiagnostics(diags);
            return;
        }

        diags.forEach(function (d) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'w-full text-left px-2 py-1 rounded border transition flex items-start gap-2 ' +
                (d.severity === 'error'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20');
            var tag = document.createElement('span');
            tag.className = 'shrink-0 font-bold';
            tag.textContent = 'Ln ' + d.line + ':';
            var msg = document.createElement('span');
            msg.textContent = d.msg;
            btn.appendChild(tag);
            btn.appendChild(msg);
            btn.addEventListener('click', function () {
                focusEditorLine(d.line);
            });
            out.appendChild(btn);
        });
        updateLinterForDiagnostics(diags);
    }

    function focusEditorLine(lineNumber) {
        var ta = document.getElementById('code-textarea');
        var scroller = document.getElementById('editor-scroll-container');
        var lines = ta.value.split('\n');
        var idx = 0;
        for (var i = 0; i < Math.min(lineNumber - 1, lines.length); i++) {
            idx += lines[i].length + 1;
        }
        ta.focus();
        ta.setSelectionRange(idx, idx);
        updateCursorPos();
        scroller.scrollTop = Math.max(0, (lineNumber - 1) * 24 - 60);
    }

    function flashElement(el, cls) {
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
    }

    function renderCoreRegisters() {
        var a = cpu.sfr[0xE0];
        var b = cpu.sfr[0xF0];
        var sp = cpu.sfr[0x81];
        var dptr = getDPTR();

        document.getElementById('val-a-hex').textContent = hex2(a) + 'H';
        document.getElementById('val-a-dec').textContent = String(a);
        document.getElementById('val-a-bin').textContent = bin8(a) + 'b';

        document.getElementById('val-b-hex').textContent = hex2(b) + 'H';
        document.getElementById('val-b-dec').textContent = String(b);
        document.getElementById('val-b-bin').textContent = bin8(b) + 'b';

        document.getElementById('val-pc-hex').textContent = hex4(cpu.pc) + 'H';
        document.getElementById('val-pc-dec').textContent = String(cpu.pc);

        document.getElementById('val-sp-hex').textContent = hex2(sp) + 'H';
        document.getElementById('val-sp-dec').textContent = String(sp);

        document.getElementById('val-dptr-hex').textContent = hex4(dptr) + 'H';
        document.getElementById('val-dptr-dec').textContent = String(dptr);

        if (cpu.lastChanged.regs.A) flashElement(document.getElementById('card-reg-a'), 'reg-updated');
        if (cpu.lastChanged.regs.B) flashElement(document.getElementById('card-reg-b'), 'reg-updated');
        if (cpu.lastChanged.regs.PC) flashElement(document.getElementById('card-reg-pc'), 'reg-updated');
        if (cpu.lastChanged.regs.SP) flashElement(document.getElementById('card-reg-sp'), 'reg-updated');
        if (cpu.lastChanged.regs.DPTR) flashElement(document.getElementById('card-reg-dptr'), 'reg-updated');
    }

    function renderPSWFlags() {
        var psw = cpu.sfr[0xD0];
        document.getElementById('val-psw-hex').textContent = hex2(psw) + 'H';
        var bank = getActiveBank();
        var startAddr = hex2(bank * 8) + 'H';
        var endAddr = hex2(bank * 8 + 7) + 'H';
        document.getElementById('active-bank-label').textContent = 'Bank ' + bank + ' (' + startAddr + '–' + endAddr + ')';
        document.getElementById('bank-bits-label').textContent = '' + ((psw >> 4) & 1) + ((psw >> 3) & 1);

        var grid = document.getElementById('psw-flags-grid');
        grid.innerHTML = '';

        PSW_META.forEach(function (f) {
            var isOn = ((psw >> f.bit) & 1) === 1;
            var wrap = document.createElement('div');
            wrap.className = 'flex flex-col items-center gap-1';

            var topRow = document.createElement('div');
            topRow.className = 'flex items-center gap-0.5 text-[10px] text-slate-400';
            var nameSpan = document.createElement('span');
            nameSpan.textContent = f.name;
            var qBtn = document.createElement('button');
            qBtn.type = 'button';
            qBtn.className = 'arch-help-btn';
            qBtn.setAttribute('data-arch', f.key);
            qBtn.textContent = '?';
            topRow.appendChild(nameSpan);
            topRow.appendChild(qBtn);

            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'w-full py-1.5 rounded-lg border text-xs font-bold transition ' +
                (isOn
                    ? 'bg-sky-500/25 border-sky-400 text-sky-300 shadow-sm shadow-sky-500/20'
                    : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-600');
            btn.textContent = isOn ? '1' : '0';
            btn.title = 'Toggle ' + f.name + ' (PSW.' + f.bit + ')';
            btn.addEventListener('click', function () {
                if (f.bit === 0) {
                    showToast('Parity (P) is hardware-computed from Accumulator A.');
                    return;
                }
                clearStepHistory();
                cpu.sfr[0xD0] ^= (1 << f.bit);
                cpu.selectedBankView = null;
                renderAll();
            });

            var idxSpan = document.createElement('span');
            idxSpan.className = 'text-[9px] text-slate-500';
            idxSpan.textContent = 'b' + f.bit;

            wrap.appendChild(topRow);
            wrap.appendChild(btn);
            wrap.appendChild(idxSpan);
            grid.appendChild(wrap);
        });
    }

    function renderWorkingRegisters() {
        var activeBank = getActiveBank();
        var viewBank = cpu.selectedBankView !== null ? cpu.selectedBankView : activeBank;

        var tabs = document.getElementById('bank-tabs');
        tabs.innerHTML = '';
        for (var b = 0; b < 4; b++) {
            (function (bankIdx) {
                var tb = document.createElement('button');
                tb.type = 'button';
                tb.className = 'px-1.5 py-0.5 rounded border transition ' +
                    (bankIdx === viewBank
                        ? 'bg-sky-600 border-sky-400 text-white font-bold'
                        : (bankIdx === activeBank
                            ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'));
                tb.textContent = 'B' + bankIdx + (bankIdx === activeBank ? '*' : '');
                tb.title = 'View Bank ' + bankIdx + ' (' + hex2(bankIdx * 8) + 'H–' + hex2(bankIdx * 8 + 7) + 'H)';
                tb.addEventListener('click', function () {
                    cpu.selectedBankView = bankIdx;
                    renderWorkingRegisters();
                });
                tabs.appendChild(tb);
            })(b);
        }

        var grid = document.getElementById('working-regs-grid');
        grid.innerHTML = '';
        for (var r = 0; r < 8; r++) {
            var ramAddr = viewBank * 8 + r;
            var val = cpu.ram[ramAddr];
            var card = document.createElement('button');
            card.type = 'button';
            card.className = 'bg-slate-950/90 border border-slate-800 hover:border-sky-500/60 rounded-lg p-1.5 text-left transition';
            if (cpu.lastChanged.ram[ramAddr]) card.classList.add('reg-updated');

            var top = document.createElement('div');
            top.className = 'flex items-center justify-between text-[10px] text-slate-400';
            top.innerHTML = '<span class="font-bold text-sky-400">R' + r + '</span><span>' + hex2(ramAddr) + 'H</span>';

            var bot = document.createElement('div');
            bot.className = 'mt-0.5 flex items-baseline justify-between';
            bot.innerHTML = '<span class="text-xs font-bold text-slate-100">' + hex2(val) + 'H</span><span class="text-[10px] text-slate-500">' + val + '</span>';

            card.appendChild(top);
            card.appendChild(bot);
            (function (addr, el) {
                card.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    openByteEditor('ram', addr, el);
                });
            })(ramAddr, card);
            grid.appendChild(card);
        }
    }

    function renderPorts() {
        var ports = [
            { name: 'P0', addr: 0x80 },
            { name: 'P1', addr: 0x90 },
            { name: 'P2', addr: 0xA0 },
            { name: 'P3', addr: 0xB0 }
        ];
        var container = document.getElementById('ports-container');
        container.innerHTML = '';

        ports.forEach(function (p) {
            var val = cpu.sfr[p.addr];
            var row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 bg-slate-950/90 border border-slate-800 rounded-lg px-2.5 py-1.5';

            var lbl = document.createElement('div');
            lbl.className = 'w-14 shrink-0 text-xs font-bold text-slate-200';
            lbl.textContent = p.name + ' (' + hex2(p.addr) + ')';

            var leds = document.createElement('div');
            leds.className = 'flex items-center gap-1.5';
            for (var bit = 7; bit >= 0; bit--) {
                (function (portAddr, bitIdx) {
                    var isOn = ((val >> bitIdx) & 1) === 1;
                    var pinBtn = document.createElement('button');
                    pinBtn.type = 'button';
                    pinBtn.className = 'w-5 h-5 rounded-full border text-[9px] font-bold flex items-center justify-center transition ' +
                        (isOn
                            ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200 shadow-sm shadow-emerald-500/40'
                            : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-slate-500');
                    pinBtn.textContent = String(bitIdx);
                    pinBtn.title = p.name + '.' + bitIdx + ' = ' + (isOn ? '1 (HIGH)' : '0 (LOW)');
                    pinBtn.addEventListener('click', function () {
                        clearStepHistory();
                        cpu.sfr[portAddr] ^= (1 << bitIdx);
                        cpu.lastChanged.sfr[portAddr] = true;
                        renderAll();
                    });
                    leds.appendChild(pinBtn);
                })(p.addr, bit);
            }

            var hexEl = document.createElement('div');
            hexEl.className = 'w-10 text-right text-xs font-bold text-emerald-400';
            hexEl.textContent = hex2(val) + 'H';

            row.appendChild(lbl);
            row.appendChild(leds);
            row.appendChild(hexEl);
            container.appendChild(row);
        });
    }

    function getRamRegionLabel(addr) {
        if (addr < 0x20) {
            var bank = Math.floor(addr / 8);
            var reg = addr % 8;
            return 'Bank ' + bank + ' · R' + reg;
        }
        if (addr < 0x30) {
            var bitStart = (addr - 0x20) * 8;
            return 'Bit-Addr ' + hex2(bitStart) + '–' + hex2(bitStart + 7);
        }
        return 'Scratchpad / Stack';
    }

    var ramSelection = [];
    var ramDrag = null;
    var suppressRamClick = false;

    function renderRAMGrid() {
        var grid = document.getElementById('ram-grid');
        if (!grid.children.length) {
            var hdr = document.createElement('div');
            hdr.className = 'grid grid-cols-[44px_repeat(16,minmax(0,1fr))] gap-1 text-[10px] text-slate-500 text-center pb-0.5';
            var emptyH = document.createElement('div');
            emptyH.textContent = 'ADDR';
            hdr.appendChild(emptyH);
            for (var c = 0; c < 16; c++) {
                var ch = document.createElement('div');
                ch.textContent = '+' + c.toString(16).toUpperCase();
                hdr.appendChild(ch);
            }
            grid.appendChild(hdr);

            for (var row = 0; row < 8; row++) {
                var base = row * 16;
                var rDiv = document.createElement('div');
                rDiv.className = 'grid grid-cols-[44px_repeat(16,minmax(0,1fr))] gap-1 items-center';
                var rLbl = document.createElement('div');
                rLbl.className = 'text-[10px] text-slate-500 font-semibold';
                rLbl.textContent = hex2(base) + 'H';
                rDiv.appendChild(rLbl);

                for (var col = 0; col < 16; col++) {
                    var addr = base + col;
                    var cell = document.createElement('button');
                    cell.type = 'button';
                    cell.dataset.ramAddr = String(addr);
                    cell.style.touchAction = 'none';
                    var colorCls = 'bg-slate-950/90 border-slate-800 text-slate-300';
                    if (addr < 0x20) colorCls = 'bg-sky-950/45 border-sky-900/70 text-sky-200';
                    else if (addr < 0x30) colorCls = 'bg-indigo-950/45 border-indigo-900/70 text-indigo-200';
                    cell.className = 'py-1 rounded border text-center text-[11px] hover:border-sky-400 hover:opacity-100 transition ' + colorCls;
                    cell.addEventListener('click', function (ev) {
                        ev.stopPropagation();
                        openByteEditor('ram', Number(this.dataset.ramAddr), this);
                    });
                    cell.addEventListener('animationend', function (ev) {
                        if (ev.animationName === 'memFlash') this.classList.remove('mem-updated');
                    });
                    rDiv.appendChild(cell);
                }
                grid.appendChild(rDiv);
            }
        }

        var spAddr = cpu.sfr[0x81];
        grid.querySelectorAll('[data-ram-addr]').forEach(function (cell) {
            var addr = Number(cell.dataset.ramAddr);
            var val = cpu.ram[addr];
            var display = hex2(val);
            if (cell.textContent !== display) {
                cell.textContent = display;
                cell.title = 'RAM ' + hex2(addr) + 'H (' + getRamRegionLabel(addr) + ') = ' + display + 'H (' + val + ') — Click to edit';
                if (cpu.lastChanged.ram[addr]) cell.classList.add('mem-updated');
            }
            cell.classList.toggle('font-bold', val !== 0);
            cell.classList.toggle('opacity-70', val === 0);
            cell.classList.toggle('ring-1', addr === spAddr);
            cell.classList.toggle('ring-amber-400', addr === spAddr);
            var selected = ramSelection.indexOf(addr) !== -1;
            cell.classList.toggle('ring-2', selected);
            cell.classList.toggle('ring-sky-400', selected);
        });
    }

    function renderSFRGrid() {
        var grid = document.getElementById('panel-sfr');
        grid.innerHTML = '';

        SFR_LIST.forEach(function (s) {
            var val = cpu.sfr[s.addr];
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'bg-slate-950/90 border border-slate-800 hover:border-sky-500/60 rounded-lg p-2 text-left transition flex items-center justify-between';
            if (cpu.lastChanged.sfr[s.addr]) btn.classList.add('mem-updated');

            var left = document.createElement('div');
            left.innerHTML = '<div class="font-bold text-sky-400">' + s.name + '</div><div class="text-[10px] text-slate-500">' + hex2(s.addr) + 'H</div>';

            var right = document.createElement('div');
            right.className = 'text-right';
            right.innerHTML = '<div class="font-bold text-slate-100">' + hex2(val) + 'H</div><div class="text-[10px] text-slate-500">' + val + '</div>';

            btn.appendChild(left);
            btn.appendChild(right);
            btn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                openByteEditor('sfr', s.addr, btn);
            });
            grid.appendChild(btn);
        });
    }

    function renderROMTable() {
        var tbody = document.getElementById('rom-table-body');
        tbody.innerHTML = '';

        cpu.assembled.instructions.forEach(function (inst) {
            var tr = document.createElement('tr');
            var isCurrent = inst.addr === cpu.pc;
            tr.className = isCurrent ? 'bg-sky-500/20 text-sky-200 font-semibold' : 'text-slate-300 hover:bg-slate-800/40';

            var tdAddr = document.createElement('td');
            tdAddr.className = 'py-1 px-2 text-emerald-400';
            tdAddr.textContent = hex4(inst.addr) + 'H';

            var tdBytes = document.createElement('td');
            tdBytes.className = 'py-1 px-2 text-amber-300';
            tdBytes.textContent = inst.bytes.map(hex2).join(' ');

            var tdLine = document.createElement('td');
            tdLine.className = 'py-1 px-2 text-slate-500';
            tdLine.textContent = 'L' + inst.line;

            var tdSrc = document.createElement('td');
            tdSrc.className = 'py-1 px-2 truncate max-w-[240px]';
            tdSrc.textContent = inst.source;

            tr.appendChild(tdAddr);
            tr.appendChild(tdBytes);
            tr.appendChild(tdLine);
            tr.appendChild(tdSrc);
            tbody.appendChild(tr);
        });
    }

    // --------------------------------------------------------------------
    // 11. VISUAL ANCHORED BYTE EDITOR POPOVER (RAM & SFR)
    // --------------------------------------------------------------------
    var byteEditState = { open: false, kind: 'ram', addr: 0 };

    function openByteEditor(kind, addr, anchorEl) {
        closeRamBatchEditor();
        byteEditState.open = true;
        byteEditState.kind = kind;
        byteEditState.addr = addr;

        var pop = document.getElementById('byte-editor-popover');
        pop.classList.remove('hidden');
        syncByteEditorUI();

        var rect = anchorEl.getBoundingClientRect();
        var popW = 256;
        var popH = 225;
        var left = rect.left;
        var top = rect.bottom + 8;

        if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
        if (left < 12) left = 12;
        if (top + popH > window.innerHeight - 12) top = rect.top - popH - 8;
        if (top < 12) top = 12;

        pop.style.left = left + 'px';
        pop.style.top = top + 'px';
    }

    function closeByteEditor() {
        byteEditState.open = false;
        document.getElementById('byte-editor-popover').classList.add('hidden');
    }

    function getEditedByteValue() {
        return byteEditState.kind === 'ram' ? cpu.ram[byteEditState.addr] : cpu.sfr[byteEditState.addr];
    }

    function setEditedByteValue(val, sourceInput) {
        var v = ((val % 256) + 256) % 256;
        clearStepHistory();
        if (byteEditState.kind === 'ram') {
            cpu.ram[byteEditState.addr] = v;
            cpu.lastChanged.ram[byteEditState.addr] = true;
        } else {
            writeDirect(byteEditState.addr, v);
        }
        syncByteEditorUI(sourceInput);
        renderAll();
    }

    function showByteInputError(input, message) {
        input.setAttribute('aria-invalid', 'true');
        var error = document.getElementById('byte-pop-error');
        error.textContent = message;
        error.classList.remove('hidden');
    }

    function syncByteEditorUI(sourceInput) {
        var val = getEditedByteValue();
        document.getElementById('byte-pop-kind').textContent = byteEditState.kind === 'ram' ? 'RAM' : 'SFR';
        document.getElementById('byte-pop-addr').textContent = hex2(byteEditState.addr) + 'H';
        document.getElementById('byte-pop-region').textContent = byteEditState.kind === 'ram'
            ? getRamRegionLabel(byteEditState.addr)
            : (SFR_ADDR_TO_NAME[byteEditState.addr] || 'SFR');

        if (sourceInput !== 'hex') document.getElementById('byte-pop-hex').value = hex2(val);
        if (sourceInput !== 'dec') document.getElementById('byte-pop-dec').value = String(val);
        document.getElementById('byte-pop-hex').removeAttribute('aria-invalid');
        document.getElementById('byte-pop-dec').removeAttribute('aria-invalid');
        document.getElementById('byte-pop-error').classList.add('hidden');
        document.getElementById('byte-pop-bin').textContent = bin8(val) + 'b';

        var bitsWrap = document.getElementById('byte-pop-bits');
        bitsWrap.innerHTML = '';
        for (var bit = 7; bit >= 0; bit--) {
            (function (bIdx) {
                var isOn = ((val >> bIdx) & 1) === 1;
                var bBtn = document.createElement('button');
                bBtn.type = 'button';
                bBtn.className = 'py-1 rounded border text-[11px] font-bold transition ' +
                    (isOn
                        ? 'bg-sky-500/30 border-sky-400 text-sky-200'
                        : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-600');
                bBtn.textContent = isOn ? '1' : '0';
                bBtn.title = 'Toggle bit ' + bIdx;
                bBtn.addEventListener('click', function () {
                    setEditedByteValue(getEditedByteValue() ^ (1 << bIdx));
                });
                bitsWrap.appendChild(bBtn);
            })(bit);
        }
    }

    function selectRamRectangle(start, end) {
        var firstRow = Math.min(start >> 4, end >> 4);
        var lastRow = Math.max(start >> 4, end >> 4);
        var firstCol = Math.min(start & 15, end & 15);
        var lastCol = Math.max(start & 15, end & 15);
        var selected = [];
        for (var row = firstRow; row <= lastRow; row++) {
            for (var col = firstCol; col <= lastCol; col++) selected.push(row * 16 + col);
        }
        return selected;
    }

    function highlightRamSelection() {
        document.querySelectorAll('#ram-grid [data-ram-addr]').forEach(function (cell) {
            var selected = ramSelection.indexOf(Number(cell.dataset.ramAddr)) !== -1;
            cell.classList.toggle('ring-2', selected);
            cell.classList.toggle('ring-sky-400', selected);
        });
    }

    function closeRamBatchEditor() {
        document.getElementById('ram-batch-editor').classList.add('hidden');
        ramSelection = [];
        highlightRamSelection();
    }

    function openRamBatchEditor() {
        closeByteEditor();
        var editor = document.getElementById('ram-batch-editor');
        document.getElementById('ram-batch-summary').textContent =
            ramSelection.length + ' bytes selected: ' + ramSelection.map(function (addr) { return hex2(addr) + 'H'; }).join(', ');
        var input = document.getElementById('ram-batch-values');
        input.value = ramSelection.map(function (addr) { return hex2(cpu.ram[addr]); }).join(' ');
        input.removeAttribute('aria-invalid');
        document.getElementById('ram-batch-error').classList.add('hidden');
        editor.classList.remove('hidden');
        input.focus();
        input.select();
    }

    function applyRamBatch() {
        var input = document.getElementById('ram-batch-values');
        var text = input.value.trim();
        var values = text ? text.split(/[\s,]+/) : [];
        var invalidValue = values.find(function (value) { return !/^0*[0-9a-fA-F]{1,2}h?$/i.test(value); });
        var errorMessage = '';
        if (invalidValue) {
            errorMessage = 'Invalid hex byte "' + invalidValue + '". Use values from 00 to FF, optionally followed by H.';
        } else if (values.length !== 1 && values.length !== ramSelection.length) {
            errorMessage = 'Entered ' + values.length + ' values for ' + ramSelection.length +
                ' selected bytes. Enter one value to fill, or one for each selected byte.';
        }
        if (errorMessage) {
            input.setAttribute('aria-invalid', 'true');
            var error = document.getElementById('ram-batch-error');
            error.textContent = errorMessage;
            error.classList.remove('hidden');
            return;
        }
        clearStepHistory();
        ramSelection.forEach(function (addr, index) {
            var value = values.length === 1 ? values[0] : values[index];
            cpu.ram[addr] = parseInt(value.replace(/h$/i, ''), 16);
            cpu.lastChanged.ram[addr] = true;
        });
        closeRamBatchEditor();
        renderAll();
    }

    // --------------------------------------------------------------------
    // 12. ARCHITECTURE (?) POPOVER
    // --------------------------------------------------------------------
    function showArchPopover(btn) {
        var key = btn.getAttribute('data-arch');
        var doc = ARCH_DOCS[key];
        if (!doc) return;

        var pop = document.getElementById('arch-popover');
        document.getElementById('arch-popover-title').textContent = doc.title;
        document.getElementById('arch-popover-badge').textContent = doc.badge;
        document.getElementById('arch-popover-body').textContent = doc.body;

        var rect = btn.getBoundingClientRect();
        var popW = 288;
        var popH = 115;
        var left = rect.left + (rect.width / 2) - (popW / 2);
        var top = rect.bottom + 8;

        if (left < 12) left = 12;
        if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
        if (top + popH > window.innerHeight - 12) top = rect.top - popH - 8;
        if (top < 12) top = 12;

        pop.style.left = left + 'px';
        pop.style.top = top + 'px';
        pop.classList.remove('opacity-0');
        pop.classList.add('opacity-100');
    }

    function hideArchPopover() {
        var pop = document.getElementById('arch-popover');
        pop.classList.remove('opacity-100');
        pop.classList.add('opacity-0');
    }

    // --------------------------------------------------------------------
    // 13. ISA GUIDE SLIDE-OVER DRAWER
    // --------------------------------------------------------------------
    var isaActiveCategory = 'All';
    var ISA_CATEGORIES = ['All', 'Data Transfer', 'Arithmetic', 'Logic', 'Branching', 'Bit Ops'];

    function openISADrawer() {
        document.getElementById('isa-backdrop').classList.remove('hidden');
        document.getElementById('isa-drawer').classList.remove('translate-x-full');
        renderISAList();
    }

    function closeISADrawer() {
        document.getElementById('isa-backdrop').classList.add('hidden');
        document.getElementById('isa-drawer').classList.add('translate-x-full');
    }

    function renderISACategories() {
        var wrap = document.getElementById('isa-categories');
        wrap.innerHTML = '';
        ISA_CATEGORIES.forEach(function (cat) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'px-2 py-1 rounded-md text-[11px] font-medium transition ' +
                (cat === isaActiveCategory
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200');
            btn.textContent = cat;
            btn.addEventListener('click', function () {
                isaActiveCategory = cat;
                renderISACategories();
                renderISAList();
            });
            wrap.appendChild(btn);
        });
    }

    function renderISAList() {
        var query = document.getElementById('isa-search').value.trim().toLowerCase();
        var clearBtn = document.getElementById('btn-clear-isa-search');
        if (query) clearBtn.classList.remove('hidden');
        else clearBtn.classList.add('hidden');

        var filtered = ISA_REFERENCE.filter(function (item) {
            var catMatch = (isaActiveCategory === 'All') || (item.category === isaActiveCategory);
            var qMatch = !query ||
                item.mnemonic.toLowerCase().indexOf(query) !== -1 ||
                item.syntax.toLowerCase().indexOf(query) !== -1 ||
                item.desc.toLowerCase().indexOf(query) !== -1;
            return catMatch && qMatch;
        });

        document.getElementById('isa-count-badge').textContent = filtered.length + ' / ' + ISA_REFERENCE.length;
        var list = document.getElementById('isa-list');
        list.innerHTML = '';

        if (filtered.length === 0) {
            var empty = document.createElement('div');
            empty.className = 'text-center text-xs text-slate-500 py-8';
            empty.textContent = 'No matching 8051 instructions found.';
            list.appendChild(empty);
            return;
        }

        filtered.forEach(function (item) {
            var card = document.createElement('div');
            card.className = 'bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1.5';

            var head = document.createElement('div');
            head.className = 'flex items-center justify-between gap-2';
            head.innerHTML = '<span class="font-mono text-xs font-bold text-sky-400">' + item.syntax + '</span>' +
                '<span class="px-1.5 py-0.5 text-[10px] rounded bg-slate-800 text-slate-300">' + item.category + '</span>';

            var desc = document.createElement('p');
            desc.className = 'text-[11px] text-slate-300 leading-relaxed';
            desc.textContent = item.desc;

            var meta = document.createElement('div');
            meta.className = 'flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/80';
            meta.innerHTML = '<span>Flags: <strong class="text-slate-200">' + item.flags + '</strong></span>' +
                '<span>' + item.bytes + ' B • ' + item.cycles + ' cyc</span>';

            var foot = document.createElement('div');
            foot.className = 'flex items-center justify-between gap-2 pt-1';
            var exPre = document.createElement('code');
            exPre.className = 'text-[10px] font-mono text-emerald-300 bg-slate-900 px-2 py-1 rounded border border-slate-800 truncate';
            exPre.textContent = item.example.replace(/\n/g, ' ; ');

            var insBtn = document.createElement('button');
            insBtn.type = 'button';
            insBtn.className = 'shrink-0 px-2 py-1 rounded-md bg-indigo-600/25 hover:bg-indigo-600/45 text-indigo-300 border border-indigo-500/40 text-[10px] font-semibold transition';
            insBtn.textContent = 'Insert Example';
            insBtn.addEventListener('click', function () {
                var ta = document.getElementById('code-textarea');
                ta.value = ta.value.replace(/\s*$/, '') + '\n' + item.example + '\n';
                onCodeChanged();
                showToast('Inserted ' + item.mnemonic + ' example into editor.');
            });

            foot.appendChild(exPre);
            foot.appendChild(insBtn);

            card.appendChild(head);
            card.appendChild(desc);
            card.appendChild(meta);
            card.appendChild(foot);
            list.appendChild(card);
        });
    }

    // --------------------------------------------------------------------
    // 14. TOAST HELPER & EDITOR SYNC
    // --------------------------------------------------------------------
    function describeCommentOperand(operand, external) {
        if (operand.charAt(0) === '#') return 'value ' + operand.slice(1);
        if (operand.charAt(0) === '/') return 'NOT ' + operand.slice(1);
        if (/^@R[01]$/i.test(operand) || (external && /^@DPTR$/i.test(operand))) {
            return (external ? 'external RAM' : 'RAM') + ' at the address in ' + operand.slice(1);
        }
        return operand;
    }

    function explainAssemblyLine(line) {
        var equ = line.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)\s+EQU\s+(.+)$/i);
        if (equ) return 'Define ' + equ[1] + ' as ' + equ[2].trim();
        var instruction = line.replace(/^\s*[A-Za-z_][A-Za-z0-9_]*\s*:\s*/, '');
        var match = instruction.match(/^\s*([A-Za-z]+)(?:\s+(.*?))?\s*$/);
        if (!match) return null;
        var op = match[1].toUpperCase();
        var raw = match[2] || '';
        var args = raw ? raw.split(',').map(function (arg) { return arg.trim(); }) : [];
        if (args.some(function (arg) { return !arg; })) return null;
        if (op === 'ORG') return args.length === 1 ? 'Set the code address to ' + args[0] : null;
        if (op === 'END') return args.length === 0 ? 'End the program' : null;
        if (op === 'DB') return args.length ? 'Store bytes ' + args.join(', ') + ' in code memory' : null;
        var expected = getExpectedOperandCount(op);
        if (expected === null || args.length !== expected) return null;
        var a = args[0] ? describeCommentOperand(args[0], op === 'MOVX') : '';
        var b = args[1] ? describeCommentOperand(args[1], op === 'MOVX') : '';
        switch (op) {
            case 'MOV': case 'MOVX': return 'Copy ' + b + ' to ' + a;
            case 'MOVC': return 'Read code memory at ' + args[1].replace(/^@/, '') + ' into ' + a;
            case 'PUSH': return 'Push ' + a + ' onto the stack';
            case 'POP': return 'Pop from the stack into ' + a;
            case 'XCH': return 'Exchange ' + a + ' and ' + b;
            case 'XCHD': return 'Exchange the low four bits of ' + a + ' and ' + b;
            case 'ADD': return 'Add ' + b + ' to ' + a;
            case 'ADDC': return 'Add ' + b + ' and carry to ' + a;
            case 'SUBB': return 'Subtract ' + b + ' and borrow from ' + a;
            case 'INC': return 'Increase ' + a + ' by one';
            case 'DEC': return 'Decrease ' + a + ' by one';
            case 'MUL': return 'Multiply A by B, storing the result in B:A';
            case 'DIV': return 'Divide A by B, putting the quotient in A and remainder in B';
            case 'DA': return 'Decimal-adjust ' + a + ' after BCD addition';
            case 'ANL': return 'AND ' + a + ' with ' + b;
            case 'ORL': return 'OR ' + a + ' with ' + b;
            case 'XRL': return 'XOR ' + a + ' with ' + b;
            case 'CLR': return 'Clear ' + a;
            case 'CPL': return 'Invert ' + a;
            case 'SETB': return 'Set ' + a + ' to one';
            case 'RL': return 'Rotate ' + a + ' left';
            case 'RLC': return 'Rotate ' + a + ' left through carry';
            case 'RR': return 'Rotate ' + a + ' right';
            case 'RRC': return 'Rotate ' + a + ' right through carry';
            case 'SWAP': return 'Swap the upper and lower halves of ' + a;
            case 'SJMP': case 'LJMP': case 'AJMP': case 'JMP': return 'Jump to ' + a.replace(/^@/, '');
            case 'JZ': return 'Jump to ' + a + ' if A is zero';
            case 'JNZ': return 'Jump to ' + a + ' if A is not zero';
            case 'JC': return 'Jump to ' + a + ' if carry is set';
            case 'JNC': return 'Jump to ' + a + ' if carry is clear';
            case 'JB': return 'Jump to ' + b + ' if ' + a + ' is set';
            case 'JNB': return 'Jump to ' + b + ' if ' + a + ' is clear';
            case 'JBC': return 'If ' + a + ' is set, clear it and jump to ' + b;
            case 'CJNE': return 'Compare ' + a + ' with ' + b + ' and jump to ' + args[2] + ' if unequal';
            case 'DJNZ': return 'Decrease ' + a + ' and jump to ' + b + ' if not zero';
            case 'ACALL': case 'LCALL': return 'Call the subroutine at ' + a;
            case 'RET': return 'Return from the subroutine';
            case 'RETI': return 'Return from the interrupt';
            case 'NOP': return 'Do nothing for one cycle';
            default: return null;
        }
    }

    function commentSelectedLines(textarea) {
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        if (start === end) {
            showToast('Select command lines to comment.');
            return;
        }
        var text = textarea.value;
        var lineStart = start === 0 ? 0 : text.lastIndexOf('\n', start - 1) + 1;
        var lastSelected = text[end - 1] === '\n' ? end - 1 : end;
        var lineEnd = text.indexOf('\n', lastSelected);
        if (lineEnd === -1) lineEnd = text.length;
        var count = 0;
        var replacement = text.slice(lineStart, lineEnd).split('\n').map(function (line) {
            if (line.indexOf(';') !== -1) return line;
            var comment = explainAssemblyLine(line);
            if (!comment) return line;
            count++;
            return line + ' ; ' + comment;
        }).join('\n');
        if (!count) {
            showToast('No uncommented commands in the selection.');
            return;
        }
        textarea.focus();
        textarea.setRangeText(replacement, lineStart, lineEnd, 'select');
        onCodeChanged();
    }

    function updateCommentButton() {
        var textarea = document.getElementById('code-textarea');
        var button = document.getElementById('btn-comment-selection');
        if ((document.activeElement !== textarea && document.activeElement !== button) ||
            textarea.selectionStart === textarea.selectionEnd) {
            button.classList.add('hidden');
            return;
        }
        var container = document.getElementById('editor-scroll-container').getBoundingClientRect();
        var editorRect = textarea.getBoundingClientRect();
        var line = textarea.value.slice(0, textarea.selectionStart).split('\n').length - 1;
        button.classList.remove('hidden');
        var top = editorRect.top + 12 + line * 24;
        button.style.top = Math.max(container.top + 4, Math.min(top, container.bottom - button.offsetHeight - 4)) + 'px';
        button.style.left = Math.max(container.left + 4, container.right - button.offsetWidth - 12) + 'px';
    }

    const showToast = SiliconBench.createToast('toast-banner', 2200);

    function onCodeChanged() {
        stopExecution();
        var src = document.getElementById('code-textarea').value;
        var activeTab = getEditorTab(activeEditorTabId);
        if (activeTab && activeTab.content !== src) {
            activeTab.content = src;
            clearStepHistory();
            renderEditorTabs();
        }
        cpu.assembled = assembleAndLint(src);
        if (!cpu.assembled.addrToInst[cpu.pc] && cpu.assembled.instructions.length > 0) {
            cpu.pc = cpu.assembled.instructions[0].addr;
        }
        renderAll();
        updateCursorPos();
    }

    var editorTabs = [];
    var activeEditorTabId = null;
    var nextEditorTabId = 0;
    var editorSessionDB = null;
    var editorSessionErrorShown = false;

    function reportEditorSessionError(err) {
        if (editorSessionErrorShown) return;
        editorSessionErrorShown = true;
        console.error('Editor session storage failed:', err);
        showToast('Could not store editor tabs locally. Save files separately.');
    }

    function openEditorSessionDB() {
        return new Promise(function (resolve, reject) {
            if (!window.indexedDB) {
                reject(new Error('IndexedDB is unavailable'));
                return;
            }
            var request = window.indexedDB.open('8051studio-editor', 1);
            var blocked = false;
            request.onupgradeneeded = function () {
                request.result.createObjectStore('session');
            };
            request.onblocked = function () {
                blocked = true;
                reject(new Error('Editor session database is blocked'));
            };
            request.onerror = function () { reject(request.error); };
            request.onsuccess = function () {
                if (blocked) {
                    request.result.close();
                    return;
                }
                resolve(request.result);
            };
        });
    }

    async function readEditorSession() {
        editorSessionDB = await openEditorSessionDB();
        var db = editorSessionDB;
        db.onversionchange = function () {
            db.close();
            if (editorSessionDB === db) editorSessionDB = null;
            reportEditorSessionError(new Error('Editor session database was closed'));
        };
        return new Promise(function (resolve, reject) {
            var transaction = db.transaction('session', 'readonly');
            var request = transaction.objectStore('session').get('tabs');
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error); };
            transaction.onabort = function () { reject(transaction.error); };
        });
    }

    function restoreEditorSession(session) {
        if (session === undefined) return false;
        if (!session || !Array.isArray(session.tabs) || !session.tabs.length) {
            throw new Error('Invalid editor session');
        }
        var ids = new Set();
        var restored = session.tabs.map(function (tab) {
            if (!tab || !Number.isSafeInteger(tab.id) || tab.id <= 0 || ids.has(tab.id) ||
                typeof tab.name !== 'string' || typeof tab.content !== 'string' ||
                typeof tab.savedContent !== 'string' || typeof tab.hasSavedFile !== 'boolean') {
                throw new Error('Invalid editor tab');
            }
            ids.add(tab.id);
            return {
                id: tab.id, name: tab.name, content: tab.content, savedContent: tab.savedContent,
                fileHandle: tab.fileHandle || null, hasSavedFile: tab.hasSavedFile, saving: false
            };
        });
        if (!ids.has(session.activeTabId)) throw new Error('Invalid active editor tab');
        editorTabs = restored;
        activeEditorTabId = session.activeTabId;
        nextEditorTabId = restored.reduce(function (max, tab) { return Math.max(max, tab.id); }, 0);
        return true;
    }

    function persistEditorSession() {
        if (!editorSessionDB || !getEditorTab(activeEditorTabId)) return;
        var snapshot = {
            activeTabId: activeEditorTabId,
            tabs: editorTabs.map(function (tab) {
                return {
                    id: tab.id, name: tab.name, content: tab.content, savedContent: tab.savedContent,
                    fileHandle: tab.fileHandle, hasSavedFile: tab.hasSavedFile
                };
            })
        };
        try {
            var transaction = editorSessionDB.transaction('session', 'readwrite');
            transaction.objectStore('session').put(snapshot, 'tabs');
            transaction.oncomplete = function () { editorSessionErrorShown = false; };
            transaction.onabort = function () { reportEditorSessionError(transaction.error); };
        } catch (err) {
            reportEditorSessionError(err);
        }
    }

    function getEditorTab(id) {
        return editorTabs.find(function (tab) { return tab.id === id; });
    }

    function renderEditorTabs() {
        var tabList = document.getElementById('editor-tabs');
        tabList.textContent = '';
        var activeTab = getEditorTab(activeEditorTabId);
        document.getElementById('btn-save-file').disabled = !activeTab || activeTab.saving ||
            (activeTab.hasSavedFile && activeTab.content === activeTab.savedContent);

        editorTabs.forEach(function (tab) {
            var active = tab.id === activeEditorTabId;
            var modified = tab.content !== tab.savedContent;
            var tabItem = document.createElement('div');
            tabItem.className = 'inline-flex shrink-0 items-center rounded border ' +
                (active
                    ? 'bg-[#0b1120] border-slate-700 text-sky-300'
                    : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200');

            var selectButton = document.createElement('button');
            selectButton.type = 'button';
            selectButton.className = 'max-w-[150px] truncate px-2 py-1 font-mono text-[11px]';
            selectButton.textContent = tab.name;
            selectButton.title = tab.name;
            selectButton.setAttribute('role', 'tab');
            selectButton.setAttribute('aria-selected', String(active));
            selectButton.addEventListener('click', function () {
                activateEditorTab(tab.id);
            });

            if (modified) {
                var marker = document.createElement('span');
                marker.className = 'text-amber-400';
                marker.textContent = '*';
                marker.setAttribute('aria-label', 'Unsaved changes');
                selectButton.appendChild(marker);
            }

            var closeButton = document.createElement('button');
            closeButton.type = 'button';
            closeButton.className = 'mr-1 rounded px-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300';
            closeButton.textContent = '×';
            closeButton.title = 'Close ' + tab.name;
            closeButton.setAttribute('aria-label', 'Close ' + tab.name);
            closeButton.addEventListener('click', function () {
                closeEditorTab(tab.id);
            });

            tabItem.appendChild(selectButton);
            tabItem.appendChild(closeButton);
            tabList.appendChild(tabItem);
        });
        persistEditorSession();
    }

    function addEditorTab(name, code, fileHandle, hasSavedFile) {
        var tab = {
            id: ++nextEditorTabId,
            name: name,
            content: code,
            savedContent: code,
            fileHandle: fileHandle || null,
            hasSavedFile: !!hasSavedFile,
            saving: false
        };
        editorTabs.push(tab);
        renderEditorTabs();
        return tab.id;
    }

    function activateEditorTab(id) {
        var tab = getEditorTab(id);
        if (!tab) return;

        clearStepHistory();
        activeEditorTabId = id;
        document.getElementById('code-textarea').value = tab.content;
        renderEditorTabs();
        onCodeChanged();
    }

    function createNewEditorTab() {
        var suffix = 1;
        var name;
        do {
            name = suffix === 1 ? 'untitled.asm' : 'untitled-' + suffix + '.asm';
            suffix++;
        } while (editorTabs.some(function (tab) { return tab.name === name; }));

        activateEditorTab(addEditorTab(name, ''));
    }

    function closeEditorTab(id) {
        var tab = getEditorTab(id);
        if (!tab) return;
        if (tab.saving) {
            showToast('Wait for the file to finish saving.');
            return;
        }
        if (tab.content !== tab.savedContent &&
            !window.confirm('Discard unsaved changes in ' + tab.name + '?')) {
            return;
        }

        var closedIndex = editorTabs.findIndex(function (item) { return item.id === id; });
        var wasActive = id === activeEditorTabId;
        editorTabs.splice(closedIndex, 1);

        if (editorTabs.length === 0) {
            activateEditorTab(addEditorTab('untitled.asm', ''));
        } else if (wasActive) {
            activateEditorTab(editorTabs[Math.min(closedIndex, editorTabs.length - 1)].id);
        } else {
            renderEditorTabs();
        }
    }

    function loadPreset(key) {
        var code = PRESETS[key] || PRESETS.led_chaser;
        if (activeEditorTabId === null) {
            activeEditorTabId = addEditorTab('main.asm', code);
        }

        var tab = getEditorTab(activeEditorTabId);
        tab.content = code;
        if (!tab.hasSavedFile) tab.savedContent = code;
        document.getElementById('code-textarea').value = code;
        renderEditorTabs();
        cpu.assembled = assembleAndLint(code);
        resetCPU();
        renderAll();
        updateCursorPos();
    }

    // --------------------------------------------------------------------
    // FILE OPERATIONS (Open & Save)
    // --------------------------------------------------------------------
    var FILE_PICKER_TYPES = [{
        description: 'Assembly and text files',
        accept: { 'text/plain': ['.asm', '.s', '.txt'] }
    }];

    async function openFile() {
        if (typeof window.showOpenFilePicker !== 'function') {
            document.getElementById('file-input-open').click();
            return;
        }
        try {
            var handles = await window.showOpenFilePicker({ multiple: true, types: FILE_PICKER_TYPES });
            var results = await Promise.allSettled(handles.map(async function (handle) {
                var file = await handle.getFile();
                return { name: file.name, content: await file.text(), handle: handle };
            }));
            var opened = [];
            var failures = [];
            results.forEach(function (result, index) {
                if (result.status === 'fulfilled') {
                    var file = result.value;
                    opened.push(addEditorTab(file.name, file.content, file.handle, true));
                } else {
                    console.error('Could not read file:', result.reason);
                    failures.push(handles[index].name);
                }
            });
            if (opened.length) activateEditorTab(opened[opened.length - 1]);
            if (failures.length) showToast('Could not read: ' + failures.join(', '));
            else if (opened.length) showToast('Opened ' + opened.length + (opened.length === 1 ? ' file.' : ' files.'));
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('Could not open files:', err);
                showToast('Could not open files. Check browser permissions.');
            }
        }
    }

    async function saveFile(saveAs) {
        var tab = getEditorTab(activeEditorTabId);
        if (!tab) return;
        if (tab.saving) {
            showToast('This file is already being saved.');
            return;
        }
        tab.content = document.getElementById('code-textarea').value;
        if (!saveAs && tab.hasSavedFile && tab.content === tab.savedContent) return;
        var content = tab.content;
        tab.saving = true;
        renderEditorTabs();
        try {
            var handle = saveAs ? null : tab.fileHandle;
            if (!handle && typeof window.showSaveFilePicker === 'function') {
                try {
                    handle = await window.showSaveFilePicker({ suggestedName: tab.name, types: FILE_PICKER_TYPES });
                } catch (pickerError) {
                    if (pickerError.name === 'AbortError') return;
                    throw pickerError;
                }
            }
            if (!handle) {
                downloadFile(tab.name, content);
                if (saveAs) tab.fileHandle = null;
                tab.hasSavedFile = true;
                tab.savedContent = content;
                renderEditorTabs();
                showToast('Download started. This browser cannot save back to the same file.');
                return;
            }
            if (typeof handle.queryPermission === 'function') {
                var permission = await handle.queryPermission({ mode: 'readwrite' });
                if (permission !== 'granted') permission = await handle.requestPermission({ mode: 'readwrite' });
                if (permission !== 'granted') {
                    showToast('Save permission denied for ' + handle.name + '.');
                    return;
                }
            }
            var writable = await handle.createWritable();
            try {
                await writable.write(content);
                await writable.close();
            } catch (err) {
                try {
                    await writable.abort();
                } catch (abortError) {
                    console.error('Could not abort file write:', abortError);
                }
                throw err;
            }
            tab.fileHandle = handle;
            tab.hasSavedFile = true;
            tab.name = handle.name;
            tab.savedContent = content;
            renderEditorTabs();
            showToast('Saved: ' + tab.name);
        } catch (err) {
            console.error('Could not save file:', err);
            showToast('Could not save ' + tab.name + '. Check browser permissions and try again.');
        } finally {
            tab.saving = false;
            renderEditorTabs();
        }
    }

    function downloadFile(name, content) {
        var blob = new Blob([content], { type: 'text/plain' });
        var url = URL.createObjectURL(blob);
        var link = document.getElementById('file-download-link');
        link.href = url;
        link.download = name;
        link.click();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function openFilesInTabs(files) {
        var results = new Array(files.length);
        var failures = [];
        var remaining = files.length;

        function finishReading() {
            remaining--;
            if (remaining !== 0) return;

            var opened = [];
            results.forEach(function (result) {
                if (!result) return;
                opened.push(addEditorTab(result.name, result.content, null, true));
            });
            if (opened.length > 0 && failures.length > 0) {
                activateEditorTab(opened[opened.length - 1]);
                showToast('Opened ' + opened.length + '; could not read: ' + failures.join(', '));
            } else if (opened.length > 0) {
                activateEditorTab(opened[opened.length - 1]);
                showToast('Opened ' + opened.length + (opened.length === 1 ? ' file.' : ' files.'));
            } else if (failures.length > 0) {
                showToast('Could not read: ' + failures.join(', '));
            }
        }

        Array.prototype.forEach.call(files, function (file, index) {
            var reader = new FileReader();
            reader.onload = function (event) {
                if (typeof event.target.result === 'string') {
                    results[index] = { name: file.name, content: event.target.result };
                } else {
                    failures.push(file.name);
                }
                finishReading();
            };
            reader.onerror = function () {
                failures.push(file.name);
                finishReading();
            };
            reader.onabort = function () {
                failures.push(file.name);
                finishReading();
            };
            reader.readAsText(file);
        });
    }

    document.addEventListener('DOMContentLoaded', async function () {
        var restoredSession = false;
        var sessionError = null;
        try {
            restoredSession = restoreEditorSession(await readEditorSession());
        } catch (err) {
            sessionError = err;
            if (editorSessionDB) editorSessionDB.close();
            editorSessionDB = null;
        }

        // File operations
        document.getElementById('btn-open-file').addEventListener('click', openFile);
        document.getElementById('btn-save-file').addEventListener('click', function () { saveFile(false); });
        var saveMenuButton = document.getElementById('btn-save-menu');
        var saveMenu = document.getElementById('save-menu');
        function setSaveMenuOpen(open) {
            saveMenu.classList.toggle('hidden', !open);
            saveMenuButton.setAttribute('aria-expanded', String(open));
        }
        saveMenuButton.addEventListener('click', function () {
            var open = saveMenu.classList.contains('hidden');
            setSaveMenuOpen(open);
            if (open) document.getElementById('btn-save-as').focus();
        });
        document.getElementById('btn-save-as').addEventListener('click', function () {
            setSaveMenuOpen(false);
            saveFile(true);
        });
        document.addEventListener('click', function (e) {
            if (!document.getElementById('save-controls').contains(e.target)) setSaveMenuOpen(false);
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && !saveMenu.classList.contains('hidden')) {
                setSaveMenuOpen(false);
                saveMenuButton.focus();
            }
        });

        document.getElementById('btn-new-tab').addEventListener('click', createNewEditorTab);

        var fileInputOpen = document.getElementById('file-input-open');
        fileInputOpen.addEventListener('change', function () {
            if (fileInputOpen.files.length > 0) {
                openFilesInTabs(Array.prototype.slice.call(fileInputOpen.files));
            }
            fileInputOpen.value = '';
        });

        // Toolbar controls
        document.getElementById('preset-select').addEventListener('change', function (e) {
            loadPreset(e.target.value);
        });
        document.getElementById('btn-step').addEventListener('click', function () {
            stopExecution();
            stepInstruction();
        });
        document.getElementById('btn-step-back').addEventListener('click', stepBackward);
        document.getElementById('btn-run').addEventListener('click', function () {
            if (cpu.running) stopExecution();
            else startExecution();
        });
        document.getElementById('btn-reset').addEventListener('click', function () {
            resetCPU();
            renderAll();
            showToast('CPU, Ports, and Internal RAM reset.');
        });
        document.getElementById('speed-slider').addEventListener('input', function (e) {
            cpu.speedHz = parseInt(e.target.value, 10) || 10;
            document.getElementById('speed-readout').textContent = cpu.speedHz + ' Hz';
            if (cpu.running) {
                stopExecution();
                startExecution();
            }
        });

        // Keyboard shortcuts for file operations
        document.addEventListener('keydown', function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o' && !e.shiftKey) {
                e.preventDefault();
                openFile();
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                saveFile(e.shiftKey);
            }
        });
        window.addEventListener('beforeunload', function (e) {
            if (editorTabs.some(function (tab) { return tab.content !== tab.savedContent; })) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        // Code editor input, cursor tracking & Tab key support
        var ta = document.getElementById('code-textarea');
        ta.addEventListener('input', onCodeChanged);
        ta.addEventListener('click', updateCursorPos);
        ta.addEventListener('keyup', updateCursorPos);
        ta.addEventListener('select', updateCommentButton);
        ta.addEventListener('keyup', updateCommentButton);
        ta.addEventListener('mouseup', updateCommentButton);
        ta.addEventListener('blur', function () { setTimeout(updateCommentButton, 0); });
        document.addEventListener('selectionchange', updateCommentButton);
        document.getElementById('editor-scroll-container').addEventListener('scroll', updateCommentButton);
        window.addEventListener('resize', updateCommentButton);
        var commentButton = document.getElementById('btn-comment-selection');
        commentButton.addEventListener('pointerdown', function (e) { e.preventDefault(); });
        commentButton.addEventListener('click', function () { commentSelectedLines(ta); });
        commentButton.addEventListener('blur', function () { setTimeout(updateCommentButton, 0); });
        ta.addEventListener('keydown', function (e) {
            if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'c') {
                e.preventDefault();
                commentSelectedLines(ta);
            } else if (e.key === 'Tab') {
                e.preventDefault();
                var start = ta.selectionStart;
                var end = ta.selectionEnd;
                ta.value = ta.value.substring(0, start) + '    ' + ta.value.substring(end);
                ta.selectionStart = ta.selectionEnd = start + 4;
                onCodeChanged();
            }
        });
        document.getElementById('editor-scroll-container').addEventListener('click', function (e) {
            if (e.target !== ta) ta.focus();
        });

        // Memory tabs
        document.querySelectorAll('.mem-tab-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var tab = btn.getAttribute('data-mem-tab');
                cpu.activeMemTab = tab;
                document.querySelectorAll('.mem-tab-btn').forEach(function (b) {
                    var active = b.getAttribute('data-mem-tab') === tab;
                    b.className = 'mem-tab-btn px-2.5 py-1 rounded-lg text-xs font-semibold transition ' +
                        (active ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200');
                });
                document.getElementById('panel-ram').classList.toggle('hidden', tab !== 'ram');
                document.getElementById('panel-sfr').classList.toggle('hidden', tab !== 'sfr');
                document.getElementById('panel-rom').classList.toggle('hidden', tab !== 'rom');

                var legend = document.getElementById('mem-tab-legend');
                if (tab === 'ram') legend.textContent = 'Click a byte to edit; drag to select multiple • 00H–1FH Banks | 20H–2FH Bit-Addr | 30H–7FH Scratchpad';
                else if (tab === 'sfr') legend.textContent = 'Click any SFR card to edit its 8-bit value & individual bits';
                else legend.textContent = 'Assembled 8051 Code ROM • Highlighted row = Current PC';
            });
        });

        var ramGrid = document.getElementById('ram-grid');
        ramGrid.addEventListener('pointerdown', function (e) {
            var cell = e.target.closest('[data-ram-addr]');
            if (!cell || !e.isPrimary || e.button !== 0) return;
            closeRamBatchEditor();
            ramDrag = { pointerId: e.pointerId, start: Number(cell.dataset.ramAddr), end: Number(cell.dataset.ramAddr) };
        });
        document.addEventListener('pointermove', function (e) {
            if (!ramDrag || e.pointerId !== ramDrag.pointerId) return;
            var target = document.elementFromPoint(e.clientX, e.clientY);
            var cell = target && target.closest('[data-ram-addr]');
            if (!cell || !ramGrid.contains(cell)) return;
            var end = Number(cell.dataset.ramAddr);
            if (end === ramDrag.end) return;
            ramDrag.end = end;
            ramSelection = selectRamRectangle(ramDrag.start, end);
            highlightRamSelection();
        });
        document.addEventListener('pointerup', function (e) {
            if (!ramDrag || e.pointerId !== ramDrag.pointerId) return;
            var multiple = ramSelection.length > 1;
            ramDrag = null;
            if (multiple) {
                suppressRamClick = true;
                setTimeout(function () { suppressRamClick = false; }, 0);
                openRamBatchEditor();
            } else {
                ramSelection = [];
                highlightRamSelection();
            }
        });
        document.addEventListener('pointercancel', function (e) {
            if (!ramDrag || e.pointerId !== ramDrag.pointerId) return;
            ramDrag = null;
            ramSelection = [];
            highlightRamSelection();
        });
        document.addEventListener('click', function (e) {
            if (suppressRamClick) {
                suppressRamClick = false;
                e.stopImmediatePropagation();
                e.preventDefault();
            }
        }, true);
        document.getElementById('ram-batch-editor').addEventListener('click', function (e) {
            e.stopPropagation();
        });
        document.getElementById('ram-batch-apply').addEventListener('click', applyRamBatch);
        document.getElementById('ram-batch-cancel').addEventListener('click', closeRamBatchEditor);
        document.getElementById('ram-batch-editor').addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closeRamBatchEditor();
        });

        // Byte editor popover events
        document.getElementById('byte-pop-hex').addEventListener('input', function (e) {
            if (/^[0-9a-fA-F]{1,2}$/.test(e.target.value)) {
                setEditedByteValue(parseInt(e.target.value, 16), 'hex');
            } else {
                showByteInputError(e.target, 'Enter a hexadecimal value from 00 to FF.');
            }
        });
        document.getElementById('byte-pop-dec').addEventListener('input', function (e) {
            var value = e.target.value;
            if (/^\d+$/.test(value) && Number(value) <= 255) {
                setEditedByteValue(Number(value), 'dec');
            } else {
                showByteInputError(e.target, 'Enter a whole number from 0 to 255.');
            }
        });
        ['byte-pop-hex', 'byte-pop-dec'].forEach(function (id) {
            document.getElementById(id).addEventListener('blur', function (e) {
                if (e.target.getAttribute('aria-invalid') === 'true') {
                    showToast('Invalid byte value; restored the last valid value.');
                }
                syncByteEditorUI();
            });
        });
        document.getElementById('byte-pop-dec1').addEventListener('click', function () {
            setEditedByteValue(getEditedByteValue() - 1);
        });
        document.getElementById('byte-pop-inc1').addEventListener('click', function () {
            setEditedByteValue(getEditedByteValue() + 1);
        });
        document.getElementById('byte-pop-zero').addEventListener('click', function () {
            setEditedByteValue(0);
        });
        document.getElementById('byte-pop-done').addEventListener('click', closeByteEditor);
        document.getElementById('byte-editor-popover').addEventListener('click', function (e) {
            e.stopPropagation();
        });
        document.addEventListener('click', function () {
            if (byteEditState.open) closeByteEditor();
            if (!document.getElementById('ram-batch-editor').classList.contains('hidden')) closeRamBatchEditor();
        });

        // Architecture (?) popover delegation
        document.addEventListener('mouseover', function (e) {
            var btn = e.target.closest('.arch-help-btn');
            if (btn) showArchPopover(btn);
        });
        document.addEventListener('mouseout', function (e) {
            var btn = e.target.closest('.arch-help-btn');
            if (btn) hideArchPopover();
        });
        document.addEventListener('click', function (e) {
            var btn = e.target.closest('.arch-help-btn');
            if (btn) {
                e.stopPropagation();
                showArchPopover(btn);
            } else {
                hideArchPopover();
            }
        });

        // ISA Guide drawer events
        document.getElementById('btn-isa-guide').addEventListener('click', openISADrawer);
        document.getElementById('btn-close-isa').addEventListener('click', closeISADrawer);
        document.getElementById('isa-backdrop').addEventListener('click', closeISADrawer);
        document.getElementById('isa-search').addEventListener('input', renderISAList);
        document.getElementById('btn-clear-isa-search').addEventListener('click', function () {
            document.getElementById('isa-search').value = '';
            renderISAList();
        });

        // Global keyboard shortcuts
        document.addEventListener('keydown', function (e) {
            if (e.key === 'F10') {
                e.preventDefault();
                stopExecution();
                stepInstruction();
            } else if (e.key === 'Escape') {
                closeISADrawer();
                closeByteEditor();
                hideArchPopover();
            }
        });

        // Initial render
        renderISACategories();
        if (restoredSession) {
            resetCPU();
            activateEditorTab(activeEditorTabId);
        } else {
            loadPreset('led_chaser');
        }

        // ----------------------------------------------------------------
        // 16. TOUCH + POINTER DRAGGABLE SPLITTERS & COLLAPSIBLE LINTER
        // ----------------------------------------------------------------
        (function initPanelSplitters() {
            var STORAGE_KEY_RATIO = '8051studio_split_ratio_v2';
            var STORAGE_KEY_LINTER = '8051studio_linter_height_v2';
            var DEFAULT_RATIO = 0.44;
            var COLLAPSED_LINTER_H = 36;
            var EXPANDED_LINTER_H = 120;
            var MIN_LEFT_PX = 280;
            var MIN_RIGHT_PX = 340;

            var mainEl = document.getElementById('workspace-main');
            var leftPanel = document.getElementById('left-panel');
            var linterPanel = document.getElementById('linter-panel');
            var linterHeader = document.getElementById('linter-header');
            var linterChevron = document.getElementById('linter-chevron');
            var vSplitter = document.getElementById('vertical-splitter');
            var hSplitter = document.getElementById('horizontal-splitter');

            var savedRatio = DEFAULT_RATIO;
            try {
                var r = parseFloat(localStorage.getItem(STORAGE_KEY_RATIO));
                if (!isNaN(r) && r > 0.15 && r < 0.85) savedRatio = r;
            } catch (e) {}

            var savedLinterH = COLLAPSED_LINTER_H;
            try {
                var h = parseFloat(localStorage.getItem(STORAGE_KEY_LINTER));
                if (!isNaN(h) && h >= COLLAPSED_LINTER_H) savedLinterH = h;
            } catch (e) {}

            function isDesktopSplit() {
                return window.innerWidth >= 1024;
            }

            function updateChevron() {
                if (savedLinterH > COLLAPSED_LINTER_H + 8) {
                    linterChevron.style.transform = 'rotate(180deg)';
                } else {
                    linterChevron.style.transform = 'rotate(0deg)';
                }
            }

            function applyLeftWidth(ratio) {
                if (!isDesktopSplit()) {
                    leftPanel.style.width = '';
                    return;
                }
                var totalW = mainEl.getBoundingClientRect().width;
                if (totalW <= 0) return;
                var splitterW = vSplitter.getBoundingClientRect().width || 6;
                var maxLeft = Math.max(MIN_LEFT_PX, totalW - MIN_RIGHT_PX - splitterW);
                var targetPx = Math.round(totalW * ratio);
                var clampedPx = Math.min(Math.max(targetPx, MIN_LEFT_PX), maxLeft);
                savedRatio = clampedPx / totalW;
                leftPanel.style.width = clampedPx + 'px';
            }

            function applyLinterHeight(px) {
                var colH = leftPanel.getBoundingClientRect().height;
                var maxH = colH > 0 ? Math.max(COLLAPSED_LINTER_H, Math.floor(colH * 0.40)) : 220;
                var clamped = Math.min(Math.max(Math.round(px), COLLAPSED_LINTER_H), maxH);
                savedLinterH = clamped;
                linterPanel.style.height = clamped + 'px';
                updateChevron();
            }

            var previousProblems = Object.create(null);
            updateLinterForDiagnostics = function (diagnostics) {
                var currentProblems = Object.create(null);
                var hasNewProblem = false;
                diagnostics.forEach(function (diagnostic) {
                    var key = diagnostic.line + ':' + diagnostic.severity;
                    currentProblems[key] = (currentProblems[key] || 0) + 1;
                    if (currentProblems[key] > (previousProblems[key] || 0)) hasNewProblem = true;
                });
                previousProblems = currentProblems;
                if (hasNewProblem) {
                    applyLinterHeight(COLLAPSED_LINTER_H);
                    var output = document.getElementById('linter-output');
                    applyLinterHeight(Math.min(200, linterHeader.offsetHeight + output.scrollHeight));
                }
            };

            // Toggle collapse / expand on Linter header click
            linterHeader.addEventListener('click', function (e) {
                if (e.target.closest('.arch-help-btn, #preset-select, label[for="preset-select"]')) return;
                if (savedLinterH <= COLLAPSED_LINTER_H + 8) {
                    applyLinterHeight(EXPANDED_LINTER_H);
                } else {
                    applyLinterHeight(COLLAPSED_LINTER_H);
                }
                try { localStorage.setItem(STORAGE_KEY_LINTER, String(savedLinterH)); } catch (err) {}
            });

            // --- VERTICAL SPLITTER (Pointer + Touch) ---
            var draggingV = false;
            var lastTapV = 0;

            vSplitter.addEventListener('pointerdown', function (e) {
                if (!isDesktopSplit()) return;
                var now = Date.now();
                if (now - lastTapV < 300) {
                    applyLeftWidth(DEFAULT_RATIO);
                    try { localStorage.setItem(STORAGE_KEY_RATIO, String(DEFAULT_RATIO)); } catch (err) {}
                    lastTapV = 0;
                    return;
                }
                lastTapV = now;

                draggingV = true;
                vSplitter.classList.add('is-dragging');
                document.body.classList.add('resizing-col');
                if (vSplitter.setPointerCapture) {
                    try { vSplitter.setPointerCapture(e.pointerId); } catch (err) {}
                }
                e.preventDefault();
            });

            vSplitter.addEventListener('pointermove', function (e) {
                if (!draggingV) return;
                var rect = mainEl.getBoundingClientRect();
                if (rect.width <= 0) return;
                applyLeftWidth((e.clientX - rect.left) / rect.width);
            });

            function endV(e) {
                if (!draggingV) return;
                draggingV = false;
                vSplitter.classList.remove('is-dragging');
                document.body.classList.remove('resizing-col');
                if (e && vSplitter.releasePointerCapture) {
                    try { vSplitter.releasePointerCapture(e.pointerId); } catch (err) {}
                }
                try { localStorage.setItem(STORAGE_KEY_RATIO, String(savedRatio)); } catch (err) {}
            }
            vSplitter.addEventListener('pointerup', endV);
            vSplitter.addEventListener('pointercancel', endV);

            // Prevent iOS/Android Safari scroll/rubber-banding while touching vertical splitter
            vSplitter.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
            vSplitter.addEventListener('touchmove', function (e) {
                if (draggingV) e.preventDefault();
            }, { passive: false });

            // --- HORIZONTAL SPLITTER (Pointer + Touch) ---
            var draggingH = false;
            var lastTapH = 0;

            hSplitter.addEventListener('pointerdown', function (e) {
                var now = Date.now();
                if (now - lastTapH < 300) {
                    applyLinterHeight(COLLAPSED_LINTER_H);
                    try { localStorage.setItem(STORAGE_KEY_LINTER, String(COLLAPSED_LINTER_H)); } catch (err) {}
                    lastTapH = 0;
                    return;
                }
                lastTapH = now;

                draggingH = true;
                hSplitter.classList.add('is-dragging');
                document.body.classList.add('resizing-row');
                if (hSplitter.setPointerCapture) {
                    try { hSplitter.setPointerCapture(e.pointerId); } catch (err) {}
                }
                e.preventDefault();
            });

            hSplitter.addEventListener('pointermove', function (e) {
                if (!draggingH) return;
                var colRect = leftPanel.getBoundingClientRect();
                applyLinterHeight(colRect.bottom - e.clientY);
            });

            function endH(e) {
                if (!draggingH) return;
                draggingH = false;
                hSplitter.classList.remove('is-dragging');
                document.body.classList.remove('resizing-row');
                if (e && hSplitter.releasePointerCapture) {
                    try { hSplitter.releasePointerCapture(e.pointerId); } catch (err) {}
                }
                try { localStorage.setItem(STORAGE_KEY_LINTER, String(savedLinterH)); } catch (err) {}
            }
            hSplitter.addEventListener('pointerup', endH);
            hSplitter.addEventListener('pointercancel', endH);

            // Prevent iOS/Android Safari scroll/rubber-banding while touching horizontal splitter
            hSplitter.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
            hSplitter.addEventListener('touchmove', function (e) {
                if (draggingH) e.preventDefault();
            }, { passive: false });

            window.addEventListener('resize', function () {
                applyLeftWidth(savedRatio);
                applyLinterHeight(savedLinterH);
            });

            applyLeftWidth(savedRatio);
            applyLinterHeight(savedLinterH);
            updateLinterForDiagnostics(cpu.assembled.diagnostics);
        })();
        document.getElementById('app-header').inert = false;
        document.getElementById('workspace-main').inert = false;
        document.getElementById('session-loading').classList.add('hidden');
        if (sessionError) reportEditorSessionError(sessionError);
    });
})();
