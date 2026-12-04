import { CronExpressionParser } from 'cron-parser';
import { createTwoFilesPatch } from 'diff';
import { stringify as yaml } from 'yaml';
import { RegExpParser, visitRegExpAST } from '@eslint-community/regexpp';

export function formatJson(style: string, text: string) {
    JSON.parse(text);
    const tokens = text.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g) ?? [];
    if (style === 'Minified') return { JSON: tokens.join('') };
    let depth = 0;
    const newline = () => '\n' + '  '.repeat(depth);
    const result = tokens.map((token, i) => {
        if (token === '{' || token === '[') {
            depth++;
            return token + (['}', ']'].includes(tokens[i + 1]) ? '' : newline());
        }
        if (token === '}' || token === ']') {
            depth--;
            return (['{', '['].includes(tokens[i - 1]) ? '' : newline()) + token;
        }
        if (token === ',') return ',' + newline();
        return token === ':' ? ': ' : token;
    });
    return { JSON: result.join('') };
}

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };
const isObject = (value: Json): value is Record<string, Json> => value !== null && typeof value === 'object' && !Array.isArray(value);
function sampleType(value: Json): string {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'Array<' + ([...new Set(value.map(sampleType))].join(' | ') || 'unknown') + '>';
    if (isObject(value)) return '{\n' + Object.entries(value).map(([key, item]) => '  ' + JSON.stringify(key) + ': ' + sampleType(item).replaceAll('\n', '\n  ') + ';').join('\n') + '\n}';
    return typeof value;
}

export function convertJson(format: string, text: string) {
    const value: Json = JSON.parse(text);
    if (format === 'YAML') return { YAML: yaml(value) };
    if (format === 'TypeScript') return { TypeScript: (isObject(value) ? 'interface Root ' : 'type Root = ') + sampleType(value) };
    const rows = Array.isArray(value) ? value : [value];
    if (!rows.length || !rows.every(isObject)) throw new Error('CSV needs an object or a nonempty array of objects.');
    const keys = [...new Set(rows.flatMap(Object.keys))];
    const escape = (s: string) => /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
    const lines = [keys, ...rows.map(row => keys.map(key => {
        if (!Object.hasOwn(row, key) || row[key] === null) return '';
        return typeof row[key] === 'string' ? row[key] : JSON.stringify(row[key]);
    }))];
    return { CSV: lines.map(line => line.map(escape).join(',')).join('\r\n') };
}

export function testRegex(pattern: string, flags: string, text: string) {
    const regex = new RegExp(pattern, flags);
    const ast = new RegExpParser().parsePattern(pattern, 0, pattern.length, { unicode: flags.includes('u'), unicodeSets: flags.includes('v') });
    const notes: string[] = [];
    const note = (raw: string, description: string) => notes.push(raw + ' · ' + description);
    visitRegExpAST(ast, {
        onAlternativeEnter(node) { if (node.parent.alternatives.length > 1) note(node.raw, 'Alternative'); },
        onCharacterEnter(node) { note(node.raw, 'Character ' + JSON.stringify(String.fromCodePoint(node.value))); },
        onCharacterSetEnter(node) { note(node.raw, ('negate' in node && node.negate ? 'Complement of ' : '') + node.kind + ' character set'); },
        onCharacterClassEnter(node) { note(node.raw, node.negate ? 'Exclude characters in this set' : 'Match a character in this set'); },
        onCapturingGroupEnter(node) { note(node.raw, 'Capture group' + (node.name ? ' ' + node.name : '')); },
        onGroupEnter(node) { note(node.raw, 'Noncapturing group'); },
        onAssertionEnter(node) { note(node.raw, ('negate' in node && node.negate ? 'Negative ' : '') + node.kind + ' assertion'); },
        onBackreferenceEnter(node) { note(node.raw, 'Repeat capture ' + node.ref); },
        onQuantifierEnter(node) { note(node.raw, `Repeat ${node.min} to ${Number.isFinite(node.max) ? node.max : 'unlimited'} times (${node.greedy ? 'greedy' : 'lazy'})`); }
    });
    const matches = regex.global ? text.matchAll(regex) : [regex.exec(text)];
    const lines: string[] = [];
    for (const match of matches) {
        if (!match) break;
        if (lines.length === 200) { lines.push('Showing the first 200 matches.'); break; }
        const captures = match.slice(1).map((s, i) => '  Group ' + (i + 1) + ' = ' + (s === undefined ? '(unmatched)' : JSON.stringify(s)));
        lines.push([`[${match.index}, ${match.index! + match[0].length}) ${JSON.stringify(match[0])}`, ...captures].join('\n'));
    }
    return { Matches: lines.join('\n') || 'No matches', 'Pattern explanation': notes.join('\n') || 'An empty pattern matches an empty string.' };
}

function isoTime(raw: string) {
    const m = /^(\d{4})-(\d\d)-(\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.exec(raw);
    const time = Date.parse(raw);
    if (!m || !Number.isFinite(time) || new Date(m[0].slice(0, 10) + 'T00:00:00Z').getUTCDate() !== Number(m[3])) throw new Error('Enter an ISO date and time with Z or a numeric offset, for example 2024-01-01T00:00:00Z.');
    return time;
}

export function cronRuns(raw: string, start: string) {
    const fields = raw.trim().split(/\s+/);
    if (fields.length !== 5) throw new Error('Enter five cron fields, from minute to day of week.');
    const cron = CronExpressionParser.parse(fields.join(' '), { tz: 'UTC', currentDate: start.trim() ? isoTime(start.trim()) : new Date() });
    return { Schedule: ['Minute', 'Hour', 'Day of month', 'Month', 'Day of week'].map((label, i) => label + ' · ' + fields[i]).join('\n'), 'Next five runs (UTC)': Array.from({ length: 5 }, () => cron.next().toDate().toISOString()).join('\n') };
}

export function convertEpoch(format: string, raw: string) {
    const text = raw.trim();
    let ms: number;
    if (format === 'ISO 8601') ms = isoTime(text);
    else {
        if (!(format === 'Seconds' ? /^[+-]?\d+(?:\.\d{1,3})?$/ : /^[+-]?\d+$/).test(text)) throw new Error('Enter a numeric timestamp with up to millisecond precision.');
        const [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.');
        ms = format === 'Seconds' ? Number(whole + fraction.padEnd(3, '0')) * (text.startsWith('-') ? -1 : 1) : Number(text);
    }
    const date = new Date(ms);
    if (!Number.isFinite(date.getTime())) throw new Error('Timestamp is outside the supported date range.');
    const seconds = (ms < 0 ? '-' : '') + Math.floor(Math.abs(ms) / 1000) + (ms % 1000 ? '.' + String(Math.abs(ms % 1000)).padStart(3, '0').replace(/0+$/, '') : '');
    return { 'ISO 8601 (UTC)': date.toISOString(), 'Epoch seconds': seconds, 'Epoch milliseconds': String(ms) };
}

export function compareText(before: string, after: string) {
    return { 'Unified diff': before === after ? 'Texts are identical.' : createTwoFilesPatch('original', 'revised', before, after) };
}
