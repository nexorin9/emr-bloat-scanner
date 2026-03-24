/**
 * Exact Matcher - Detects Exact and Near-Duplicate Text Segments
 *
 * Implements exact string matching and normalized matching
 * for detecting copy-paste and repetitive patterns in EMR.
 */

/**
 * Duplicate detection result
 */
export interface DuplicateResult {
  type: 'exact' | 'normalized';
  source: {
    text: string;
    position: number;
    length: number;
    segment?: string;
  };
  target: {
    text: string;
    position: number;
    length: number;
    segment?: string;
  };
  overlapRatio: number;
  isIdentical: boolean;
}

/**
 * Duplicate detection options
 */
export interface ExactMatcherOptions {
  minLength?: number; // Minimum segment length for comparison
  caseSensitive?: boolean;
  includePunctuation?: boolean;
  maxResults?: number; // Maximum number of duplicates to return per document
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: ExactMatcherOptions = {
  minLength: 50, // Minimum 50 characters for duplicate detection
  caseSensitive: false,
  includePunctuation: true,
  maxResults: 100,
};

/**
 * Normalization function for text comparison
 */
export function normalizeText(text: string, options: ExactMatcherOptions): string {
  let normalized = text;

  if (!options.caseSensitive) {
    normalized = normalized.toLowerCase();
  }

  if (!options.includePunctuation) {
    // Remove punctuation and special characters
    normalized = normalized.replace(/[.,;:!?'"()\[\]{}\-_+=@#$%^&*|\\\/<>~`]/g, '');
  }

  // Normalize whitespace
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}

/**
 * Extract text segments from content
 */
export function extractSegments(text: string, minLength: number): string[] {
  // Split by paragraphs (double newlines)
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(/\n\s*\n/);

  // Filter by minimum length
  return paragraphs
    .map(p => p.trim())
    .filter(p => p.length >= minLength && p.length > 0);
}

/**
 * Build n-grams from text for approximate matching
 */
export function buildNGrams(text: string, n: number = 3): Set<string> {
  const normalized = normalizeText(text, { caseSensitive: false, includePunctuation: false });
  const ngrams = new Set<string>();

  for (let i = 0; i <= normalized.length - n; i++) {
    ngrams.add(normalized.substring(i, i + n));
  }

  return ngrams;
}

/**
 * Calculate Jaccard similarity between two sets
 */
export function jaccardSimilarity<T>(set1: Set<T>, set2: Set<T>): number {
  if (set1.size === 0 && set2.size === 0) {
    return 1;
  }

  let intersection = 0;
  for (const item of set1) {
    if (set2.has(item)) {
      intersection++;
    }
  }

  const union = set1.size + set2.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Find position of text in document
 */
export function findPosition(text: string, fullText: string): number {
  return fullText.indexOf(text);
}

/**
 * ExactMatcher class
 */
export class ExactMatcher {
  private options: ExactMatcherOptions;

  constructor(options: ExactMatcherOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Set minimum length threshold
   */
  setMinLength(minLength: number): void {
    this.options.minLength = minLength;
  }

  /**
   * Detect exact duplicates within a single document
   */
  detectDuplicates(text: string): DuplicateResult[] {
    const segments = extractSegments(text, this.options.minLength);
    const results: DuplicateResult[] = [];
    const seen: Map<string, { count: number; positions: number[]; text: string }> = new Map();

    // Calculate original text length
    const normalizedText = normalizeText(text, this.options);

    // Group segments by normalized text
    for (const segment of segments) {
      const normalized = normalizeText(segment, this.options);
      const position = findPosition(segment, text);

      if (seen.has(normalized)) {
        const existing = seen.get(normalized)!;
        existing.count++;
        existing.positions.push(position);

        // Calculate overlap ratio
        const overlapRatio = segment.length / (existing.positions.length * segment.length);

        if (results.length < this.options.maxResults) {
          results.push({
            type: 'exact',
            source: {
              text: segment,
              position: position,
              length: segment.length,
              segment: segment.substring(0, 100) + (segment.length > 100 ? '...' : ''),
            },
            target: {
              text: existing.text,
              position: existing.positions[0],
              length: existing.text.length,
              segment: existing.text.substring(0, 100) + (existing.text.length > 100 ? '...' : ''),
            },
            overlapRatio: overlapRatio,
            isIdentical: true,
          });
        }
      } else {
        seen.set(normalized, {
          count: 1,
          positions: [position],
          text: segment,
        });
      }
    }

    // Sort by overlap ratio (descending)
    results.sort((a, b) => b.overlapRatio - a.overlapRatio);

    return results;
  }

  /**
   * Compare two texts for exact similarity
   */
  compare(text1: string, text2: string): { isDuplicate: boolean; similarity: number } {
    const normalized1 = normalizeText(text1, this.options);
    const normalized2 = normalizeText(text2, this.options);

    const isDuplicate = normalized1 === normalized2;
    const similarity = isDuplicate ? 1 : 0;

    return { isDuplicate, similarity };
  }

  /**
   * Find duplicate segments between two documents
   */
  findCrossDuplicates(doc1: string, doc2: string): DuplicateResult[] {
    const segments1 = extractSegments(doc1, this.options.minLength);
    const segments2 = extractSegments(doc2, this.options.minLength);
    const results: DuplicateResult[] = [];
    const seen: Map<string, { text: string; position: number }> = new Map();

    // Index segments from document 2
    for (const segment of segments2) {
      const normalized = normalizeText(segment, this.options);
      const position = findPosition(segment, doc2);
      seen.set(normalized, { text: segment, position });
    }

    // Check segments from document 1
    for (const segment of segments1) {
      const normalized = normalizeText(segment, this.options);
      const position = findPosition(segment, doc1);

      if (seen.has(normalized)) {
        const target = seen.get(normalized)!;

        if (results.length < this.options.maxResults) {
          results.push({
            type: 'exact',
            source: {
              text: segment,
              position: position,
              length: segment.length,
              segment: segment.substring(0, 100) + (segment.length > 100 ? '...' : ''),
            },
            target: {
              text: target.text,
              position: target.position,
              length: target.text.length,
              segment: target.text.substring(0, 100) + (target.text.length > 100 ? '...' : ''),
            },
            overlapRatio: segment.length / Math.max(segment.length, target.text.length),
            isIdentical: true,
          });
        }
      }
    }

    // Sort by overlap ratio
    results.sort((a, b) => b.overlapRatio - a.overlapRatio);

    return results;
  }

  /**
   * Calculate normalized similarity between two texts
   */
  normalizedSimilarity(text1: string, text2: string): number {
    const normalized1 = normalizeText(text1, this.options);
    const normalized2 = normalizeText(text2, this.options);

    if (normalized1 === normalized2) {
      return 1;
    }

    // Use character-level n-gram similarity
    const ngrams1 = buildNGrams(normalized1, 3);
    const ngrams2 = buildNGrams(normalized2, 3);

    return jaccardSimilarity(ngrams1, ngrams2);
  }

  /**
   * Detect near-duplicates using normalized comparison
   */
  detectNearDuplicates(text: string, threshold: number = 0.8): DuplicateResult[] {
    const segments = extractSegments(text, this.options.minLength);
    const results: DuplicateResult[] = [];
    const processed: Set<string> = new Set();

    for (let i = 0; i < segments.length; i++) {
      if (processed.has(segments[i])) continue;

      for (let j = i + 1; j < segments.length; j++) {
        const similarity = this.normalizedSimilarity(segments[i], segments[j]);

        if (similarity >= threshold) {
          processed.add(segments[j]);

          if (results.length < this.options.maxResults) {
            results.push({
              type: 'normalized',
              source: {
                text: segments[i],
                position: findPosition(segments[i], text),
                length: segments[i].length,
                segment: segments[i].substring(0, 100) + (segments[i].length > 100 ? '...' : ''),
              },
              target: {
                text: segments[j],
                position: findPosition(segments[j], text),
                length: segments[j].length,
                segment: segments[j].substring(0, 100) + (segments[j].length > 100 ? '...' : ''),
              },
              overlapRatio: similarity,
              isIdentical: similarity === 1,
            });
          }
          break; // Only report first similar segment
        }
      }
      processed.add(segments[i]);
    }

    // Sort by similarity
    results.sort((a, b) => b.overlapRatio - a.overlapRatio);

    return results;
  }

  /**
   * Get statistics about duplicates in text
   */
  getStatistics(text: string): {
    totalSegments: number;
    uniqueSegments: number;
    duplicateCount: number;
    duplicatePercentage: number;
    avgDuplicateLength: number;
  } {
    const segments = extractSegments(text, this.options.minLength);
    const seen: Map<string, number> = new Map();
    let duplicateCount = 0;
    let totalDuplicateLength = 0;

    for (const segment of segments) {
      const normalized = normalizeText(segment, this.options);
      const count = seen.get(normalized) || 0;
      seen.set(normalized, count + 1);

      if (count > 0) {
        duplicateCount++;
        totalDuplicateLength += segment.length;
      }
    }

    const totalSegments = segments.length;
    const uniqueSegments = seen.size;
    const duplicatePercentage = totalSegments > 0 ? (duplicateCount / totalSegments) * 100 : 0;
    const avgDuplicateLength = duplicateCount > 0 ? totalDuplicateLength / duplicateCount : 0;

    return {
      totalSegments,
      uniqueSegments,
      duplicateCount,
      duplicatePercentage,
      avgDuplicateLength,
    };
  }

  /**
   * Check if text contains significant duplication
   */
  hasSignificantDuplication(text: string, thresholdPercentage: number = 20): boolean {
    const stats = this.getStatistics(text);
    return stats.duplicatePercentage >= thresholdPercentage;
  }
}

/**
 * Factory function to create exact matcher
 */
export function createExactMatcher(options: ExactMatcherOptions = {}): ExactMatcher {
  return new ExactMatcher(options);
}

/**
 * Detect exact duplicates (convenience function)
 */
export function detectExactDuplicates(text: string, options: ExactMatcherOptions = {}): DuplicateResult[] {
  const matcher = createExactMatcher(options);
  return matcher.detectDuplicates(text);
}

/**
 * Compare two texts (convenience function)
 */
export function compareTexts(text1: string, text2: string, options: ExactMatcherOptions = {}): { isDuplicate: boolean; similarity: number } {
  const matcher = createExactMatcher(options);
  return matcher.compare(text1, text2);
}

export default ExactMatcher;
