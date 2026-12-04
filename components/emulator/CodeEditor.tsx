'use client';

import { useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';

export interface EditorDiagnostic {
    line: number;
    severity: 'error' | 'warning';
    message: string;
}

export interface PresetOption {
    key: string;
    label: string;
}

interface CodeEditorProps {
    code: string;
    onChange: (code: string) => void;
    activeLine: number | null;
    diagnostics: EditorDiagnostic[];
    langLabel: string;
    cycles: number;
    totalBytes: number;
    instCount: number;
    pcLabel: string;
    pcValue: string;
    presets: PresetOption[];
    selectedPreset: string;
    onSelectPreset: (key: string) => void;
    regPattern: RegExp;
    opcodePattern: RegExp;
    directivePattern: RegExp;
    className?: string;
}

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLine(
    line: string,
    regPattern: RegExp,
    opcodePattern: RegExp,
    directivePattern: RegExp
): string {
    // Split comment outside quotes
    let inSingle = false;
    let inDouble = false;
    let commentIdx = -1;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inDouble) inSingle = !inSingle;
        else if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if (ch === ';' && !inSingle && !inDouble) {
            commentIdx = i;
            break;
        }
    }

    const codePart = commentIdx === -1 ? line : line.slice(0, commentIdx);
    const commentPart = commentIdx === -1 ? '' : line.slice(commentIdx);

    const tokenRe = /('[^']*'|"[^"]*"|[A-Za-z_.][A-Za-z0-9_.]*:|\b(?:0[xX][0-9A-Fa-f]+|[0-9][0-9A-Fa-f]*[Hh]|[01]+[Bb]|\d+)\b|\b[A-Za-z_.][A-Za-z0-9_.]*\b)/g;

    let html = '';
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(codePart)) !== null) {
        if (match.index > last) {
            html += `<span class="text-slate-400">${escapeHtml(codePart.slice(last, match.index))}</span>`;
        }
        const tok = match[0];
        let cls = 'text-slate-200';
        if (tok.startsWith("'") || tok.startsWith('"')) {
            cls = 'text-amber-300';
        } else if (tok.endsWith(':')) {
            cls = 'text-amber-400 font-bold';
        } else if (/^(?:0[xX][0-9A-Fa-f]+|[0-9][0-9A-Fa-f]*[Hh]|[01]+[Bb]|\d+)$/.test(tok)) {
            cls = 'text-orange-400';
        } else if (directivePattern.test(tok)) {
            cls = 'text-purple-400 font-bold';
        } else if (opcodePattern.test(tok)) {
            cls = 'text-sky-400 font-bold';
        } else if (regPattern.test(tok)) {
            cls = 'text-emerald-400 font-medium';
        }
        html += `<span class="${cls}">${escapeHtml(tok)}</span>`;
        last = tokenRe.lastIndex;
    }
    if (last < codePart.length) {
        html += `<span class="text-slate-400">${escapeHtml(codePart.slice(last))}</span>`;
    }
    if (commentPart) {
        html += `<span class="text-slate-500 italic">${escapeHtml(commentPart)}</span>`;
    }
    return html || '&nbsp;';
}

export default function CodeEditor({
    code,
    onChange,
    activeLine,
    diagnostics,
    langLabel,
    cycles,
    totalBytes,
    instCount,
    pcLabel,
    pcValue,
    presets,
    selectedPreset,
    onSelectPreset,
    regPattern,
    opcodePattern,
    directivePattern,
    className
}: CodeEditorProps) {
    const [cursor, setCursor] = useState({ line: 1, col: 1 });
    const [linterOpen, setLinterOpen] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const lines = useMemo(() => code.replace(/\r\n/g, '\n').split('\n'), [code]);

    const errorsByLine = useMemo(() => {
        const map = new Map<number, EditorDiagnostic[]>();
        for (const d of diagnostics) {
            const arr = map.get(d.line) ?? [];
            arr.push(d);
            map.set(d.line, arr);
        }
        return map;
    }, [diagnostics]);

    const errorCount = diagnostics.filter(d => d.severity === 'error').length;
    const warningCount = diagnostics.filter(d => d.severity === 'warning').length;
    const showLinter = linterOpen || errorCount > 0;

    const highlightedLines = useMemo(
        () => lines.map(l => highlightLine(l, regPattern, opcodePattern, directivePattern)),
        [lines, regPattern, opcodePattern, directivePattern]
    );

    function updateCursor() {
        const el = textareaRef.current;
        if (!el) return;
        const pos = el.selectionStart ?? 0;
        const before = code.slice(0, pos);
        const split = before.split('\n');
        setCursor({ line: split.length, col: split[split.length - 1].length + 1 });
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
        if (e.key === 'Tab') {
            e.preventDefault();
            const el = e.currentTarget;
            const start = el.selectionStart;
            const end = el.selectionEnd;
            const next = code.slice(0, start) + '    ' + code.slice(end);
            onChange(next);
            requestAnimationFrame(() => {
                if (textareaRef.current) {
                    textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 4;
                    updateCursor();
                }
            });
        }
    }

    return (
        <section
            className={
                className ??
                'w-full lg:w-[44%] h-[46%] lg:h-full shrink-0 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0b1120]'
            }
        >
            {/* Editor Header */}
            <div className="shrink-0 bg-[#0f172a] border-b border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-slate-200 truncate">main.asm</span>
                    {errorCount === 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap shrink-0">
                            ✓ Ready
                        </span>
                    ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap shrink-0">
                            {errorCount} Error{errorCount === 1 ? '' : 's'}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 shrink-0">
                    <span>Cycles: <strong className="text-sky-400">{cycles}</strong></span>
                    <span>Size: <strong className="text-slate-200">{totalBytes} B</strong></span>
                </div>
            </div>

            {/* Unified Scroll Code Editor */}
            <div className="flex-1 min-h-0 overflow-auto relative bg-[#0b1120] cursor-text select-text">
                <div className="flex min-h-full min-w-full w-max">
                    {/* Sticky Gutter */}
                    <div className="sticky left-0 z-10 shrink-0 w-12 bg-[#0f172a] border-r border-slate-800/90 py-3 pr-2.5 text-right font-mono text-[12px] leading-[24px] text-slate-500 select-none">
                        {lines.map((_, idx) => {
                            const ln = idx + 1;
                            const isActive = activeLine === ln;
                            const hasErr = errorsByLine.get(ln)?.some(d => d.severity === 'error');
                            return (
                                <div
                                    key={ln}
                                    className={`h-[24px] ${
                                        hasErr
                                            ? 'text-rose-400 font-bold'
                                            : isActive
                                                ? 'text-emerald-400 font-bold'
                                                : ''
                                    }`}
                                >
                                    {isActive ? '▶' : ''}{ln}
                                </div>
                            );
                        })}
                    </div>

                    {/* Highlight + Textarea Stage */}
                    <div className="relative flex-auto font-mono text-[13px] leading-[24px]">
                        {/* Active & Error Line Backgrounds */}
                        <div className="absolute inset-0 py-3 pointer-events-none select-none z-[1]" aria-hidden="true">
                            {lines.map((_, idx) => {
                                const ln = idx + 1;
                                const isActive = activeLine === ln;
                                const hasErr = errorsByLine.get(ln)?.some(d => d.severity === 'error');
                                return (
                                    <div
                                        key={ln}
                                        className={`h-[24px] w-full ${
                                            hasErr
                                                ? 'bg-rose-500/15 border-l-2 border-rose-500'
                                                : isActive
                                                    ? 'bg-emerald-500/15 border-l-2 border-emerald-400'
                                                    : ''
                                        }`}
                                    />
                                );
                            })}
                        </div>

                        {/* Syntax Highlight Overlay */}
                        <pre
                            aria-hidden="true"
                            className="relative m-0 py-3 px-4 z-[2] pointer-events-none select-none whitespace-pre font-mono text-[13px] leading-[24px]"
                        >
                            {highlightedLines.map((html, idx) => (
                                <div key={idx} className="h-[24px]" dangerouslySetInnerHTML={{ __html: html }} />
                            ))}
                        </pre>

                        {/* Editable Textarea */}
                        <textarea
                            ref={textareaRef}
                            value={code}
                            onChange={e => onChange(e.target.value)}
                            onKeyDown={handleKeyDown}
                            onClick={updateCursor}
                            onKeyUp={updateCursor}
                            spellCheck={false}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            aria-label={`${langLabel} Code Editor`}
                            className="absolute inset-0 z-[3] block w-full h-full m-0 py-3 px-4 border-0 bg-transparent text-transparent caret-sky-400 resize-none outline-none overflow-hidden whitespace-pre font-mono text-[13px] leading-[24px] selection:bg-sky-500/30"
                        />
                    </div>
                </div>
            </div>

            {/* Bottom Status Strip */}
            <div className="shrink-0 bg-[#0f172a] border-t border-slate-800/90 px-3 py-1 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <div className="flex items-center gap-3">
                    <span className="text-slate-300">Ln {cursor.line}, Col {cursor.col}</span>
                    <span className="text-slate-700">|</span>
                    <span>Inst: <strong className="text-slate-200">{instCount}</strong></span>
                    <span className="text-slate-700">|</span>
                    <span>{pcLabel}: <strong className="text-emerald-400">{pcValue}</strong></span>
                </div>
                <span className="text-[10px] text-slate-500 hidden sm:inline">UTF-8 · {langLabel}</span>
            </div>

            {/* Collapsible Linter & Preset Bar */}
            <div className="shrink-0 bg-slate-900/95 border-t border-slate-800 flex flex-col">
                <div className="shrink-0 h-[38px] px-3 flex items-center justify-between gap-2 border-b border-slate-800/80">
                    <button
                        type="button"
                        onClick={() => setLinterOpen(v => !v)}
                        className="flex items-center gap-2 min-w-0 text-left hover:text-slate-100 transition"
                    >
                        {showLinter ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className={`text-[11px] font-mono font-semibold truncate ${errorCount > 0 ? 'text-rose-400' : warningCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                            {errorCount === 0 ? '✓' : '✕'} {errorCount} Error{errorCount === 1 ? '' : 's'} · {warningCount} Warning{warningCount === 1 ? '' : 's'}
                        </span>
                    </button>
                    <select
                        value={selectedPreset}
                        onChange={e => onSelectPreset(e.target.value)}
                        aria-label="Load preset program"
                        className="min-w-0 max-w-[240px] bg-slate-800 hover:bg-slate-700/90 text-slate-100 text-xs rounded-lg px-2 py-1 border border-slate-700 focus:outline-none focus:border-sky-500 transition cursor-pointer"
                    >
                        {presets.map(p => (
                            <option key={p.key} value={p.key}>{p.label}</option>
                        ))}
                    </select>
                </div>
                {showLinter && (
                    <div className="max-h-36 overflow-y-auto p-2 space-y-1 font-mono text-xs select-text">
                        {diagnostics.length === 0 ? (
                            <div className="flex items-center gap-2 text-emerald-400 px-1 py-0.5">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>No syntax or assembly errors detected.</span>
                            </div>
                        ) : (
                            diagnostics.map((d, i) => (
                                <div
                                    key={i}
                                    className={`flex items-start gap-2 px-2 py-1 rounded-lg border ${
                                        d.severity === 'error'
                                            ? 'bg-rose-950/50 border-rose-800/60 text-rose-200'
                                            : 'bg-amber-950/40 border-amber-800/50 text-amber-200'
                                    }`}
                                >
                                    {d.severity === 'error' ? (
                                        <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                                    ) : (
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                    )}
                                    <span>
                                        <strong className="text-slate-100">Ln {d.line}:</strong> {d.message}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
