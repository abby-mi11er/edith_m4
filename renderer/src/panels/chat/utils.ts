/**
 * Chat utilities — extracted from ChatPanel (1,574 lines)
 *
 * Pure functions for coverage classification, citation confidence,
 * follow-up generation, and citation formatting.
 */
import type { Source } from '../../stores/types'

/** Coverage stoplight: green ≥ 0.5, amber 0.2-0.5, red < 0.2 */
export function coverageClass(c: number | undefined): string {
    if (c === undefined) return ''
    if (c >= 0.5) return 'coverage--green'
    if (c >= 0.2) return 'coverage--amber'
    return 'coverage--red'
}

/** §1.2: Citation confidence color based on score */
export function confidenceClass(score: number): string {
    if (score >= 0.8) return 'citation-badge--high'
    if (score >= 0.5) return 'citation-badge--medium'
    return 'citation-badge--low'
}

/** §1.3: Generate follow-up questions from response context */
export function generateFollowUps(content: string, sources?: Source[]): string[] {
    const suggestions: string[] = []
    const topics = content.match(/\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)+/g) || []
    const uniqueTopics = [...new Set(topics)].slice(0, 3)

    if (uniqueTopics.length > 0) {
        suggestions.push(`What are the criticisms of ${uniqueTopics[0]}?`)
    }
    if (uniqueTopics.length > 1) {
        suggestions.push(`How does ${uniqueTopics[0]} compare to ${uniqueTopics[1]}?`)
    }
    if (sources && sources.length > 0) {
        const topSource = sources[0]
        if (topSource.author) {
            suggestions.push(`What other work has ${topSource.author} published on this topic?`)
        }
    }
    if (suggestions.length === 0) {
        suggestions.push('Can you elaborate on this further?')
        suggestions.push('What are the key debates around this topic?')
    }
    return suggestions.slice(0, 3)
}

/** §1.5: Format citations for clipboard */
export function formatCitationForClipboard(
    content: string,
    sources: Source[],
    format: 'apa' | 'latex'
): string {
    let text = content.replace(/\[S(\d+)\]/g, (_, num) => {
        const idx = parseInt(num, 10) - 1
        const src = sources[idx]
        if (!src) return `[${num}]`
        if (format === 'latex') {
            const key = (src.author || 'Unknown').split(/\s/)[0].toLowerCase() + (src.year || '')
            return `\\cite{${key}}`
        }
        return `(${src.author || 'Unknown'}, ${src.year || 'n.d.'})`
    })

    if (format === 'apa' && sources.length > 0) {
        text += '\n\nReferences\n'
        sources.forEach((s) => {
            text += `${s.author || 'Unknown'}. (${s.year || 'n.d.'}). ${s.title}.\n`
        })
    }
    return text
}

/** Default welcome cards */
export const DEFAULT_CARDS = [
    { icon: 'S', label: 'SNAP', desc: 'Food assistance', query: 'What is SNAP and how does it work?' },
    { icon: 'V', label: 'Voting', desc: 'Electoral systems', query: 'Compare first-past-the-post with proportional representation' },
    { icon: 'IR', label: 'IR Theory', desc: 'Bargaining model', query: 'Explain the bargaining model of war' },
    { icon: 'M', label: 'Methods', desc: 'Causal inference', query: 'What is difference-in-differences?' },
]
