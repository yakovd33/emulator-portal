export type GateType =
    | 'INPUT'
    | 'CLOCK'
    | 'AND'
    | 'OR'
    | 'XOR'
    | 'NAND'
    | 'NOR'
    | 'NOT'
    | 'MUX'
    | 'DFF'
    | 'OUTPUT';

export interface LogicNode {
    id: string;
    type: GateType;
    label: string;
    x: number;
    y: number;
    value: 0 | 1;      // Current output value (for INPUT/CLOCK this is the driven state)
    q?: 0 | 1;         // Stored state for DFF
    prevClk?: 0 | 1;   // Previous clock for rising-edge DFF detection
}

export interface LogicWire {
    id: string;
    from: string;
    to: string;
    toPort: number; // 0 = A/D/in, 1 = B/CLK, 2 = SEL (for MUX)
}

export interface LogicCircuit {
    nodes: LogicNode[];
    wires: LogicWire[];
    clockCycles: number;
}

export interface TruthTableResult {
    inputLabels: string[];
    outputLabels: string[];
    rows: Array<{ inputs: (0 | 1)[]; outputs: (0 | 1)[] }>;
}

export function getPortLabels(type: GateType): string[] {
    switch (type) {
        case 'INPUT':
        case 'CLOCK':
            return [];
        case 'NOT':
        case 'OUTPUT':
            return ['IN'];
        case 'MUX':
            return ['D0', 'D1', 'S'];
        case 'DFF':
            return ['D', 'CLK'];
        default:
            return ['A', 'B'];
    }
}

export function evaluateCircuit(circuit: LogicCircuit): LogicCircuit {
    const nodes: LogicNode[] = circuit.nodes.map(n => ({ ...n }));
    const nodeMap = new Map<string, LogicNode>();
    for (const n of nodes) nodeMap.set(n.id, n);

    const getInput = (nodeId: string, port: number): 0 | 1 => {
        const wire = circuit.wires.find(w => w.to === nodeId && w.toPort === port);
        if (!wire) return 0;
        const src = nodeMap.get(wire.from);
        return src ? src.value : 0;
    };

    // First handle rising edges on DFFs before combinational settle
    for (const n of nodes) {
        if (n.type === 'DFF') {
            const d = getInput(n.id, 0);
            const clk = getInput(n.id, 1);
            const prev = n.prevClk ?? 0;
            if (prev === 0 && clk === 1) {
                n.q = d;
            }
            n.prevClk = clk;
            n.value = n.q ?? 0;
        }
    }

    // Iterate combinational propagation until stable (max 16 passes)
    for (let pass = 0; pass < 16; pass++) {
        let changed = false;
        for (const n of nodes) {
            if (n.type === 'INPUT' || n.type === 'CLOCK' || n.type === 'DFF') continue;
            const a = getInput(n.id, 0);
            const b = getInput(n.id, 1);
            const c = getInput(n.id, 2);
            let next: 0 | 1 = 0;

            switch (n.type) {
                case 'AND': next = (a & b) as 0 | 1; break;
                case 'OR': next = (a | b) as 0 | 1; break;
                case 'XOR': next = (a ^ b) as 0 | 1; break;
                case 'NAND': next = ((a & b) ^ 1) as 0 | 1; break;
                case 'NOR': next = ((a | b) ^ 1) as 0 | 1; break;
                case 'NOT': next = (a ^ 1) as 0 | 1; break;
                case 'MUX': next = c === 1 ? b : a; break;
                case 'OUTPUT': next = a; break;
            }
            if (next !== n.value) {
                n.value = next;
                changed = true;
            }
        }
        if (!changed) break;
    }

    return { ...circuit, nodes };
}

export function pulseClock(circuit: LogicCircuit): LogicCircuit {
    // Rising edge: set all CLOCK nodes to 1, evaluate, then set to 0 and evaluate
    const rising: LogicCircuit = {
        ...circuit,
        nodes: circuit.nodes.map(n => n.type === 'CLOCK' ? { ...n, value: 1 as const } : { ...n }),
        clockCycles: circuit.clockCycles + 1
    };
    const afterRise = evaluateCircuit(rising);
    const falling: LogicCircuit = {
        ...afterRise,
        nodes: afterRise.nodes.map(n => n.type === 'CLOCK' ? { ...n, value: 0 as const } : { ...n })
    };
    return evaluateCircuit(falling);
}

export function generateTruthTable(circuit: LogicCircuit): TruthTableResult {
    const inputs = circuit.nodes.filter(n => n.type === 'INPUT');
    const outputs = circuit.nodes.filter(n => n.type === 'OUTPUT');
    const limitedInputs = inputs.slice(0, 4);
    const totalRows = 1 << limitedInputs.length;
    const rows: Array<{ inputs: (0 | 1)[]; outputs: (0 | 1)[] }> = [];

    for (let mask = 0; mask < totalRows; mask++) {
        const inputVals: (0 | 1)[] = [];
        const testNodes = circuit.nodes.map(n => {
            const idx = limitedInputs.findIndex(inp => inp.id === n.id);
            if (idx !== -1) {
                const bit = ((mask >> (limitedInputs.length - 1 - idx)) & 1) as 0 | 1;
                inputVals[idx] = bit;
                return { ...n, value: bit };
            }
            return { ...n };
        });
        const evaluated = evaluateCircuit({ ...circuit, nodes: testNodes });
        const outVals = outputs.map(o => (evaluated.nodes.find(n => n.id === o.id)?.value ?? 0) as 0 | 1);
        rows.push({ inputs: inputVals, outputs: outVals });
    }

    return {
        inputLabels: limitedInputs.map(n => n.label),
        outputLabels: outputs.map(n => n.label),
        rows
    };
}

export const PRESETS_LOGIC: Record<string, { label: string; description: string; circuit: LogicCircuit }> = {
    full_adder: {
        label: '1-Bit Full Adder',
        description: 'SUM = A ⊕ B ⊕ Cin, Cout = (A·B) + (Cin·(A⊕B))',
        circuit: evaluateCircuit({
            clockCycles: 0,
            nodes: [
                { id: 'in_a', type: 'INPUT', label: 'A', x: 50, y: 60, value: 1 },
                { id: 'in_b', type: 'INPUT', label: 'B', x: 50, y: 150, value: 1 },
                { id: 'in_c', type: 'INPUT', label: 'Cin', x: 50, y: 240, value: 0 },
                { id: 'xor1', type: 'XOR', label: 'XOR1', x: 210, y: 80, value: 0 },
                { id: 'and1', type: 'AND', label: 'AND1', x: 210, y: 185, value: 0 },
                { id: 'xor2', type: 'XOR', label: 'XOR2', x: 380, y: 95, value: 0 },
                { id: 'and2', type: 'AND', label: 'AND2', x: 380, y: 210, value: 0 },
                { id: 'or1', type: 'OR', label: 'OR1', x: 530, y: 195, value: 0 },
                { id: 'out_s', type: 'OUTPUT', label: 'SUM', x: 670, y: 95, value: 0 },
                { id: 'out_c', type: 'OUTPUT', label: 'Cout', x: 670, y: 195, value: 0 }
            ],
            wires: [
                { id: 'w1', from: 'in_a', to: 'xor1', toPort: 0 },
                { id: 'w2', from: 'in_b', to: 'xor1', toPort: 1 },
                { id: 'w3', from: 'in_a', to: 'and1', toPort: 0 },
                { id: 'w4', from: 'in_b', to: 'and1', toPort: 1 },
                { id: 'w5', from: 'xor1', to: 'xor2', toPort: 0 },
                { id: 'w6', from: 'in_c', to: 'xor2', toPort: 1 },
                { id: 'w7', from: 'xor1', to: 'and2', toPort: 0 },
                { id: 'w8', from: 'in_c', to: 'and2', toPort: 1 },
                { id: 'w9', from: 'and1', to: 'or1', toPort: 0 },
                { id: 'w10', from: 'and2', to: 'or1', toPort: 1 },
                { id: 'w11', from: 'xor2', to: 'out_s', toPort: 0 },
                { id: 'w12', from: 'or1', to: 'out_c', toPort: 0 }
            ]
        })
    },
    half_adder: {
        label: 'Half Adder (XOR + AND)',
        description: 'Adds two 1-bit inputs into SUM and CARRY outputs.',
        circuit: evaluateCircuit({
            clockCycles: 0,
            nodes: [
                { id: 'in_a', type: 'INPUT', label: 'A', x: 80, y: 90, value: 1 },
                { id: 'in_b', type: 'INPUT', label: 'B', x: 80, y: 200, value: 0 },
                { id: 'xor1', type: 'XOR', label: 'XOR', x: 310, y: 90, value: 0 },
                { id: 'and1', type: 'AND', label: 'AND', x: 310, y: 200, value: 0 },
                { id: 'out_s', type: 'OUTPUT', label: 'SUM', x: 560, y: 90, value: 0 },
                { id: 'out_c', type: 'OUTPUT', label: 'CARRY', x: 560, y: 200, value: 0 }
            ],
            wires: [
                { id: 'w1', from: 'in_a', to: 'xor1', toPort: 0 },
                { id: 'w2', from: 'in_b', to: 'xor1', toPort: 1 },
                { id: 'w3', from: 'in_a', to: 'and1', toPort: 0 },
                { id: 'w4', from: 'in_b', to: 'and1', toPort: 1 },
                { id: 'w5', from: 'xor1', to: 'out_s', toPort: 0 },
                { id: 'w6', from: 'and1', to: 'out_c', toPort: 0 }
            ]
        })
    },
    mux_2to1: {
        label: '2-to-1 Multiplexer',
        description: 'Selects D0 when S=0 or D1 when S=1.',
        circuit: evaluateCircuit({
            clockCycles: 0,
            nodes: [
                { id: 'in_d0', type: 'INPUT', label: 'D0', x: 70, y: 65, value: 1 },
                { id: 'in_d1', type: 'INPUT', label: 'D1', x: 70, y: 155, value: 0 },
                { id: 'in_s', type: 'INPUT', label: 'SEL', x: 70, y: 245, value: 0 },
                { id: 'mux1', type: 'MUX', label: 'MUX 2:1', x: 330, y: 145, value: 0 },
                { id: 'out_y', type: 'OUTPUT', label: 'Y', x: 580, y: 145, value: 0 }
            ],
            wires: [
                { id: 'w1', from: 'in_d0', to: 'mux1', toPort: 0 },
                { id: 'w2', from: 'in_d1', to: 'mux1', toPort: 1 },
                { id: 'w3', from: 'in_s', to: 'mux1', toPort: 2 },
                { id: 'w4', from: 'mux1', to: 'out_y', toPort: 0 }
            ]
        })
    },
    dff_toggle: {
        label: 'Clocked D-FF Divider (÷2)',
        description: 'D-Flip-Flop with inverted feedback (/Q → D) toggles on every clock pulse.',
        circuit: evaluateCircuit({
            clockCycles: 0,
            nodes: [
                { id: 'clk', type: 'CLOCK', label: 'CLK', x: 70, y: 190, value: 0 },
                { id: 'dff1', type: 'DFF', label: 'D-FF', x: 290, y: 140, value: 0, q: 0, prevClk: 0 },
                { id: 'not1', type: 'NOT', label: 'INV', x: 290, y: 50, value: 1 },
                { id: 'out_q', type: 'OUTPUT', label: 'Q', x: 560, y: 140, value: 0 },
                { id: 'out_nq', type: 'OUTPUT', label: '/Q', x: 560, y: 50, value: 1 }
            ],
            wires: [
                { id: 'w1', from: 'not1', to: 'dff1', toPort: 0 },
                { id: 'w2', from: 'clk', to: 'dff1', toPort: 1 },
                { id: 'w3', from: 'dff1', to: 'not1', toPort: 0 },
                { id: 'w4', from: 'dff1', to: 'out_q', toPort: 0 },
                { id: 'w5', from: 'not1', to: 'out_nq', toPort: 0 }
            ]
        })
    },
    nand_xor: {
        label: 'Universal NAND → XOR',
        description: 'Classic 4-NAND gate construction implementing A XOR B.',
        circuit: evaluateCircuit({
            clockCycles: 0,
            nodes: [
                { id: 'in_a', type: 'INPUT', label: 'A', x: 50, y: 80, value: 1 },
                { id: 'in_b', type: 'INPUT', label: 'B', x: 50, y: 220, value: 0 },
                { id: 'n1', type: 'NAND', label: 'NAND1', x: 200, y: 150, value: 0 },
                { id: 'n2', type: 'NAND', label: 'NAND2', x: 360, y: 80, value: 0 },
                { id: 'n3', type: 'NAND', label: 'NAND3', x: 360, y: 220, value: 0 },
                { id: 'n4', type: 'NAND', label: 'NAND4', x: 520, y: 150, value: 0 },
                { id: 'out_x', type: 'OUTPUT', label: 'A⊕B', x: 660, y: 150, value: 0 }
            ],
            wires: [
                { id: 'w1', from: 'in_a', to: 'n1', toPort: 0 },
                { id: 'w2', from: 'in_b', to: 'n1', toPort: 1 },
                { id: 'w3', from: 'in_a', to: 'n2', toPort: 0 },
                { id: 'w4', from: 'n1', to: 'n2', toPort: 1 },
                { id: 'w5', from: 'n1', to: 'n3', toPort: 0 },
                { id: 'w6', from: 'in_b', to: 'n3', toPort: 1 },
                { id: 'w7', from: 'n2', to: 'n4', toPort: 0 },
                { id: 'w8', from: 'n3', to: 'n4', toPort: 1 },
                { id: 'w9', from: 'n4', to: 'out_x', toPort: 0 }
            ]
        })
    }
};
