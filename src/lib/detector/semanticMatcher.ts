/**
 * Semantic Matcher - Semantic Similarity Detection
 *
 * Uses LLM for semantic-level duplicate detection, going beyond
 * text similarity to understand if content is truly redundant.
 */

import { createLLMAssistant, LLMAssistant } from '../llm/gptAssistant';

/**
 * Semantic similarity result
 */
export interface SemanticSimilarityResult {
  type: 'semantic';
  confidence: number; // 0-1 semantic similarity score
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
  isTrulyRedundant: boolean;
  semanticReason?: string;
}

/**
 * Semantic matching options
 */
export interface SemanticMatcherOptions {
  similarityThreshold?: number; // Minimum semantic similarity (0-1)
  useLLM?: boolean; // Enable LLM-based semantic detection
  llmModel?: string; // LLM model to use
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: SemanticMatcherOptions = {
  similarityThreshold: 0.8,
  useLLM: true,
  llmModel: 'gpt-4',
};

/**
 * SemanticMatcher class
 */
export class SemanticMatcher {
  private options: SemanticMatcherOptions;
  private llm?: LLMAssistant;

  constructor(options: SemanticMatcherOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    if (this.options.useLLM) {
      try {
        this.llm = createLLMAssistant({ model: this.options.llmModel });
      } catch (err: any) {
        // LLM not available, will use fallback mode
        console.warn('LLM not available, using fallback semantic detection');
      }
    }
  }

  /**
   * Set similarity threshold
   */
  setThreshold(threshold: number): void {
    this.options.similarityThreshold = threshold;
  }

  /**
   * Compare two texts for semantic similarity
   * Uses LLM when available, otherwise falls back to heuristic-based comparison
   */
  async compareSemantic(
    text1: string,
    text2: string
  ): Promise<{
    similarity: number;
    isRedundant: boolean;
    reason?: string;
  }> {
    // If LLM is available, use it for semantic analysis
    if (this.llm && this.options.useLLM) {
      return this.compareWithLLM(text1, text2);
    }

    // Fallback: use heuristic-based semantic comparison
    return this.compareWithHeuristics(text1, text2);
  }

  /**
   * Compare texts using LLM for semantic analysis
   */
  private async compareWithLLM(
    text1: string,
    text2: string
  ): Promise<{ similarity: number; isRedundant: boolean; reason?: string }> {
    const prompt = `你是一个医疗文本分析专家。请判断以下两段病历文本是否表达相同或高度相似的临床信息。

文本1：
${text1.substring(0, 1000)}

文本2：
${text2.substring(0, 1000)}

请分析：
1. 两段文本是否表达相同的临床信息（如相同的诊断、症状、治疗建议等）
2. 如果只是表面文字不同但语义相同，也视为相似
3. 仅当文本在临床意义上完全不同才视为不相似

请以 JSON 格式返回：
{
  "isSemanticallySimilar": boolean,
  "similarityScore": number (0-1),
  "reason": "简要说明理由"
}`;
    try {
      const response = await this.llm!.generate(prompt, {
        maxTokens: 500,
        temperature: 0.3,
      });

      // Try to parse the response as JSON
      let result: { isSemanticallySimilar: boolean; similarityScore: number; reason: string };
      try {
        const jsonStart = response.indexOf('{');
        const jsonEnd = response.lastIndexOf('}') + 1;
        if (jsonStart !== -1 && jsonEnd > jsonStart) {
          const jsonStr = response.substring(jsonStart, jsonEnd);
          result = JSON.parse(jsonStr);
        } else {
          // Fallback parsing
          const isSimilar = response.toLowerCase().includes('是') || response.toLowerCase().includes('similar');
          const scoreMatch = response.match(/score[:\s]*([\d.]+)/i);
          result = {
            isSemanticallySimilar: isSimilar,
            similarityScore: scoreMatch ? parseFloat(scoreMatch[1]) / 100 : 0.5,
            reason: response.substring(0, 200),
          };
        }
      } catch (parseErr: any) {
        // Parse failed, use heuristic fallback
        const isSimilar = response.toLowerCase().includes('是') || response.toLowerCase().includes('similar');
        result = {
          isSemanticallySimilar: isSimilar,
          similarityScore: 0.5,
          reason: '无法解析 LLM 响应，使用默认值',
        };
      }

      return {
        similarity: result.similarityScore,
        isRedundant: result.isSemanticallySimilar && result.similarityScore >= this.options.similarityThreshold,
        reason: result.reason,
      };
    } catch (err: any) {
      console.error('LLM semantic comparison failed:', err.message);
      // Fallback to heuristic
      return this.compareWithHeuristics(text1, text2);
    }
  }

  /**
   * Fallback heuristic-based semantic comparison
   * Used when LLM is not available
   */
  private compareWithHeuristics(
    text1: string,
    text2: string
  ): { similarity: number; isRedundant: boolean; reason?: string } {
    // Normalize texts
    const normalized1 = this.normalizeForComparison(text1);
    const normalized2 = this.normalizeForComparison(text2);

    // Calculate basic similarity
    const lengthDiff = Math.abs(normalized1.length - normalized2.length) / Math.max(normalized1.length, normalized2.length);
    const charSimilarity = 1 - lengthDiff;

    // Check for common semantic patterns
    const semanticMatches = this.countSemanticMatches(normalized1, normalized2);

    // Heuristic scoring
    let similarity = 0;
    let reason = '';

    if (normalized1 === normalized2) {
      similarity = 1.0;
      reason = '文本完全相同（归一化后）';
    } else if (semanticMatches.matchCount >= 3) {
      // Multiple semantic matches suggest similar meaning
      similarity = Math.min(0.9, 0.7 + semanticMatches.matchCount * 0.05);
      reason = `检测到 ${semanticMatches.matchCount} 个相似语义特征`;
    } else if (charSimilarity > 0.8) {
      similarity = charSimilarity;
      reason = `字符级相似度较高 (${Math.round(charSimilarity * 100)}%)`;
    } else {
      similarity = 0.3;
      reason = '无明显语义相似性';
    }

    return {
      similarity,
      isRedundant: similarity >= this.options.similarityThreshold,
      reason,
    };
  }

  /**
   * Normalize text for semantic comparison
   */
  private normalizeForComparison(text: string): string {
    // Remove punctuation and extra spaces
    return text
      .toLowerCase()
      .replace(/[.,;:!?'"()\[\]{}\-_+=@#$%^&*|\\\/<>~`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Count semantic matches between texts
   */
  private countSemanticMatches(text1: string, text2: string): { matchCount: number; matches: string[] } {
    const matches: string[] = [];
    const semanticKeywords = [
      '患者', '因', '入院', '诊断', '治疗', '症状', '检查', '结果',
      '建议', '随访', '复查', '进一步', '考虑', '可能', '基于',
      '应用', '使用', '给予', '进行', '观察', '评估', '监测'
    ];

    const normalized1 = this.normalizeForComparison(text1);
    const normalized2 = this.normalizeForComparison(text2);

    for (const keyword of semanticKeywords) {
      const count1 = (normalized1.match(new RegExp(keyword, 'g')) || []).length;
      const count2 = (normalized2.match(new RegExp(keyword, 'g')) || []).length;

      if (count1 > 0 && count2 > 0) {
        matches.push(keyword);
      }
    }

    return {
      matchCount: matches.length,
      matches,
    };
  }

  /**
   * Detect semantic duplicates within a document
   */
  async detectSemanticDuplicates(text: string): Promise<SemanticSimilarityResult[]> {
    const segments = this.extractSegments(text);
    const results: SemanticSimilarityResult[] = [];
    const processed: Set<number> = new Set();

    for (let i = 0; i < segments.length; i++) {
      if (processed.has(i)) continue;

      for (let j = i + 1; j < segments.length; j++) {
        if (processed.has(j)) continue;

        const comparison = await this.compareSemantic(segments[i], segments[j]);

        if (comparison.isRedundant) {
          processed.add(j);

          results.push({
            type: 'semantic',
            confidence: comparison.similarity,
            source: {
              text: segments[i],
              position: text.indexOf(segments[i]),
              length: segments[i].length,
              segment: segments[i].substring(0, 100) + (segments[i].length > 100 ? '...' : ''),
            },
            target: {
              text: segments[j],
              position: text.indexOf(segments[j]),
              length: segments[j].length,
              segment: segments[j].substring(0, 100) + (segments[j].length > 100 ? '...' : ''),
            },
            isTrulyRedundant: comparison.similarity >= this.options.similarityThreshold,
            semanticReason: comparison.reason,
          });
          break;
        }
      }
      processed.add(i);
    }

    // Sort by confidence
    results.sort((a, b) => b.confidence - a.confidence);

    return results;
  }

  /**
   * Extract segments for comparison
   */
  private extractSegments(text: string): string[] {
    return text
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(p => p.length >= 50 && p.length > 0);
  }

  /**
   * Parse LLM response for semantic comparison
   */
  private parseLLMResponse(response: string): {
    isSemanticallySimilar: boolean;
    similarityScore: number;
    reason: string;
  } {
    try {
      const jsonStart = response.indexOf('{');
      const jsonEnd = response.lastIndexOf('}') + 1;
      if (jsonStart !== -1 && jsonEnd > jsonStart) {
        const jsonStr = response.substring(jsonStart, jsonEnd);
        return JSON.parse(jsonStr);
      }
    } catch (err: any) {
      // Fallback
    }

    // Heuristic parsing
    const isSimilar = response.toLowerCase().includes('是') || response.toLowerCase().includes('similar');
    const scoreMatch = response.match(/score[:\s]*([\d.]+)/i);
    const similarity = scoreMatch ? parseFloat(scoreMatch[1]) / 100 : 0.5;

    return {
      isSemanticallySimilar: isSimilar,
      similarityScore: similarity,
      reason: response.substring(0, 200),
    };
  }
}

/**
 * Factory function to create semantic matcher
 */
export function createSemanticMatcher(options: SemanticMatcherOptions = {}): SemanticMatcher {
  return new SemanticMatcher(options);
}

/**
 * Compare texts for semantic similarity (convenience function)
 */
export async function compareSemanticSimilarity(
  text1: string,
  text2: string,
  options: SemanticMatcherOptions = {}
): Promise<{ similarity: number; isRedundant: boolean; reason?: string }> {
  const matcher = createSemanticMatcher(options);
  return matcher.compareSemantic(text1, text2);
}

export default SemanticMatcher;
