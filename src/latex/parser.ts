/**
 * Higher-level LaTeX document parser.
 * Identifies document structure: sections, abstract, etc.
 */

export interface LatexSection {
    /** Section name/title */
    title: string;
    /** Section type (introduction, methodology, etc.) */
    type: string;
    /** The raw content including commands */
    content: string;
    /** Start offset in document */
    start: number;
    /** End offset in document */
    end: number;
    /** Nesting level (0=section, 1=subsection, etc.) */
    level: number;
}

/**
 * Parses a LaTeX document to identify its section structure.
 */
export function parseSections(source: string): LatexSection[] {
    const sections: LatexSection[] = [];

    const sectionPattern = /\\(section|subsection|subsubsection|chapter|part)\*?\{([^}]*)\}/g;
    let match;
    const sectionStarts: { title: string; level: number; start: number; type: string }[] = [];

    const levelMap: Record<string, number> = {
        'part': -1,
        'chapter': 0,
        'section': 1,
        'subsection': 2,
        'subsubsection': 3,
    };

    while ((match = sectionPattern.exec(source)) !== null) {
        const levelName = match[1];
        const title = match[2];
        const type = inferSectionType(title);
        sectionStarts.push({
            title,
            level: levelMap[levelName] ?? 1,
            start: match.index,
            type,
        });
    }

    // Check for abstract environment
    const abstractMatch = /\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/;
    const absMatch = source.match(abstractMatch);
    if (absMatch && absMatch.index !== undefined) {
        sections.push({
            title: 'Abstract',
            type: 'abstract',
            content: absMatch[0],
            start: absMatch.index,
            end: absMatch.index + absMatch[0].length,
            level: 1,
        });
    }

    // Build sections from section commands
    for (let i = 0; i < sectionStarts.length; i++) {
        const current = sectionStarts[i];
        const nextStart = i + 1 < sectionStarts.length ? sectionStarts[i + 1].start : source.length;
        const content = source.substring(current.start, nextStart);

        sections.push({
            title: current.title,
            type: current.type,
            content,
            start: current.start,
            end: nextStart,
            level: current.level,
        });
    }

    return sections;
}

function inferSectionType(title: string): string {
    const lower = title.toLowerCase();
    if (/abstract/.test(lower)) { return 'abstract'; }
    if (/introduction/.test(lower)) { return 'introduction'; }
    if (/related\s*work|literature|background|prior|previous/.test(lower)) { return 'literature_review'; }
    if (/method|approach|framework|system\s*design|architecture|proposed/.test(lower)) { return 'methodology'; }
    if (/experiment|result|evaluation|performance|comparison|simulation/.test(lower)) { return 'results'; }
    if (/discussion|analysis|interpretation|implication/.test(lower)) { return 'discussion'; }
    if (/conclusion|summary|future/.test(lower)) { return 'conclusion'; }
    if (/acknowledge?ment/.test(lower)) { return 'acknowledgement'; }
    if (/appendix|supplementa/.test(lower)) { return 'appendix'; }
    return 'general';
}

/**
 * Extracts the text content around a given position, providing context
 * for the AI to understand the location within the paper.
 */
export function getContextAround(source: string, start: number, end: number, contextChars: number = 500): {
    before: string;
    selected: string;
    after: string;
} {
    const contextStart = Math.max(0, start - contextChars);
    const contextEnd = Math.min(source.length, end + contextChars);

    return {
        before: source.substring(contextStart, start),
        selected: source.substring(start, end),
        after: source.substring(end, contextEnd),
    };
}
