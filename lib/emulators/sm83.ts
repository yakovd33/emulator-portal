export interface Sm83Diagnostic {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

export interface Sm83Instruction {
    addr: number;
    line: number;
    op: string;
    args: string[];
    raw: string;
    size: number;
}

export interface AssembledSm83 {
    ok: boolean;
    instructions: Sm83Instruction[];
    addrToInst: Record<number, Sm83Instruction>;
    labels: Record<string, number>;
    bytes: Record<number, number>;
    diagnostics: Sm83Diagnostic[];
    startAddr: number;
    totalBytes: number;
}

export interface Sm83Flags {
    Z: boolean; // Zero (bit 7)
    N: boolean; // Subtract (bit 6)
    H: boolean; // Half-Carry (bit 5)
    C: boolean; // Carry (bit 4)
}

export interface Sm83Joypad {
    right: boolean;
    left: boolean;
    up: boolean;
    down: boolean;
    a: boolean;
    b: boolean;
    select: boolean;
    start: boolean;
}

export interface Sm83State {
    A: number;
    B: number;
    C: number;
    D: number;
    E: number;
    H: number;
    L: number;
    SP: number;
    PC: number;
    flags: Sm83Flags;
    ime: boolean;
    memory: Uint8Array; // 64KB address space
    joypad: Sm83Joypad;
    serialOutput: string;
    divCounter: number;
    timaCounter: number;
    lyCounter: number;
    cycles: number;
    halted: boolean;
    lastInst: Sm83Instruction | null;
    lastChangedReg: string | null;
    lastChangedMem: number | null;
    program: AssembledSm83;
}

export const SM83_IO = {
    JOYP: 0xff00,
    SB: 0xff01,
    SC: 0xff02,
    DIV: 0xff04,
    TIMA: 0xff05,
    TMA: 0xff06,
    TAC: 0xff07,
    LCDC: 0xff40,
    STAT: 0xff41,
    SCY: 0xff42,
    SCX: 0xff43,
    LY: 0xff44,
    BGP: 0xff47,
    OBP0: 0xff48
} as const;

export const ISA_SM83 = [
    { mnemonic: 'LD r, r\' / n', category: 'Load', flags: '—', desc: 'Load 8-bit immediate or register into A, B, C, D, E, H, or L.' },
    { mnemonic: 'LD rr, nn', category: 'Load', flags: '—', desc: 'Load 16-bit immediate into BC, DE, HL, or SP.' },
    { mnemonic: 'LD (HL+), A / LDI', category: 'Load', flags: '—', desc: 'SM83 auto-increment store/load through HL (also LD (HL-), A / LDD).' },
    { mnemonic: 'LDH (n), A / LDH A, (n)', category: 'Load', flags: '—', desc: 'Fast High-RAM / I/O access at $FF00 + n (or $FF00 + C).' },
    { mnemonic: 'ADD / ADC / SUB / SBC', category: 'Arithmetic', flags: 'Z N H C', desc: '8-bit accumulator addition/subtraction with or without Carry.' },
    { mnemonic: 'INC / DEC r / rr', category: 'Arithmetic', flags: 'Z N H', desc: 'Increment or decrement an 8-bit register, (HL), or 16-bit pair.' },
    { mnemonic: 'ADD HL, rr', category: 'Arithmetic', flags: 'N=0 H C', desc: '16-bit addition into HL (sets H and C).' },
    { mnemonic: 'AND / OR / XOR / CP', category: 'Logic', flags: 'Z N H C', desc: 'Bitwise logic or compare against accumulator A.' },
    { mnemonic: 'SWAP r', category: 'SM83 Bit', flags: 'Z 0 0 0', desc: 'SM83 signature instruction: swaps upper and lower 4-bit nibbles.' },
    { mnemonic: 'RLCA / RRCA / SLA / SRL', category: 'SM83 Bit', flags: 'Z 0 0 C', desc: 'Rotate or shift bits through Carry.' },
    { mnemonic: 'BIT / SET / RES b, r', category: 'SM83 Bit', flags: 'Z 0 1 —', desc: 'Test, set, or clear bit b (0–7) of a register or (HL).' },
    { mnemonic: 'JP / JR [cc,] target', category: 'Branch', flags: '—', desc: 'Absolute or relative jump, optionally conditional on Z, NZ, C, NC.' },
    { mnemonic: 'CALL / RET / RETI', category: 'Branch', flags: '—', desc: 'Call subroutine or return using the SP stack.' },
    { mnemonic: 'PUSH / POP rr', category: 'Stack', flags: '— (AF)', desc: 'Push or pop 16-bit register pairs (AF, BC, DE, HL).' },
    { mnemonic: 'DI / EI / HALT / NOP', category: 'Control', flags: '—', desc: 'Disable/enable interrupts, halt CPU, or no-operation.' }
];

export const PRESETS_SM83: Record<string, { label: string; code: string }> = {
    gem_hunt: {
        label: 'Play: Gem Hunt',
        code: `; GEM HUNT: collect five gems with the D-pad.
; The gems across the top show your score. Reset to play again.
        .ORG $0100
        LD A, $93
        LDH ($40), A
        LD A, $E4
        LDH ($47), A
        LDH ($48), A
        LD HL, TILES
        LD DE, $8010
        LD B, 32
COPY:
        LD A, (HL+)
        LD (DE), A
        INC DE
        DEC B
        JR NZ, COPY
        ; Player and gem sprites, OAM coordinates include the hardware offset.
        LD A, 80
        LD ($FE00), A
        LD A, 40
        LD ($FE01), A
        LD A, 1
        LD ($FE02), A
        LD A, 80
        LD ($FE04), A
        LD A, 120
        LD ($FE05), A
        LD A, 2
        LD ($FE06), A
        XOR A
        LD ($C000), A
LOOP:
        LD A, $20
        LDH ($00), A
        LDH A, ($00)
        CPL
        LD B, A
        BIT 0, B
        JR Z, LEFT
        LD A, ($FE01)
        CP 160
        JR NC, LEFT
        INC A
        LD ($FE01), A
LEFT:
        BIT 1, B
        JR Z, UP
        LD A, ($FE01)
        CP 8
        JR Z, UP
        DEC A
        LD ($FE01), A
UP:
        BIT 2, B
        JR Z, DOWN
        LD A, ($FE00)
        CP 24
        JR Z, DOWN
        DEC A
        LD ($FE00), A
DOWN:
        BIT 3, B
        JR Z, CHECK
        LD A, ($FE00)
        CP 152
        JR NC, CHECK
        INC A
        LD ($FE00), A
CHECK:
        ; Collision when both coordinate differences are less than 8.
        LD A, ($FE01)
        LD B, A
        LD A, ($FE05)
        SUB B
        ADD A, 7
        CP 15
        JR NC, WAIT
        LD A, ($FE00)
        LD B, A
        LD A, ($FE04)
        SUB B
        ADD A, 7
        CP 15
        JR NC, WAIT
        LD A, ($C000)
        INC A
        LD ($C000), A
        LD C, A
        ; Mark one more gem in the top row.
        LD HL, $9800
SCORE:
        INC HL
        DEC C
        JR NZ, SCORE
        LD A, 2
        LD (HL), A
        LD A, ($C000)
        CP 5
        JR Z, WIN
        ; Move the gem between two distant locations.
        BIT 0, A
        JR Z, GEM_RIGHT
        LD A, 32
        LD ($FE05), A
        LD A, 40
        LD ($FE04), A
        JR WAIT
GEM_RIGHT:
        LD A, 136
        LD ($FE05), A
        LD A, 128
        LD ($FE04), A
WAIT:
        LD B, 12
DELAY:
        DEC B
        JR NZ, DELAY
        JP LOOP
WIN:
        LD A, $57         ; 'W' over the serial debug port
        LD ($C001), A
        LDH ($01), A
        LD A, $81
        LDH ($02), A
        HALT
TILES:
        ; Player
        .DB $3C,$3C,$7E,$42,$FF,$81,$DB,$A5
        .DB $FF,$81,$E7,$99,$7E,$42,$3C,$3C
        ; Gem
        .DB $18,$18,$3C,$24,$7E,$42,$FF,$81
        .DB $FF,$81,$7E,$42,$3C,$24,$18,$18`
    },
    meteor_dodge: {
        label: 'Play: Meteor Dodge',
        code: `; METEOR DODGE: move left/right to dodge five falling meteors.
; Gems across the top show dodges. Reset after a hit or victory.
        .ORG $0100
        LD A, $93
        LDH ($40), A
        LD A, $E4
        LDH ($47), A
        LDH ($48), A
        LD HL, TILES
        LD DE, $8010
        LD B, 32
COPY:
        LD A, (HL+)
        LD (DE), A
        INC DE
        DEC B
        JR NZ, COPY
        LD A, 144
        LD ($FE00), A
        LD A, 80
        LD ($FE01), A
        LD A, 1
        LD ($FE02), A
        LD A, 24
        LD ($FE04), A
        LD A, 80
        LD ($FE05), A
        LD A, 2
        LD ($FE06), A
        XOR A
        LD ($C000), A
LOOP:
        LD A, $20
        LDH ($00), A
        LDH A, ($00)
        CPL
        LD B, A
        BIT 0, B
        JR Z, LEFT
        LD A, ($FE01)
        CP 160
        JR NC, LEFT
        INC A
        LD ($FE01), A
LEFT:
        BIT 1, B
        JR Z, FALL
        LD A, ($FE01)
        CP 8
        JR Z, FALL
        DEC A
        LD ($FE01), A
FALL:
        LD A, ($FE04)
        INC A
        LD ($FE04), A
        CP 137
        JR C, WAIT
        CP 152
        JR NC, DODGED
        LD A, ($FE01)
        LD B, A
        LD A, ($FE05)
        SUB B
        ADD A, 7
        CP 15
        JR C, HIT
        JR WAIT
DODGED:
        LD A, ($C000)
        INC A
        LD ($C000), A
        LD C, A
        LD HL, $9800
SCORE:
        INC HL
        DEC C
        JR NZ, SCORE
        LD A, 2
        LD (HL), A
        LD A, ($C000)
        CP 5
        JR Z, WIN
        ; Alternate meteor lanes.
        BIT 0, A
        JR Z, RIGHT_LANE
        LD A, 40
        JR SET_LANE
RIGHT_LANE:
        LD A, 120
SET_LANE:
        LD ($FE05), A
        LD A, 24
        LD ($FE04), A
WAIT:
        LD B, 12
DELAY:
        DEC B
        JR NZ, DELAY
        JP LOOP
HIT:
        LD A, $58         ; 'X' = hit
        JR REPORT
WIN:
        LD A, $57         ; 'W' = win
REPORT:
        LD ($C001), A
        LDH ($01), A
        LD A, $81
        LDH ($02), A
        HALT
TILES:
        ; Ship
        .DB $18,$18,$3C,$24,$3C,$24,$7E,$42
        .DB $7E,$42,$FF,$81,$DB,$A5,$18,$18
        ; Meteor
        .DB $3C,$3C,$7E,$42,$DB,$A5,$FF,$81
        .DB $BD,$C3,$FF,$81,$7E,$42,$3C,$3C`
    },
    snake: {
        label: 'Play: Snake',
        code: `; SNAKE: steer with the D-pad, eat food to grow, and avoid walls and yourself.
; Start pauses/resumes. Ten food items win; Reset starts a new game.
        .ORG $0100
        LD A, $93
        LDH ($40), A
        LD A, $E4
        LDH ($47), A
        LDH ($48), A

        ; Tile 1 = wall, tile 2 = food/score, tile 3 = snake.
        LD HL, TILES
        LD DE, $8010
        LD B, 48
COPY_TILES:
        LD A, (HL+)
        LD (DE), A
        INC DE
        DEC B
        JR NZ, COPY_TILES

        ; Draw the top and bottom edges of the board.
        LD HL, $9800
        LD B, 20
        TOP_EDGE:
        LD A, 1
        LD (HL+), A
        DEC B
        JR NZ, TOP_EDGE
        LD HL, $9A20
        LD B, 20
        BOTTOM_EDGE:
        LD A, 1
        LD (HL+), A
        DEC B
        JR NZ, BOTTOM_EDGE

        ; Draw both side walls for the 16 rows between the edges.
        LD HL, $9820
        LD DE, 19
        LD B, 16
        SIDE_EDGES:
        LD A, 1
        LD (HL), A
        ADD HL, DE
        LD (HL), A
        LD DE, 13
        ADD HL, DE
        LD DE, 19
        DEC B
        JR NZ, SIDE_EDGES

        ; The first three OAM entries are the head and two body segments.
        LD A, 80
        LD ($FE00), A
        LD ($FE01), A
        LD A, 3
        LD ($FE02), A
        LD A, 80
        LD ($FE04), A
        LD A, 72
        LD ($FE05), A
        LD A, 3
        LD ($FE06), A
        LD A, 80
        LD ($FE08), A
        LD A, 64
        LD ($FE09), A
        LD A, 3
        LD ($FE0A), A
        LD A, 2
        LD ($FE7A), A

        ; Game state: length, direction, score, previous Start, food index, pause.
        LD HL, $C000
        LD B, 7
        CLEAR_STATE:
        XOR A
        LD (HL+), A
        DEC B
        JR NZ, CLEAR_STATE
        LD A, 3
        LD ($C000), A
        CALL PLACE_FOOD

LOOP:
        ; Toggle pause only on a fresh Start press.
        LD A, $10
        LDH ($00), A
        LDH A, ($00)
        CPL
        BIT 3, A
        JR Z, START_RELEASED
        LD A, ($C003)
        CP 1
        JR Z, START_CHECKED
        LD A, 1
        LD ($C003), A
        LD A, ($C006)
        XOR 1
        LD ($C006), A
        JR START_CHECKED
        START_RELEASED:
        XOR A
        LD ($C003), A
        START_CHECKED:
        LD A, ($C006)
        CP 0
        JR NZ, PAUSE_WAIT

        ; Read the active-low D-pad and reject 180-degree turns.
        LD A, $20
        LDH ($00), A
        LDH A, ($00)
        CPL
        LD B, A
        BIT 0, B
        JR Z, TRY_LEFT
        LD A, ($C001)
        CP 2
        JR Z, TRY_LEFT
        XOR A
        LD ($C001), A
        JR MOVE_SNAKE
        TRY_LEFT:
        BIT 1, B
        JR Z, TRY_UP
        LD A, ($C001)
        CP 0
        JR Z, TRY_UP
        LD A, 2
        LD ($C001), A
        JR MOVE_SNAKE
        TRY_UP:
        BIT 2, B
        JR Z, TRY_DOWN
        LD A, ($C001)
        CP 1
        JR Z, TRY_DOWN
        LD A, 3
        LD ($C001), A
        JR MOVE_SNAKE
        TRY_DOWN:
        BIT 3, B
        JR Z, MOVE_SNAKE
        LD A, ($C001)
        CP 3
        JR Z, MOVE_SNAKE
        LD A, 1
        LD ($C001), A

MOVE_SNAKE:
        ; Save the old tail, then copy segments from tail toward the head.
        LD A, ($C000)
        DEC A
        JR Z, MOVE_HEAD
        LD C, A
        LD A, ($C000)
        SUB 2
        LD B, A
        LD HL, $FE00
        LD DE, $FE04
        FIND_TAIL:
        INC HL
        INC HL
        INC HL
        INC HL
        INC DE
        INC DE
        INC DE
        INC DE
        DEC B
        JR NZ, FIND_TAIL
        LD A, (DE)
        LD ($C010), A
        INC DE
        LD A, (DE)
        LD ($C011), A
        DEC DE
        COPY_SEGMENT:
        LD B, 4
        COPY_SEGMENT_BYTE:
        LD A, (HL)
        LD (DE), A
        INC HL
        INC DE
        DEC B
        JR NZ, COPY_SEGMENT_BYTE
        DEC C
        JR Z, MOVE_HEAD
        DEC HL
        DEC HL
        DEC HL
        DEC HL
        DEC HL
        DEC HL
        DEC HL
        DEC HL
        DEC DE
        DEC DE
        DEC DE
        DEC DE
        DEC DE
        DEC DE
        DEC DE
        DEC DE
        JR COPY_SEGMENT

MOVE_HEAD:
        LD A, ($C001)
        CP 0
        JR NZ, MOVE_DOWN
        LD A, ($FE01)
        CP 152
        JR NC, GAME_OVER
        ADD A, 8
        LD ($FE01), A
        JR CHECK_BODY
        MOVE_DOWN:
        CP 1
        JR NZ, MOVE_LEFT
        LD A, ($FE00)
        CP 136
        JR NC, GAME_OVER
        ADD A, 8
        LD ($FE00), A
        JR CHECK_BODY
        MOVE_LEFT:
        CP 2
        JR NZ, MOVE_UP
        LD A, ($FE01)
        CP 16
        JR Z, GAME_OVER
        SUB 8
        LD ($FE01), A
        JR CHECK_BODY
        MOVE_UP:
        LD A, ($FE00)
        CP 32
        JR Z, GAME_OVER
        SUB 8
        LD ($FE00), A

CHECK_BODY:
        ; Compare the new head position with every body segment.
        LD A, ($FE01)
        LD D, A
        LD A, ($FE00)
        LD E, A
        LD HL, $FE04
        LD A, ($C000)
        DEC A
        LD C, A
        CHECK_SEGMENT:
        LD A, (HL)
        CP E
        JR NZ, NEXT_SEGMENT
        INC HL
        LD A, (HL)
        CP D
        JR Z, GAME_OVER
        NEXT_SEGMENT:
        INC HL
        INC HL
        INC HL
        DEC C
        JR NZ, CHECK_SEGMENT

        ; Eat the food when the head reaches its OAM coordinates.
        LD A, ($FE00)
        LD B, A
        LD A, ($FE78)
        CP B
        JR NZ, MOVE_DELAY
        LD A, ($FE01)
        LD B, A
        LD A, ($FE79)
        CP B
        JR NZ, MOVE_DELAY
        CALL EAT_FOOD

MOVE_DELAY:
        LD B, 180
        DELAY:
        DEC B
        JR NZ, DELAY
        JP LOOP

PAUSE_WAIT:
        LD B, 180
        PAUSE_DELAY:
        DEC B
        JR NZ, PAUSE_DELAY
        JP LOOP

EAT_FOOD:
        ; Add one score icon to the top of the playfield.
        LD A, ($C002)
        INC A
        LD ($C002), A
        LD C, A
        LD HL, $9821
        SCORE_ICON:
        DEC C
        JR Z, SCORE_ICON_DONE
        INC HL
        JR SCORE_ICON
        SCORE_ICON_DONE:
        LD A, 2
        LD (HL), A

        ; Grow into the old tail position and update the body length.
        LD A, ($C000)
        LD C, A
        LD HL, $FE00
        APPEND_POINTER:
        INC HL
        INC HL
        INC HL
        INC HL
        DEC C
        JR NZ, APPEND_POINTER
        LD A, ($C010)
        LD (HL+), A
        LD A, ($C011)
        LD (HL+), A
        LD A, 3
        LD (HL+), A
        XOR A
        LD (HL), A
        LD A, ($C000)
        INC A
        LD ($C000), A
        LD A, ($C002)
        CP 10
        JR Z, WIN

        ; Choose the next free position from a deterministic food sequence.
        LD A, ($C004)
        INC A
        CP 20
        JR NZ, SAVE_FOOD_INDEX
        XOR A
        SAVE_FOOD_INDEX:
        LD ($C004), A
        CALL PLACE_FOOD
        RET

PLACE_FOOD:
        ; Skip a food location if the snake already occupies it.
        TRY_FOOD:
        LD A, ($C004)
        ADD A, A
        LD E, A
        LD D, 0
        LD HL, FOOD_TABLE
        ADD HL, DE
        LD A, (HL+)
        LD ($C010), A
        LD A, (HL)
        LD ($C011), A
        LD HL, $FE00
        LD A, ($C000)
        LD C, A
        CHECK_FOOD_SEGMENT:
        LD A, (HL)
        LD B, A
        LD A, ($C010)
        CP B
        JR NZ, NEXT_FOOD_SEGMENT
        INC HL
        LD A, (HL)
        LD B, A
        LD A, ($C011)
        CP B
        JR Z, FOOD_OCCUPIED
        NEXT_FOOD_SEGMENT:
        INC HL
        INC HL
        INC HL
        DEC C
        JR NZ, CHECK_FOOD_SEGMENT
        LD A, ($C010)
        LD ($FE78), A
        LD A, ($C011)
        LD ($FE79), A
        RET
        FOOD_OCCUPIED:
        LD A, ($C004)
        INC A
        CP 20
        JR NZ, SAVE_NEXT_FOOD
        XOR A
        SAVE_NEXT_FOOD:
        LD ($C004), A
        JP TRY_FOOD

GAME_OVER:
        LD A, $58
        JR REPORT_RESULT
WIN:
        LD A, $57
        REPORT_RESULT:
        LD ($C001), A
        LDH ($01), A
        LD A, $81
        LDH ($02), A
        HALT

TILES:
        ; Wall: solid dark tile.
        .DB $FF,$FF,$FF,$FF,$FF,$FF,$FF,$FF
        .DB $FF,$FF,$FF,$FF,$FF,$FF,$FF,$FF
        ; Food: diamond.
        .DB $18,$18,$3C,$24,$7E,$42,$FF,$81
        .DB $FF,$81,$7E,$42,$3C,$24,$18,$18
        ; Snake: rounded checker pattern.
        .DB $3C,$3C,$7E,$7E,$FF,$FF,$FF,$FF
        .DB $FF,$FF,$FF,$FF,$7E,$7E,$3C,$3C

FOOD_TABLE:
        ; Y, X pairs, in Game Boy OAM coordinates.
        .DB 80,112, 112,112, 48,48, 64,136, 120,72
        .DB 96,32, 40,144, 72,64, 104,120, 128,40
        .DB 56,152, 112,24, 40,96, 136,56, 88,128
        .DB 64,32, 120,144, 48,80, 128,104, 80,40`
    },
    tile_smiley: {
        label: 'VRAM 2bpp Tile & BG Map',
        code: `; Game Boy Sharp SM83 — Draw 8x8 2bpp Tile into VRAM
; Copies a smiley tile to VRAM $8010 (tile #1)
; and stamps a border pattern onto BG Map $9800
        .ORG $0100

        LD   A, $91         ; LCD ON, BG ON, $8000 tile data
        LDH  ($40), A       ; Write LCDC ($FF40)
        LD   A, $E4         ; Palette 11 10 01 00
        LDH  ($47), A       ; Write BGP ($FF47)

        ; Copy 16-byte 2bpp tile to VRAM $8010 (Tile #1)
        LD   HL, TILE_SMILEY
        LD   DE, $8010
        LD   B, 16
COPY_TILE:
        LD   A, (HL+)       ; SM83 auto-increment load
        LD   (DE), A
        INC  DE
        DEC  B
        JR   NZ, COPY_TILE

        ; Stamp 8 smiley tiles across row 2 of BG Map ($9842)
        LD   HL, $9842
        LD   B, 8
        LD   A, 1           ; Tile index #1
STAMP_ROW:
        LD   (HL+), A
        INC  HL             ; Leave 1 blank tile gap
        DEC  B
        JR   NZ, STAMP_ROW

        HALT

TILE_SMILEY:
        .DB $3C, $3C, $42, $7E, $A5, $FF, $81, $FF
        .DB $A5, $FF, $99, $FF, $42, $7E, $3C, $3C`
    },
    oam_sprites: {
        label: 'OAM Sprite Table Demo',
        code: `; Game Boy Sharp SM83 — OAM Sprite Placement
; Writes a diamond 2bpp tile to $8020 (Tile #2)
; and configures 4 sprites in OAM ($FE00..$FE0F)
        .ORG $0100

        LD   A, $93         ; LCD + BG + OBJ enabled
        LDH  ($40), A
        LD   A, $E4
        LDH  ($47), A

        ; Load 16-byte diamond tile into VRAM $8020 (Tile #2)
        LD   HL, TILE_GEM
        LD   DE, $8020
        LD   B, 16
LOAD_GEM:
        LD   A, (HL+)
        LD   (DE), A
        INC  DE
        DEC  B
        JR   NZ, LOAD_GEM

        ; Place 4 sprites diagonally in OAM ($FE00)
        LD   HL, $FE00
        LD   B, 4
        LD   C, 32          ; Start Y = 32
        LD   D, 32          ; Start X = 32
MAKE_OAM:
        LD   A, C
        LD   (HL+), A       ; Sprite Y
        LD   A, D
        LD   (HL+), A       ; Sprite X
        LD   A, 2
        LD   (HL+), A       ; Tile #2
        XOR  A
        LD   (HL+), A       ; Attributes = 0
        LD   A, C
        ADD  A, 16
        LD   C, A
        LD   A, D
        ADD  A, 24
        LD   D, A
        DEC  B
        JR   NZ, MAKE_OAM

        HALT

TILE_GEM:
        .DB $18, $18, $3C, $24, $7E, $42, $FF, $81
        .DB $FF, $81, $7E, $42, $3C, $24, $18, $18`
    },
    swap_nibbles: {
        label: 'SWAP, LDI & HRAM Copy',
        code: `; SM83 Signature Instructions: SWAP, LDI, LDD, LDH
; Swaps nibbles of each byte in SRC and stores in HRAM $FF80
        .ORG $0100

        LD   HL, SRC_BYTES
        LD   C, $80         ; HRAM offset $FF80
        LD   B, 4
NEXT_BYTE:
        LD   A, (HL+)       ; Load & increment HL
        SWAP A              ; Swap upper & lower 4 bits
        LDH  (C), A         ; Store to $FF00 + C
        INC  C
        DEC  B
        JR   NZ, NEXT_BYTE

        LDH  A, ($80)       ; Read back first swapped byte ($A1 -> $1A)
        HALT

SRC_BYTES:
        .DB $A1, $B2, $C3, $D4`
    },
    joypad_input: {
        label: 'Joypad P1/JOYP Polling',
        code: `; Read Game Boy Joypad ($FF00) D-Pad & Action Buttons
; Toggle buttons in the Joypad panel, then Step/Run!
        .ORG $0100

        ; Select D-Pad (bit 4 = 0, bit 5 = 1 => $20)
        LD   A, $20
        LDH  ($00), A
        LDH  A, ($00)       ; Lower 4 bits = active-low D-Pad
        CPL                 ; Invert so pressed = 1
        AND  $0F
        SWAP A              ; Move D-Pad to upper nibble
        LD   B, A

        ; Select Action buttons (bit 5 = 0, bit 4 = 1 => $10)
        LD   A, $10
        LDH  ($00), A
        LDH  A, ($00)
        CPL
        AND  $0F
        OR   B              ; Combine [Down Up Left Right | Start Sel B A]
        LDH  ($80), A       ; Save combined state to HRAM $FF80
        HALT`
    },
    timer_counter: {
        label: 'Hardware Timer (TAC/TIMA)',
        code: `; Configure SM83 Hardware Timer (TMA=$F0, TAC=$05)
; Loops while TIMA ticks and stores final DIV/TIMA in WRAM
        .ORG $0100

        LD   A, $F0
        LDH  ($06), A       ; TMA reload = $F0
        LD   A, $F0
        LDH  ($05), A       ; TIMA start = $F0
        LD   A, $05         ; Enable timer, fastest clock
        LDH  ($07), A       ; TAC = $05

        LD   B, 16
WAIT_LOOP:
        NOP
        DEC  B
        JR   NZ, WAIT_LOOP

        LDH  A, ($05)       ; Read TIMA
        LD   ($C000), A     ; Store TIMA in WRAM $C000
        LDH  A, ($04)       ; Read DIV
        LD   ($C001), A     ; Store DIV in WRAM $C001
        HALT`
    }
};

export function packFlags(f: Sm83Flags): number {
    return (f.Z ? 0x80 : 0) | (f.N ? 0x40 : 0) | (f.H ? 0x20 : 0) | (f.C ? 0x10 : 0);
}

export function unpackFlags(byte: number): Sm83Flags {
    return {
        Z: (byte & 0x80) !== 0,
        N: (byte & 0x40) !== 0,
        H: (byte & 0x20) !== 0,
        C: (byte & 0x10) !== 0
    };
}

function parseNumber(raw: string, labels: Record<string, number>, equs: Record<string, number>): number | null {
    const s = raw.trim();
    if (!s) return null;
    const upper = s.toUpperCase();
    if (upper in equs) return equs[upper];
    if (upper in labels) return labels[upper];
    if (s.startsWith('$')) {
        const v = parseInt(s.slice(1), 16);
        return Number.isNaN(v) ? null : v;
    }
    if (s.startsWith('0x') || s.startsWith('0X')) {
        const v = parseInt(s.slice(2), 16);
        return Number.isNaN(v) ? null : v;
    }
    if (s.startsWith('%')) {
        const v = parseInt(s.slice(1), 2);
        return Number.isNaN(v) ? null : v;
    }
    if (/^[0-9][0-9A-Fa-f]*[Hh]$/.test(s)) {
        return parseInt(s.slice(0, -1), 16);
    }
    if (/^-?\d+$/.test(s)) {
        return parseInt(s, 10);
    }
    return null;
}

function splitArgs(raw: string): string[] {
    const out: string[] = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
            if (cur.trim()) out.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

const VALID_OPS = new Set([
    'LD', 'LDI', 'LDD', 'LDH',
    'ADD', 'ADC', 'SUB', 'SBC', 'AND', 'OR', 'XOR', 'CP',
    'INC', 'DEC', 'DAA', 'CPL', 'CCF', 'SCF',
    'RLCA', 'RRCA', 'RLA', 'RRA', 'RLC', 'RRC', 'RL', 'RR', 'SLA', 'SRA', 'SRL', 'SWAP',
    'BIT', 'SET', 'RES',
    'JP', 'JR', 'CALL', 'RET', 'RETI', 'RST',
    'PUSH', 'POP', 'DI', 'EI', 'NOP', 'HALT', 'STOP'
]);

function estimateSize(op: string, args: string[]): number {
    if (['RLC', 'RRC', 'RL', 'RR', 'SLA', 'SRA', 'SRL', 'SWAP', 'BIT', 'SET', 'RES'].includes(op)) return 2;
    if (op === 'LDH') return args.some(a => a.toUpperCase() === '(C)') ? 1 : 2;
    if (op === 'JR') return 2;
    if (op === 'JP' || op === 'CALL') return args[0]?.toUpperCase() === '(HL)' ? 1 : 3;
    if (op === 'LD') {
        const a0 = (args[0] || '').toUpperCase();
        const a1 = (args[1] || '').toUpperCase();
        if (['BC', 'DE', 'HL', 'SP'].includes(a0) && !['HL', 'SP'].includes(a1)) return 3;
        if ((a0.startsWith('(') && !['(HL)', '(HL+)', '(HL-)', '(BC)', '(DE)', '(C)'].includes(a0)) ||
            (a1.startsWith('(') && !['(HL)', '(HL+)', '(HL-)', '(BC)', '(DE)', '(C)'].includes(a1))) return 3;
        if (!['A', 'B', 'C', 'D', 'E', 'H', 'L', '(HL)', '(HL+)', '(HL-)', '(BC)', '(DE)', 'HL', 'SP'].includes(a1)) return 2;
        return 1;
    }
    if (['ADD', 'ADC', 'SUB', 'SBC', 'AND', 'OR', 'XOR', 'CP'].includes(op)) {
        const last = (args[args.length - 1] || '').toUpperCase();
        if (!['A', 'B', 'C', 'D', 'E', 'H', 'L', '(HL)', 'BC', 'DE', 'HL', 'SP'].includes(last)) return 2;
    }
    return 1;
}

export function assembleSm83(source: string): AssembledSm83 {
    const lines = source.split(/\r?\n/);
    const diagnostics: Sm83Diagnostic[] = [];
    const labels: Record<string, number> = {};
    const equs: Record<string, number> = {};
    const bytes: Record<number, number> = {};

    interface RawEntry {
        line: number;
        addr: number;
        kind: 'inst' | 'db' | 'dw';
        op: string;
        args: string[];
        raw: string;
        size: number;
    }

    const entries: RawEntry[] = [];
    let pc = 0x0100;
    let startAddr: number | null = null;

    // Pass 1: collect labels, EQUs, and addresses
    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const noComment = lines[i].split(';')[0].trim();
        if (!noComment) continue;

        let rest = noComment;

        // Check EQU: NAME EQU val
        const equMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(?:EQU|\.EQU)\s+(.+)$/i);
        if (equMatch) {
            const val = parseNumber(equMatch[2], labels, equs);
            if (val === null) {
                diagnostics.push({ line: lineNum, severity: 'error', message: `Invalid EQU value "${equMatch[2]}"` });
            } else {
                equs[equMatch[1].toUpperCase()] = val;
            }
            continue;
        }

        // Check label:
        const lblMatch = rest.match(/^([A-Za-z_.][A-Za-z0-9_.]*):(.*)$/);
        if (lblMatch) {
            const name = lblMatch[1].toUpperCase();
            labels[name] = pc;
            rest = lblMatch[2].trim();
            if (!rest) continue;
        }

        const tokMatch = rest.match(/^([A-Za-z.][A-Za-z0-9_.]*)(?:\s+(.*))?$/);
        if (!tokMatch) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Syntax error: "${rest}"` });
            continue;
        }

        const op = tokMatch[1].toUpperCase();
        const argStr = (tokMatch[2] || '').trim();
        const args = argStr ? splitArgs(argStr) : [];

        if (op === 'ORG' || op === '.ORG') {
            const val = parseNumber(args[0] || '', labels, equs);
            if (val === null || val < 0 || val > 0xffff) {
                diagnostics.push({ line: lineNum, severity: 'error', message: `Invalid .ORG address "${argStr}"` });
            } else {
                pc = val;
            }
            continue;
        }

        if (op === 'DB' || op === '.DB' || op === 'DEFB') {
            if (args.length === 0) {
                diagnostics.push({ line: lineNum, severity: 'error', message: '.DB requires at least one byte' });
                continue;
            }
            entries.push({ line: lineNum, addr: pc, kind: 'db', op, args, raw: rest, size: args.length });
            pc = (pc + args.length) & 0xffff;
            continue;
        }

        if (op === 'DW' || op === '.DW' || op === 'DEFW') {
            if (args.length === 0) {
                diagnostics.push({ line: lineNum, severity: 'error', message: '.DW requires at least one word' });
                continue;
            }
            entries.push({ line: lineNum, addr: pc, kind: 'dw', op, args, raw: rest, size: args.length * 2 });
            pc = (pc + args.length * 2) & 0xffff;
            continue;
        }

        if (!VALID_OPS.has(op)) {
            diagnostics.push({ line: lineNum, severity: 'error', message: `Unknown SM83 opcode "${op}"` });
            continue;
        }

        if (startAddr === null) startAddr = pc;
        const size = estimateSize(op, args);
        entries.push({ line: lineNum, addr: pc, kind: 'inst', op, args, raw: rest, size });
        pc = (pc + size) & 0xffff;
    }

    // Pass 2: validate operands & emit data bytes
    const instructions: Sm83Instruction[] = [];
    const addrToInst: Record<number, Sm83Instruction> = {};
    let totalBytes = 0;

    for (const entry of entries) {
        totalBytes += entry.size;
        if (entry.kind === 'db') {
            entry.args.forEach((a, idx) => {
                const v = parseNumber(a, labels, equs);
                if (v === null) {
                    diagnostics.push({ line: entry.line, severity: 'error', message: `Undefined byte value "${a}"` });
                } else {
                    bytes[(entry.addr + idx) & 0xffff] = v & 0xff;
                }
            });
            continue;
        }
        if (entry.kind === 'dw') {
            entry.args.forEach((a, idx) => {
                const v = parseNumber(a, labels, equs);
                if (v === null) {
                    diagnostics.push({ line: entry.line, severity: 'error', message: `Undefined word value "${a}"` });
                } else {
                    bytes[(entry.addr + idx * 2) & 0xffff] = v & 0xff;
                    bytes[(entry.addr + idx * 2 + 1) & 0xffff] = (v >> 8) & 0xff;
                }
            });
            continue;
        }

        // Validate jump/branch targets
        if (['JP', 'JR', 'CALL'].includes(entry.op)) {
            const targetArg = entry.args[entry.args.length - 1] || '';
            if (targetArg.toUpperCase() !== '(HL)') {
                const v = parseNumber(targetArg, labels, equs);
                if (v === null) {
                    diagnostics.push({ line: entry.line, severity: 'error', message: `Undefined target label "${targetArg}"` });
                }
            }
        }

        const inst: Sm83Instruction = {
            addr: entry.addr,
            line: entry.line,
            op: entry.op,
            args: entry.args,
            raw: entry.raw,
            size: entry.size
        };
        instructions.push(inst);
        addrToInst[entry.addr] = inst;
        // Write placeholder opcode bytes in ROM for hex viewer visibility
        for (let b = 0; b < entry.size; b++) {
            bytes[(entry.addr + b) & 0xffff] = b === 0 ? 0x00 : 0x00;
        }
    }

    return {
        ok: diagnostics.filter(d => d.severity === 'error').length === 0,
        instructions,
        addrToInst,
        labels,
        bytes,
        diagnostics,
        startAddr: startAddr ?? 0x0100,
        totalBytes
    };
}

export function createInitialSm83State(program: AssembledSm83): Sm83State {
    const memory = new Uint8Array(65536);
    for (const [addrStr, val] of Object.entries(program.bytes)) {
        memory[Number(addrStr) & 0xffff] = val & 0xff;
    }
    // Power-on DMG defaults
    memory[SM83_IO.JOYP] = 0xcf;
    memory[SM83_IO.LCDC] = 0x91;
    memory[SM83_IO.BGP] = 0xfc;
    memory[SM83_IO.OBP0] = 0xe4;

    return {
        A: 0x01,
        B: 0x00,
        C: 0x13,
        D: 0x00,
        E: 0xd8,
        H: 0x01,
        L: 0x4d,
        SP: 0xfffe,
        PC: program.startAddr,
        flags: { Z: true, N: false, H: true, C: true },
        ime: false,
        memory,
        joypad: {
            right: false, left: false, up: false, down: false,
            a: false, b: false, select: false, start: false
        },
        serialOutput: '',
        divCounter: 0,
        timaCounter: 0,
        lyCounter: 0,
        cycles: 0,
        halted: false,
        lastInst: null,
        lastChangedReg: null,
        lastChangedMem: null,
        program
    };
}

export function cloneSm83State(s: Sm83State): Sm83State {
    return {
        ...s,
        flags: { ...s.flags },
        joypad: { ...s.joypad },
        memory: new Uint8Array(s.memory)
    };
}

function readJoyp(s: Sm83State): number {
    const sel = s.memory[SM83_IO.JOYP] & 0x30;
    let low = 0x0f;
    // Bit 4 = 0 selects D-Pad
    if ((sel & 0x10) === 0) {
        if (s.joypad.right) low &= ~0x01;
        if (s.joypad.left) low &= ~0x02;
        if (s.joypad.up) low &= ~0x04;
        if (s.joypad.down) low &= ~0x08;
    }
    // Bit 5 = 0 selects Action buttons
    if ((sel & 0x20) === 0) {
        if (s.joypad.a) low &= ~0x01;
        if (s.joypad.b) low &= ~0x02;
        if (s.joypad.select) low &= ~0x04;
        if (s.joypad.start) low &= ~0x08;
    }
    return 0xc0 | sel | low;
}

function readMem(s: Sm83State, addr: number): number {
    const a = addr & 0xffff;
    if (a === SM83_IO.JOYP) return readJoyp(s);
    return s.memory[a];
}

function writeMem(s: Sm83State, addr: number, val: number) {
    const a = addr & 0xffff;
    const v = val & 0xff;
    if (a === SM83_IO.JOYP) {
        s.memory[a] = (s.memory[a] & 0xcf) | (v & 0x30);
    } else if (a === SM83_IO.SC && (v & 0x81) === 0x81) {
        // Model an immediately completed internal-clock transfer without a link cable.
        s.serialOutput = (s.serialOutput + String.fromCharCode(s.memory[SM83_IO.SB])).slice(-4096);
        s.memory[a] = v & 0x7f;
    } else if (a === SM83_IO.DIV) {
        s.memory[a] = 0;
        s.divCounter = 0;
    } else {
        s.memory[a] = v;
    }
    s.lastChangedMem = a;
}

function getPair(s: Sm83State, pair: string): number {
    switch (pair.toUpperCase()) {
        case 'AF': return (s.A << 8) | packFlags(s.flags);
        case 'BC': return (s.B << 8) | s.C;
        case 'DE': return (s.D << 8) | s.E;
        case 'HL': return (s.H << 8) | s.L;
        case 'SP': return s.SP;
        default: return 0;
    }
}

function setPair(s: Sm83State, pair: string, val: number) {
    const v = val & 0xffff;
    const hi = (v >> 8) & 0xff;
    const lo = v & 0xff;
    switch (pair.toUpperCase()) {
        case 'AF': s.A = hi; s.flags = unpackFlags(lo); s.lastChangedReg = 'AF'; break;
        case 'BC': s.B = hi; s.C = lo; s.lastChangedReg = 'BC'; break;
        case 'DE': s.D = hi; s.E = lo; s.lastChangedReg = 'DE'; break;
        case 'HL': s.H = hi; s.L = lo; s.lastChangedReg = 'HL'; break;
        case 'SP': s.SP = v; s.lastChangedReg = 'SP'; break;
    }
}

function getReg8(s: Sm83State, r: string): number | null {
    switch (r.toUpperCase()) {
        case 'A': return s.A;
        case 'B': return s.B;
        case 'C': return s.C;
        case 'D': return s.D;
        case 'E': return s.E;
        case 'H': return s.H;
        case 'L': return s.L;
        case '(HL)': return readMem(s, (s.H << 8) | s.L);
        default: return null;
    }
}

function setReg8(s: Sm83State, r: string, val: number) {
    const v = val & 0xff;
    const u = r.toUpperCase();
    switch (u) {
        case 'A': s.A = v; s.lastChangedReg = 'AF'; break;
        case 'B': s.B = v; s.lastChangedReg = 'BC'; break;
        case 'C': s.C = v; s.lastChangedReg = 'BC'; break;
        case 'D': s.D = v; s.lastChangedReg = 'DE'; break;
        case 'E': s.E = v; s.lastChangedReg = 'DE'; break;
        case 'H': s.H = v; s.lastChangedReg = 'HL'; break;
        case 'L': s.L = v; s.lastChangedReg = 'HL'; break;
        case '(HL)': writeMem(s, (s.H << 8) | s.L, v); break;
    }
}

function evalCond(s: Sm83State, cond: string): boolean {
    switch (cond.toUpperCase()) {
        case 'Z': return s.flags.Z;
        case 'NZ': return !s.flags.Z;
        case 'C': return s.flags.C;
        case 'NC': return !s.flags.C;
        default: return true;
    }
}

function resolveVal(s: Sm83State, expr: string): number {
    const v = parseNumber(expr, s.program.labels, {});
    return v ?? 0;
}

function advanceTimers(s: Sm83State, cycles: number) {
    // DIV increments every 16 cycles in this educational sim for visible stepping
    s.divCounter += cycles;
    while (s.divCounter >= 16) {
        s.divCounter -= 16;
        s.memory[SM83_IO.DIV] = (s.memory[SM83_IO.DIV] + 1) & 0xff;
    }

    // TIMA increments when TAC bit 2 is set
    const tac = s.memory[SM83_IO.TAC];
    if ((tac & 0x04) !== 0) {
        const divTable = [64, 4, 16, 32];
        const period = divTable[tac & 0x03];
        s.timaCounter += cycles;
        while (s.timaCounter >= period) {
            s.timaCounter -= period;
            const next = s.memory[SM83_IO.TIMA] + 1;
            if (next > 0xff) {
                s.memory[SM83_IO.TIMA] = s.memory[SM83_IO.TMA];
            } else {
                s.memory[SM83_IO.TIMA] = next;
            }
        }
    }

    // Advance LY scanline (0..153)
    s.lyCounter += cycles;
    if (s.lyCounter >= 4) {
        s.lyCounter -= 4;
        s.memory[SM83_IO.LY] = (s.memory[SM83_IO.LY] + 1) % 154;
    }
}

export function stepSm83(prev: Sm83State): Sm83State {
    if (prev.halted) return prev;
    const s = cloneSm83State(prev);
    s.lastChangedReg = null;
    s.lastChangedMem = null;

    const inst = s.program.addrToInst[s.PC];
    if (!inst) {
        s.halted = true;
        return s;
    }

    s.lastInst = inst;
    const nextPc = (s.PC + inst.size) & 0xffff;
    s.PC = nextPc;
    let cyc = 4;

    const { op, args } = inst;
    const a0 = args[0] ?? '';
    const a1 = args[1] ?? '';
    const u0 = a0.toUpperCase();
    const u1 = a1.toUpperCase();

    const readOperand8 = (expr: string): number => {
        const regVal = getReg8(s, expr);
        if (regVal !== null) return regVal;
        return resolveVal(s, expr) & 0xff;
    };

    const doAdd = (val: number, withCarry: boolean) => {
        const carry = withCarry && s.flags.C ? 1 : 0;
        const sum = s.A + val + carry;
        s.flags.H = ((s.A & 0x0f) + (val & 0x0f) + carry) > 0x0f;
        s.flags.C = sum > 0xff;
        s.flags.N = false;
        s.A = sum & 0xff;
        s.flags.Z = s.A === 0;
        s.lastChangedReg = 'AF';
    };

    const doSub = (val: number, withCarry: boolean, store: boolean) => {
        const carry = withCarry && s.flags.C ? 1 : 0;
        const diff = s.A - val - carry;
        s.flags.H = (s.A & 0x0f) < ((val & 0x0f) + carry);
        s.flags.C = diff < 0;
        s.flags.N = true;
        const res = diff & 0xff;
        s.flags.Z = res === 0;
        if (store) {
            s.A = res;
            s.lastChangedReg = 'AF';
        }
    };

    switch (op) {
        case 'NOP':
            break;
        case 'HALT':
        case 'STOP':
            s.halted = true;
            break;
        case 'DI':
            s.ime = false;
            break;
        case 'EI':
            s.ime = true;
            break;

        case 'LDI': {
            const hl = getPair(s, 'HL');
            if (u0 === '(HL)') {
                writeMem(s, hl, s.A);
            } else {
                s.A = readMem(s, hl);
                s.lastChangedReg = 'AF';
            }
            setPair(s, 'HL', hl + 1);
            cyc = 8;
            break;
        }
        case 'LDD': {
            const hl = getPair(s, 'HL');
            if (u0 === '(HL)') {
                writeMem(s, hl, s.A);
            } else {
                s.A = readMem(s, hl);
                s.lastChangedReg = 'AF';
            }
            setPair(s, 'HL', hl - 1);
            cyc = 8;
            break;
        }
        case 'LDH': {
            if (u0 === '(C)') {
                writeMem(s, 0xff00 | s.C, s.A);
            } else if (u1 === '(C)') {
                s.A = readMem(s, 0xff00 | s.C);
                s.lastChangedReg = 'AF';
            } else if (u0.startsWith('(') && u0.endsWith(')')) {
                const inner = a0.slice(1, -1).trim();
                const off = resolveVal(s, inner) & 0xff;
                writeMem(s, 0xff00 | off, s.A);
            } else if (u1.startsWith('(') && u1.endsWith(')')) {
                const inner = a1.slice(1, -1).trim();
                const off = resolveVal(s, inner) & 0xff;
                s.A = readMem(s, 0xff00 | off);
                s.lastChangedReg = 'AF';
            }
            cyc = 12;
            break;
        }
        case 'LD': {
            // Auto-increment / auto-decrement HL forms
            if (u0 === '(HL+)' || u0 === '(HLI)') {
                const hl = getPair(s, 'HL');
                writeMem(s, hl, readOperand8(a1));
                setPair(s, 'HL', hl + 1);
                cyc = 8;
            } else if (u0 === '(HL-)' || u0 === '(HLD)') {
                const hl = getPair(s, 'HL');
                writeMem(s, hl, readOperand8(a1));
                setPair(s, 'HL', hl - 1);
                cyc = 8;
            } else if (u1 === '(HL+)' || u1 === '(HLI)') {
                const hl = getPair(s, 'HL');
                setReg8(s, a0, readMem(s, hl));
                setPair(s, 'HL', hl + 1);
                cyc = 8;
            } else if (u1 === '(HL-)' || u1 === '(HLD)') {
                const hl = getPair(s, 'HL');
                setReg8(s, a0, readMem(s, hl));
                setPair(s, 'HL', hl - 1);
                cyc = 8;
            } else if (['BC', 'DE', 'HL', 'SP'].includes(u0)) {
                if (u0 === 'SP' && u1 === 'HL') {
                    setPair(s, 'SP', getPair(s, 'HL'));
                    cyc = 8;
                } else {
                    setPair(s, u0, resolveVal(s, a1));
                    cyc = 12;
                }
            } else if (u0 === '(BC)' || u0 === '(DE)') {
                writeMem(s, getPair(s, u0.slice(1, -1)), readOperand8(a1));
                cyc = 8;
            } else if (u1 === '(BC)' || u1 === '(DE)') {
                setReg8(s, a0, readMem(s, getPair(s, u1.slice(1, -1))));
                cyc = 8;
            } else if (u0 === '(HL)') {
                writeMem(s, getPair(s, 'HL'), readOperand8(a1));
                cyc = 8;
            } else if (u1 === '(HL)') {
                setReg8(s, a0, readMem(s, getPair(s, 'HL')));
                cyc = 8;
            } else if (u0.startsWith('(') && u0.endsWith(')')) {
                const addr = resolveVal(s, a0.slice(1, -1));
                if (u1 === 'SP') {
                    writeMem(s, addr, s.SP & 0xff);
                    writeMem(s, addr + 1, (s.SP >> 8) & 0xff);
                    cyc = 20;
                } else {
                    writeMem(s, addr, readOperand8(a1));
                    cyc = 16;
                }
            } else if (u1.startsWith('(') && u1.endsWith(')')) {
                const addr = resolveVal(s, a1.slice(1, -1));
                setReg8(s, a0, readMem(s, addr));
                cyc = 16;
            } else {
                setReg8(s, a0, readOperand8(a1));
                cyc = getReg8(s, a1) !== null ? 4 : 8;
            }
            break;
        }

        case 'ADD': {
            if (u0 === 'HL') {
                const hl = getPair(s, 'HL');
                const v = getPair(s, u1);
                const sum = hl + v;
                s.flags.N = false;
                s.flags.H = ((hl & 0x0fff) + (v & 0x0fff)) > 0x0fff;
                s.flags.C = sum > 0xffff;
                setPair(s, 'HL', sum);
                cyc = 8;
            } else if (u0 === 'SP') {
                const e = (resolveVal(s, a1) << 24) >> 24;
                const sp = s.SP;
                s.flags.Z = false;
                s.flags.N = false;
                s.flags.H = ((sp & 0x0f) + (e & 0x0f)) > 0x0f;
                s.flags.C = ((sp & 0xff) + (e & 0xff)) > 0xff;
                s.SP = (sp + e) & 0xffff;
                s.lastChangedReg = 'SP';
                cyc = 16;
            } else {
                const src = args.length === 2 ? a1 : a0;
                doAdd(readOperand8(src), false);
            }
            break;
        }
        case 'ADC': {
            const src = args.length === 2 ? a1 : a0;
            doAdd(readOperand8(src), true);
            break;
        }
        case 'SUB': {
            const src = args.length === 2 ? a1 : a0;
            doSub(readOperand8(src), false, true);
            break;
        }
        case 'SBC': {
            const src = args.length === 2 ? a1 : a0;
            doSub(readOperand8(src), true, true);
            break;
        }
        case 'CP': {
            const src = args.length === 2 ? a1 : a0;
            doSub(readOperand8(src), false, false);
            break;
        }
        case 'AND': {
            const src = args.length === 2 ? a1 : a0;
            s.A = (s.A & readOperand8(src)) & 0xff;
            s.flags = { Z: s.A === 0, N: false, H: true, C: false };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'OR': {
            const src = args.length === 2 ? a1 : a0;
            s.A = (s.A | readOperand8(src)) & 0xff;
            s.flags = { Z: s.A === 0, N: false, H: false, C: false };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'XOR': {
            const src = args.length === 2 ? a1 : a0;
            s.A = (s.A ^ readOperand8(src)) & 0xff;
            s.flags = { Z: s.A === 0, N: false, H: false, C: false };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'INC': {
            if (['BC', 'DE', 'HL', 'SP'].includes(u0)) {
                setPair(s, u0, getPair(s, u0) + 1);
                cyc = 8;
            } else {
                const v = readOperand8(a0);
                const res = (v + 1) & 0xff;
                s.flags.Z = res === 0;
                s.flags.N = false;
                s.flags.H = (v & 0x0f) === 0x0f;
                setReg8(s, a0, res);
            }
            break;
        }
        case 'DEC': {
            if (['BC', 'DE', 'HL', 'SP'].includes(u0)) {
                setPair(s, u0, getPair(s, u0) - 1);
                cyc = 8;
            } else {
                const v = readOperand8(a0);
                const res = (v - 1) & 0xff;
                s.flags.Z = res === 0;
                s.flags.N = true;
                s.flags.H = (v & 0x0f) === 0;
                setReg8(s, a0, res);
            }
            break;
        }
        case 'CPL':
            s.A = (~s.A) & 0xff;
            s.flags.N = true;
            s.flags.H = true;
            s.lastChangedReg = 'AF';
            break;
        case 'SCF':
            s.flags.N = false;
            s.flags.H = false;
            s.flags.C = true;
            break;
        case 'CCF':
            s.flags.N = false;
            s.flags.H = false;
            s.flags.C = !s.flags.C;
            break;
        case 'DAA': {
            let a = s.A;
            if (!s.flags.N) {
                if (s.flags.C || a > 0x99) { a += 0x60; s.flags.C = true; }
                if (s.flags.H || (a & 0x0f) > 0x09) { a += 0x06; }
            } else {
                if (s.flags.C) a -= 0x60;
                if (s.flags.H) a -= 0x06;
            }
            s.A = a & 0xff;
            s.flags.Z = s.A === 0;
            s.flags.H = false;
            s.lastChangedReg = 'AF';
            break;
        }

        // Bit / Shift / SWAP
        case 'SWAP': {
            const v = readOperand8(a0);
            const res = ((v & 0x0f) << 4) | ((v & 0xf0) >> 4);
            s.flags = { Z: res === 0, N: false, H: false, C: false };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'RLCA': {
            const c = (s.A >> 7) & 1;
            s.A = ((s.A << 1) | c) & 0xff;
            s.flags = { Z: false, N: false, H: false, C: c === 1 };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'RRCA': {
            const c = s.A & 1;
            s.A = ((s.A >> 1) | (c << 7)) & 0xff;
            s.flags = { Z: false, N: false, H: false, C: c === 1 };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'RLA': {
            const oldC = s.flags.C ? 1 : 0;
            const c = (s.A >> 7) & 1;
            s.A = ((s.A << 1) | oldC) & 0xff;
            s.flags = { Z: false, N: false, H: false, C: c === 1 };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'RRA': {
            const oldC = s.flags.C ? 1 : 0;
            const c = s.A & 1;
            s.A = ((s.A >> 1) | (oldC << 7)) & 0xff;
            s.flags = { Z: false, N: false, H: false, C: c === 1 };
            s.lastChangedReg = 'AF';
            break;
        }
        case 'SLA': {
            const v = readOperand8(a0);
            const c = (v >> 7) & 1;
            const res = (v << 1) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'SRA': {
            const v = readOperand8(a0);
            const c = v & 1;
            const res = ((v >> 1) | (v & 0x80)) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'SRL': {
            const v = readOperand8(a0);
            const c = v & 1;
            const res = (v >> 1) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'RLC': {
            const v = readOperand8(a0);
            const c = (v >> 7) & 1;
            const res = ((v << 1) | c) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'RRC': {
            const v = readOperand8(a0);
            const c = v & 1;
            const res = ((v >> 1) | (c << 7)) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'RL': {
            const v = readOperand8(a0);
            const oldC = s.flags.C ? 1 : 0;
            const c = (v >> 7) & 1;
            const res = ((v << 1) | oldC) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'RR': {
            const v = readOperand8(a0);
            const oldC = s.flags.C ? 1 : 0;
            const c = v & 1;
            const res = ((v >> 1) | (oldC << 7)) & 0xff;
            s.flags = { Z: res === 0, N: false, H: false, C: c === 1 };
            setReg8(s, a0, res);
            cyc = 8;
            break;
        }
        case 'BIT': {
            const bit = resolveVal(s, a0) & 7;
            const v = readOperand8(a1);
            s.flags.Z = ((v >> bit) & 1) === 0;
            s.flags.N = false;
            s.flags.H = true;
            cyc = 8;
            break;
        }
        case 'SET': {
            const bit = resolveVal(s, a0) & 7;
            const v = readOperand8(a1);
            setReg8(s, a1, v | (1 << bit));
            cyc = 8;
            break;
        }
        case 'RES': {
            const bit = resolveVal(s, a0) & 7;
            const v = readOperand8(a1);
            setReg8(s, a1, v & ~(1 << bit));
            cyc = 8;
            break;
        }

        // Control Flow & Stack
        case 'JP': {
            if (u0 === '(HL)') {
                s.PC = getPair(s, 'HL');
                cyc = 4;
            } else if (args.length === 2) {
                if (evalCond(s, a0)) {
                    s.PC = resolveVal(s, a1) & 0xffff;
                    cyc = 16;
                } else {
                    cyc = 12;
                }
            } else {
                s.PC = resolveVal(s, a0) & 0xffff;
                cyc = 16;
            }
            break;
        }
        case 'JR': {
            if (args.length === 2) {
                if (evalCond(s, a0)) {
                    s.PC = resolveVal(s, a1) & 0xffff;
                    cyc = 12;
                } else {
                    cyc = 8;
                }
            } else {
                s.PC = resolveVal(s, a0) & 0xffff;
                cyc = 12;
            }
            break;
        }
        case 'CALL': {
            const taken = args.length === 2 ? evalCond(s, a0) : true;
            if (taken) {
                const target = resolveVal(s, args[args.length - 1]) & 0xffff;
                s.SP = (s.SP - 1) & 0xffff;
                writeMem(s, s.SP, (nextPc >> 8) & 0xff);
                s.SP = (s.SP - 1) & 0xffff;
                writeMem(s, s.SP, nextPc & 0xff);
                s.PC = target;
                cyc = 24;
            } else {
                cyc = 12;
            }
            break;
        }
        case 'RET':
        case 'RETI': {
            if (op === 'RETI') s.ime = true;
            const taken = args.length === 1 ? evalCond(s, a0) : true;
            if (taken) {
                const lo = readMem(s, s.SP);
                s.SP = (s.SP + 1) & 0xffff;
                const hi = readMem(s, s.SP);
                s.SP = (s.SP + 1) & 0xffff;
                s.PC = (hi << 8) | lo;
                cyc = 16;
            } else {
                cyc = 8;
            }
            break;
        }
        case 'RST': {
            const target = resolveVal(s, a0) & 0x38;
            s.SP = (s.SP - 1) & 0xffff;
            writeMem(s, s.SP, (nextPc >> 8) & 0xff);
            s.SP = (s.SP - 1) & 0xffff;
            writeMem(s, s.SP, nextPc & 0xff);
            s.PC = target;
            cyc = 16;
            break;
        }
        case 'PUSH': {
            const v = getPair(s, u0);
            s.SP = (s.SP - 1) & 0xffff;
            writeMem(s, s.SP, (v >> 8) & 0xff);
            s.SP = (s.SP - 1) & 0xffff;
            writeMem(s, s.SP, v & 0xff);
            s.lastChangedReg = 'SP';
            cyc = 16;
            break;
        }
        case 'POP': {
            const lo = readMem(s, s.SP);
            s.SP = (s.SP + 1) & 0xffff;
            const hi = readMem(s, s.SP);
            s.SP = (s.SP + 1) & 0xffff;
            setPair(s, u0, (hi << 8) | lo);
            cyc = 12;
            break;
        }
    }

    s.cycles += cyc;
    advanceTimers(s, cyc);
    return s;
}
