import { convertIpv4, inspectMac, ipv4Subnet, ipv6Subnet, planVlsm } from '../../../lib/network-utilities';
import { compareText, convertEpoch, convertJson, cronRuns, formatJson, testRegex } from '../../../lib/web-utilities';
import type { WebToolId } from '../../../lib/web-tool-pages';

import { engineeringPages, isEngineeringTool, type EngineeringId } from '../../../lib/engineering-pages';

const calculators = {
    'ipv4-subnet': ipv4Subnet, 'vlsm-planner': planVlsm, 'ipv6-subnet': ipv6Subnet, 'ipv4-converter': convertIpv4,
    'mac-address': inspectMac, 'json-formatter': formatJson, 'json-converter': convertJson, 'regex-tester': testRegex,
    'cron-parser': cronRuns, 'epoch-converter': convertEpoch, 'text-diff': compareText
} satisfies Record<WebToolId, unknown>;

self.onmessage = async ({ data }: MessageEvent<{ id: WebToolId | EngineeringId; values: string[] }>) => {
    try {
        const { id, values } = data;
        const results = isEngineeringTool(id)
            ? engineeringPages[id].calculate(values)
            : await calculators[id](values[0], values[1], values[2]);
        self.postMessage({ results });
    } catch (error) {
        self.postMessage({ error: error instanceof Error ? error.message : 'Could not process the input.' });
    }
};
