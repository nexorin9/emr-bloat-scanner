/**
 * Near Matcher - Text Similarity Detection using Levenshtein and Jaccard
 *
 * Implements approximate duplicate detection for similar but not identical
 * text segments in EMR documents.
 */

import { get as fastLevenshtein } from 'fast-levenshtein';

/**
 * Similarity detection result
 */
export interface SimilarityResult {
  type: 'near';
  confidence: number; // 0-1 similarity score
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
  editDistance: number;
  matchingSubstrings: { text: string; sourcePos: number; targetPos: number; length: number }[];
}

/**
 * Similarity detection options
 */
export interface NearMatcherOptions {
  similarityThreshold?: number; // Minimum similarity score (0-1)
  minLength?: number; // Minimum segment length
  slidingWindowSize?: number; // Size of sliding window for partial matching
  useJaccard?: boolean; // Use Jaccard similarity
  useLevenshtein?: boolean; // Use Levenshtein distance
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: NearMatcherOptions = {
  similarityThreshold: 0.85,
  minLength: 30,
  slidingWindowSize: 100,
  useJaccard: true,
  useLevenshtein: true,
};

/**
 * Calculate Levenshtein distance and similarity
 */
export function levenshteinSimilarity(s1: string, s2: string): { distance: number; similarity: number } {
  const distance = fastLevenshtein(s1, s2);
  const maxLength = Math.max(s1.length, s2.length);
  const similarity = maxLength > 0 ? 1 - distance / maxLength : 1;

  return { distance, similarity };
}

/**
 * Calculate Jaccard similarity based on character n-grams
 */
export function jaccardSimilarityChars(s1: string, s2: string, n: number = 3): number {
  const ngrams1 = buildNGrams(s1, n);
  const ngrams2 = buildNGrams(s2, n);

  if (ngrams1.size === 0 && ngrams2.size === 0) {
    return 1;
  }

  let intersection = 0;
  for (const gram of ngrams1) {
    if (ngrams2.has(gram)) {
      intersection++;
    }
  }

  const union = ngrams1.size + ngrams2.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Build character n-grams from text
 */
export function buildNGrams(text: string, n: number = 3): Set<string> {
  const normalized = normalizeText(text);
  const ngrams = new Set<string>();

  for (let i = 0; i <= normalized.length - n; i++) {
    ngrams.add(normalized.substring(i, i + n));
  }

  return ngrams;
}

/**
 * Normalize text for comparison
 */
function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, '').replace(/[.,;:!?'"()\[\]{}\-_+=@#$%^&*|\\\/<>~`]/g, '');
}

/**
 * Extract overlapping substrings between two texts
 */
export function findMatchingSubstrings(s1: string, s2: string, minLen: number = 10): { text: string; sourcePos: number; targetPos: number; length: number }[] {
  const substrings: { text: string; sourcePos: number; targetPos: number; length: number }[] = [];

  // Simple approach: check all substrings of minLen
  const checked = new Set<string>();

  for (let len = minLen; len <= Math.min(s1.length, s2.length); len++) {
    for (let i = 0; i <= s1.length - len; i++) {
      const substr = s1.substring(i, i + len);
      if (checked.has(substr)) continue;
      checked.add(substr);

      const targetPos = s2.indexOf(substr);
      if (targetPos !== -1) {
        substrings.push({
          text: substr,
          sourcePos: i,
          targetPos,
          length: len,
        });
      }
    }
  }

  // Sort by length (longest first)
  substrings.sort((a, b) => b.length - a.length);

  // Remove overlapping matches
  const filtered: typeof substrings = [];
  let lastSourceEnd = -1;

  for (const match of substrings) {
    if (match.sourcePos >= lastSourceEnd) {
      filtered.push(match);
      lastSourceEnd = match.sourcePos + match.length;
    }
  }

  return filtered;
}

/**
 * Calculate combined similarity score
 */
export function calculateSimilarity(s1: string, s2: string, options: NearMatcherOptions): number {
  let scores: number[] = [];

  if (options.useLevenshtein) {
    const { similarity } = levenshteinSimilarity(s1, s2);
    scores.push(similarity);
  }

  if (options.useJaccard) {
    const jaccard = jaccardSimilarityChars(s1, s2, 3);
    scores.push(jaccard);
  }

  if (scores.length === 0) {
    return 0;
  }

  // Return average of all scores
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

/**
 * Extract segments from text
 */
function extractSegments(text: string, minLength: number): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(p => p.length >= minLength && p.length > 0);
}

/**
 * NearMatcher class
 */
export class NearMatcher {
  private options: NearMatcherOptions;

  constructor(options: NearMatcherOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Set similarity threshold
   */
  setThreshold(threshold: number): void {
    this.options.similarityThreshold = threshold;
  }

  /**
   * Detect near-duplicates within a single document
   */
  detectNearDuplicates(text: string): SimilarityResult[] {
    const segments = extractSegments(text, this.options.minLength);
    const results: SimilarityResult[] = [];
    const processed: Set<number> = new Set();

    for (let i = 0; i < segments.length; i++) {
      if (processed.has(i)) continue;

      for (let j = i + 1; j < segments.length; j++) {
        if (processed.has(j)) continue;

        const similarity = calculateSimilarity(segments[i], segments[j], this.options);

        if (similarity >= this.options.similarityThreshold) {
          processed.add(j);

          results.push({
            type: 'near',
            confidence: similarity,
            source: {
              text: segments[i],
              position: this.findPositionInText(segments[i], text),
              length: segments[i].length,
              segment: segments[i].substring(0, 100) + (segments[i].length > 100 ? '...' : ''),
            },
            target: {
              text: segments[j],
              position: this.findPositionInText(segments[j], text),
              length: segments[j].length,
              segment: segments[j].substring(0, 100) + (segments[j].length > 100 ? '...' : ''),
            },
            editDistance: fastLevenshtein(segments[i], segments[j]),
            matchingSubstrings: findMatchingSubstrings(segments[i], segments[j], 20),
          });
          break;
        }
      }
      processed.add(i);
    }

    // Sort by confidence (descending)
    results.sort((a, b) => b.confidence - a.confidence);

    return results;
  }

  /**
   * Compare two texts for similarity
   */
  compare(text1: string, text2: string): {
    similarity: number;
    editDistance: number;
    isNearDuplicate: boolean;
    matchingSubstrings: { text: string; sourcePos: number; targetPos: number; length: number }[];
  } {
    const similarity = calculateSimilarity(text1, text2, this.options);
    const editDistance = fastLevenshtein(text1, text2);

    return {
      similarity,
      editDistance,
      isNearDuplicate: similarity >= this.options.similarityThreshold,
      matchingSubstrings: findMatchingSubstrings(text1, text2, 20),
    };
  }

  /**
   * Sliding window comparison for partial matches
   */
  slidingWindowCompare(text1: string, text2: string): SimilarityResult[] {
    const results: SimilarityResult[] = [];
    const windowSize = this.options.slidingWindowSize || 100;
    const overlap = Math.floor(windowSize / 2);

    const windows1 = this.extractWindows(text1, windowSize, overlap);
    const windows2 = this.extractWindows(text2, windowSize, overlap);

    for (let i = 0; i < windows1.length; i++) {
      for (let j = 0; j < windows2.length; j++) {
        const similarity = calculateSimilarity(windows1[i].text, windows2[j].text, this.options);

        if (similarity >= this.options.similarityThreshold) {
          results.push({
            type: 'near',
            confidence: similarity,
            source: {
              text: windows1[i].text,
              position: windows1[i].start,
              length: windows1[i].text.length,
              segment: windows1[i].text.substring(0, 100) + (windows1[i].text.length > 100 ? '...' : ''),
            },
            target: {
              text: windows2[j].text,
              position: windows2[j].start,
              length: windows2[j].text.length,
              segment: windows2[j].text.substring(0, 100) + (windows2[j].text.length > 100 ? '...' : ''),
            },
            editDistance: fastLevenshtein(windows1[i].text, windows2[j].text),
            matchingSubstrings: findMatchingSubstrings(windows1[i].text, windows2[j].text, 15),
          });
        }
      }
    }

    // Sort by confidence
    results.sort((a, b) => b.confidence - a.confidence);

    return results;
  }

  /**
   * Extract sliding windows from text
   */
  private extractWindows(text: string, windowSize: number, overlap: number): { text: string; start: number; end: number }[] {
    const windows: { text: string; start: number; end: number }[] = [];

    for (let i = 0; i < text.length; i += windowSize - overlap) {
      const end = Math.min(i + windowSize, text.length);
      windows.push({
        text: text.substring(i, end),
        start: i,
        end,
      });
    }

    return windows;
  }

  /**
   * Find position of text in document
   */
  private findPositionInText(text: string, document: string): number {
    return document.indexOf(text);
  }

  /**
   * Compare document segments
   */
  compareSegments(doc1: string, doc2: string, segmentCount: number = 5): SimilarityResult[] {
    const segments1 = extractSegments(doc1, this.options.minLength);
    const segments2 = extractSegments(doc2, this.options.minLength);

    const results: SimilarityResult[] = [];

    // Compare first N segments from doc1 with all segments from doc2
    const compareCount = Math.min(segmentCount, segments1.length);

    for (let i = 0; i < compareCount; i++) {
      for (let j = 0; j < segments2.length; j++) {
        const similarity = calculateSimilarity(segments1[i], segments2[j], this.options);

        if (similarity >= this.options.similarityThreshold) {
          results.push({
            type: 'near',
            confidence: similarity,
            source: {
              text: segments1[i],
              position: this.findPositionInText(segments1[i], doc1),
              length: segments1[i].length,
              segment: segments1[i].substring(0, 100) + (segments1[i].length > 100 ? '...' : ''),
            },
            target: {
              text: segments2[j],
              position: this.findPositionInText(segments2[j], doc2),
              length: segments2[j].length,
              segment: segments2[j].substring(0, 100) + (segments2[j].length > 100 ? '...' : ''),
            },
            editDistance: fastLevenshtein(segments1[i], segments2[j]),
            matchingSubstrings: findMatchingSubstrings(segments1[i], segments2[j], 20),
          });
        }
      }
    }

    // Sort by confidence
    results.sort((a, b) => b.confidence - a.confidence);

    return results;
  }

  /**
   * Get similarity statistics
   */
  getStatistics(text: string): {
    totalSegments: number;
    pairsCompared: number;
    nearDuplicatesFound: number;
    avgSimilarity: number;
  } {
    const segments = extractSegments(text, this.options.minLength);
    let pairsCompared = 0;
    let nearDuplicatesFound = 0;
    let totalSimilarity = 0;

    for (let i = 0; i < segments.length; i++) {
      for (let j = i + 1; j < segments.length; j++) {
        pairsCompared++;
        const similarity = calculateSimilarity(segments[i], segments[j], this.options);

        if (similarity >= this.options.similarityThreshold) {
          nearDuplicatesFound++;
          totalSimilarity += similarity;
        }
      }
    }

    return {
      totalSegments: segments.length,
      pairsCompared,
      nearDuplicatesFound,
      avgSimilarity: nearDuplicatesFound > 0 ? totalSimilarity / nearDuplicatesFound : 0,
    };
  }

  /**
   * Check if text has significant near-duplication
   */
  hasSignificantNearDuplication(text: string, thresholdPercentage: number = 15): boolean {
    const stats = this.getStatistics(text);
    if (stats.pairsCompared === 0) return false;
    const percentage = (stats.nearDuplicatesFound / stats.pairsCompared) * 100;
    return percentage >= thresholdPercentage;
  }

  /**
   * Get text coverage (percentage of text involved in near-duplicates)
   */
  getCoverage(text: string): {
    totalLength: number;
    duplicateLength: number;
    coveragePercentage: number;
  } {
    const duplicates = this.detectNearDuplicates(text);
    const segments = extractSegments(text, this.options.minLength);
    const totalLength = segments.reduce((sum, s) => sum + s.length, 0);

    // Count unique characters involved in duplicates
    const coveredPositions = new Set<number>();
    for (const dup of duplicates) {
      for (let i = 0; i < dup.source.length; i++) {
        coveredPositions.add(dup.source.position + i);
      }
      for (let i = 0; i < dup.target.length; i++) {
        coveredPositions.add(dup.target.position + i);
      }
    }

    return {
      totalLength,
      duplicateLength: coveredPositions.size,
      coveragePercentage: totalLength > 0 ? (coveredPositions.size / totalLength) * 100 : 0,
    };
  }
}

/**
 * Factory function to create near matcher
 */
export function createNearMatcher(options: NearMatcherOptions = {}): NearMatcher {
  return new NearMatcher(options);
}

/**
 * Detect near-duplicates (convenience function)
 */
export function detectNearDuplicates(text: string, options: NearMatcherOptions = {}): SimilarityResult[] {
  const matcher = createNearMatcher(options);
  return matcher.detectNearDuplicates(text);
}

/**
 * Compare two texts (convenience function)
 */
export function compareTexts(text1: string, text2: string, options: NearMatcherOptions = {}): {
  similarity: number;
  editDistance: number;
  isNearDuplicate: boolean;
  matchingSubstrings: { text: string; sourcePos: number; targetPos: number; length: number }[];
} {
  const matcher = createNearMatcher(options);
  return matcher.compare(text1, text2);
}

export default NearMatcher;
