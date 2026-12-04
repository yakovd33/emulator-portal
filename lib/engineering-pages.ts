import { electronicsPages } from './electronics-tools';
import { timerPages } from './firmware/timers';
import { communicationPages } from './firmware/communication';
import { memoryPages } from './firmware/memory';

import { booleanPages } from './discrete/boolean';
import { arithmeticPages } from './discrete/arithmetic';
import { codingPages } from './discrete/coding';

export const engineeringPages = { ...electronicsPages, ...timerPages, ...communicationPages, ...memoryPages, ...booleanPages, ...arithmeticPages, ...codingPages };
export type EngineeringId = keyof typeof engineeringPages;

export const discreteToolGroups = [booleanPages, arithmeticPages, codingPages].map(group => Object.keys(group) as EngineeringId[]);
export const firmwareToolGroups = [timerPages, communicationPages, memoryPages].map(group => Object.keys(group) as EngineeringId[]);
export function isEngineeringTool(id: string): id is EngineeringId {
    return Object.hasOwn(engineeringPages,id);
}
