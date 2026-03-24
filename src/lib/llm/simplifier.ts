/**
 * LLM Simplifier - LLM-Based EMR Simplification suggestions Generator
 *
 * Uses LLM to generate suggestions for simplifying redundant medical records
 * while preserving clinical information.
 */

import { LLMAssistant, createLLMAssistant, LLMAssistantOptions, isLLMAvailable, getLLMStatus, LLMUsageStats } from './gptAssistant';

/**
 * LLM output mode
 */
export type LLMOutputMode = 'summary' | 'detailed' | 'suggestions-only' | 'full';

/**
 * Simplification suggestion
 */
export interface SimplificationSuggestion {
  type: 'delete' | 'merge' | 'rewrite';
  originalText: string;
  suggestion: string;
  rationale: string;
  position: number;
  confidence: number;
}

/**
 * Information loss analysis
 */
export interface InformationLossAnalysis {
  potentiallyLost: string[];
  clinicalSignificance: 'none' | 'low' | 'medium' | 'high' | 'critical';
  recommendation: string;
  details: {
    removedFact?: string;
    removedValue?: string;
    removedSymbol?: string;
  };
}

/**
 * Simplification result
 */
export interface SimplificationResult {
  simplifiedText: string;
  suggestions: SimplificationSuggestion[];
  rationale: string;
  lossAnalysis: InformationLossAnalysis;
  stats: {
    originalLength: number;
    simplifiedLength: number;
    reductionPercentage: number;
    suggestionsCount: number;
  };
  // LLM metadata
  llmMode: boolean;
  model?: string;
  usageStats?: LLMUsageStats;
}

/**
 * Simplifier options
 */
export interface SimplifierOptions {
  llmOptions?: LLMAssistantOptions;
  preserveClinicalKeyTerms?: boolean;
  minConfidence?: number;
  outputMode?: LLMOutputMode;
  showUsage?: boolean; // Show token usage statistics
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: SimplifierOptions = {
  preserveClinicalKeyTerms: true,
  minConfidence: 0.7,
  outputMode: 'summary',
  showUsage: false,
  llmOptions: {
    model: 'gpt-4o-mini',
    temperature: 0.5,
  },
};

/**
 * Common clinical key terms to preserve
 */
const CLINICAL_KEY_TERMS = [
  // Diagnosis terms
  '高血压', '糖尿病', '冠心病', '心衰', '脑卒中', '肿瘤', '癌症', '白血病',
  '肺炎', '支气管炎', '肝炎', '肾炎', '胃炎', '溃疡', '结肠炎',
  // Critical symptoms
  '胸痛', '呼吸困难', '意识障碍', '抽搐', '昏迷', '出血', '休克',
  // Critical drugs
  '肾上腺素', '多巴胺', '硝酸甘油', '阿司匹林', '肝素', '胰岛素',
  // Critical procedures
  '手术', '麻醉', '插管', '呼吸机', 'CRRT', 'ECMO',
  // vital signs
  '血压', '心率', '呼吸', '体温', '血氧', '血糖',
];

/**
 * Extract clinical key terms from text
 */
function extractClinicalTerms(text: string): string[] {
  const foundTerms: string[] = [];
  const foundSet = new Set<string>();

  for (const term of CLINICAL_KEY_TERMS) {
    if (text.includes(term) && !foundSet.has(term)) {
      foundTerms.push(term);
      foundSet.add(term);
    }
  }

  return foundTerms;
}

/**
 * Determine clinical significance of removed content
 */
function determineSignificance(removedText: string): 'none' | 'low' | 'medium' | 'high' | 'critical' {
  const removedLower = removedText.toLowerCase();

  // Check for vital signs removal
  if (removedLower.includes('生命体征') || removedLower.includes('血压') ||
      removedLower.includes('心率') || removedLower.includes('血氧')) {
    return 'critical';
  }

  // Check for diagnosis removal
  if (removedLower.includes('诊断') || removedLower.includes('高血压') ||
      removedLower.includes('糖尿病') || removedLower.includes('冠心病')) {
    return 'high';
  }

  // Check for treatment removal
  if (removedLower.includes('治疗') || removedLower.includes('药物') ||
      removedLower.includes('手术') || removedLower.includes('用药')) {
    return 'medium';
  }

  // Check for symptoms removal
  if (removedLower.includes('症状') || removedLower.includes('疼痛') ||
      removedLower.includes('不适')) {
    return 'low';
  }

  return 'none';
}

/**
 * LLM Simplifier class
 */
export class LLMSimplifier {
  private llm: LLMAssistant;
  private options: SimplifierOptions;

  constructor(options: SimplifierOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.llm = createLLMAssistant(this.options.llmOptions);
  }

  /**
   * Generate simplification suggestions for redundant text
   */
  async generateSuggestions(text: string, redundancyDetails: any): Promise<SimplificationResult> {
    const prompt = this.buildSimplificationPrompt(text, redundancyDetails);

    const response = await this.llm.generate(prompt, {
      maxTokens: 3000,
      temperature: 0.5,
    });

    // Parse the response
    const { suggestions, simplifiedText, rationale, lossAnalysis } = this.parseSimplificationResponse(response);

    // Get LLM status for metadata
    const llmMode = this.llm.isAvailable();
    const usageStats = this.llm.getUsageStats();
    const llmOptions = this.options.llmOptions || {};
    const model = llmOptions.model || 'gpt-4o-mini';

    return {
      simplifiedText,
      suggestions,
      rationale,
      lossAnalysis,
      stats: {
        originalLength: text.length,
        simplifiedLength: simplifiedText.length,
        reductionPercentage: text.length > 0
          ? Math.round((text.length - simplifiedText.length) / text.length * 100)
          : 0,
        suggestionsCount: suggestions.length,
      },
      llmMode,
      model: llmMode ? model : undefined,
      usageStats: llmMode ? usageStats : undefined,
    };
  }

  /**
   * Build the LLM prompt for simplification
   */
  private buildSimplificationPrompt(text: string, redundancyDetails: any): string {
    const clinicalTerms = extractClinicalTerms(text).join('、');
    const redundancySummary = this.summarizeRedundancy(redundancyDetails);

    return `你是一个专业的医疗文本精简专家。请根据以下病历文本和冗余信息，生成精简建议。

病历文本：
${text.substring(0, 2000)}

临床关键术语（请优先保留）：
${clinicalTerms}

冗余情况摘要：
${redundancySummary}

请以 JSON 格式返回，包含：
1. simplifiedText：精简后的文本（在保留临床信息的前提下尽可能精简）
2. suggestions：精简建议数组，每项包含：
   - type: 'delete' or 'merge' or 'rewrite'
   - originalText: 原始文本片段
   - suggestion: 精简建议
   - rationale: 建议理由
   - position: 在原文本中的位置
   - confidence: 置信度（0-1）
3. rationale: 整体精简策略说明
4. lossAnalysis: 信息损失分析，包含：
   - potentiallyLost: 可能丢失的信息列表
   - clinicalSignificance: 临床重要性（none/low/medium/high/critical）
   - recommendation: 改进建议
   - details: 具体丢失信息细节

请确保返回 valid JSON。`;
  }

  /**
   * Summarize redundancy details for the prompt
   */
  private summarizeRedundancy(redundancyDetails: any): string {
    if (!redundancyDetails) {
      return '未提供冗余详情';
    }

    const details: string[] = [];

    if (redundancyDetails.exact && redundancyDetails.exact.length > 0) {
      details.push(`精确重复: ${redundancyDetails.exact.length} 处`);
    }

    if (redundancyDetails.near && redundancyDetails.near.length > 0) {
      details.push(`近似重复: ${redundancyDetails.near.length} 处`);
    }

    if (redundancyDetails.template && redundancyDetails.template.totalCoverage > 0) {
      details.push(`模板化内容: ${Math.round(redundancyDetails.template.totalCoverage * 100)}%`);
    }

    if (details.length === 0) {
      return '文本冗余度较低';
    }

    return details.join('； ');
  }

  /**
   * Parse the LLM response for simplification
   */
  private parseSimplificationResponse(response: string): {
    suggestions: SimplificationSuggestion[];
    simplifiedText: string;
    rationale: string;
    lossAnalysis: InformationLossAnalysis;
  } {
    try {
      // Try to parse as JSON
      const jsonStart = response.indexOf('{');
      const jsonEnd = response.lastIndexOf('}') + 1;
      if (jsonStart !== -1 && jsonEnd > jsonStart) {
        const jsonStr = response.substring(jsonStart, jsonEnd);
        const parsed = JSON.parse(jsonStr);

        // Parse suggestions
        const suggestions: SimplificationSuggestion[] = [];
        if (Array.isArray(parsed.suggestions)) {
          for (const s of parsed.suggestions) {
            suggestions.push({
              type: (s.type || 'rewrite') as 'delete' | 'merge' | 'rewrite',
              originalText: s.originalText || '',
              suggestion: s.suggestion || '',
              rationale: s.rationale || '',
              position: s.position || 0,
              confidence: Math.min(1, Math.max(0, s.confidence || 0.5)),
            });
          }
        }

        // Parse loss analysis
        const lossAnalysis: InformationLossAnalysis = {
          potentiallyLost: parsed.lossAnalysis?.potentiallyLost || [],
          clinicalSignificance: (parsed.lossAnalysis?.clinicalSignificance ||
            'none') as 'none' | 'low' | 'medium' | 'high' | 'critical',
          recommendation: parsed.lossAnalysis?.recommendation || '',
          details: parsed.lossAnalysis?.details || {},
        };

        return {
          suggestions,
          simplifiedText: parsed.simplifiedText || '',
          rationale: parsed.rationale || '文本精简建议',
          lossAnalysis,
        };
      }
    } catch (err: any) {
      // Fallback to mock parsing
    }

    // Fallback mock response
    return {
      suggestions: this.generateMockSuggestions(),
      simplifiedText: this.mockSimplifiedText(),
      rationale: '此为模拟响应。配置有效的 LLM API key 后可生成真实的精简建议。',
      lossAnalysis: {
        potentiallyLost: [],
        clinicalSignificance: 'none',
        recommendation: '使用真实的 LLM API 进行精简建议生成',
        details: {},
      },
    };
  }

  /**
   * Generate mock suggestions for testing
   */
  private generateMockSuggestions(): SimplificationSuggestion[] {
    return [
      {
        type: 'merge',
        originalText: '患者因身体不适入院。患者因不适入院。',
        suggestion: '患者因身体不适入院。',
        rationale: '第二句与第一句完全重复',
        position: 0,
        confidence: 0.95,
      },
      {
        type: 'delete',
        originalText: '无明显诱因。无明显原因。',
        suggestion: '删除重复表述',
        rationale: '两处表述意思相同，保留一处即可',
        position: 0,
        confidence: 0.9,
      },
      {
        type: 'rewrite',
        originalText: '患者症状有所缓解，症状好转，症状减轻。',
        suggestion: '患者症状好转',
        rationale: '合并三个重复的描述',
        position: 0,
        confidence: 0.85,
      },
    ];
  }

  /**
   * Generate mock simplified text for testing
   */
  private mockSimplifiedText(): string {
    return `此文本为模拟精简结果。

原始文本包含冗余内容，已根据精简建议进行了合并和删除。
保留了所有关键的临床信息和诊断内容。

如需真实的精简建议，请配置有效的 LLM API key。`;
  }

  /**
   * Generate suggestions for a specific duplicate pair
   */
  async generateDuplicateSuggestion(
    original: string,
    duplicate: string,
    position: number
  ): Promise<SimplificationSuggestion> {
    const prompt = `请为以下重复的病历文本片段生成精简建议。

原始片段1：${original.substring(0, 200)}
重复片段2：${duplicate.substring(0, 200)}

请判断这两段是否表达相同内容。如果是，请建议如何合并。

请以 JSON 格式返回：
{
  "type": "delete" | "merge" | "rewrite",
  "suggestion": "具体的精简建议",
  "rationale": "建议理由",
  "confidence": 0.0-1.0
}`;

    const response = await this.llm.generate(prompt, {
      maxTokens: 500,
      temperature: 0.3,
    });

    try {
      const jsonStart = response.indexOf('{');
      const jsonEnd = response.lastIndexOf('}') + 1;
      if (jsonStart !== -1 && jsonEnd > jsonEnd) {
        const jsonStr = response.substring(jsonStart, jsonEnd);
        const parsed = JSON.parse(jsonStr);

        return {
          type: (parsed.type || 'merge') as 'delete' | 'merge' | 'rewrite',
          originalText: original,
          suggestion: parsed.suggestion || '',
          rationale: parsed.rationale || '',
          position,
          confidence: Math.min(1, Math.max(0, parsed.confidence || 0.5)),
        };
      }
    } catch (err: any) {
      // Return default suggestion
    }

    return {
      type: 'merge',
      originalText: original,
      suggestion: '合并重复内容',
      rationale: '两段文本高度相似',
      position,
      confidence: 0.8,
    };
  }

  /**
   * Analyze information loss for a removed segment
   */
  async analyzeLoss(removedText: string, context: string): Promise<InformationLossAnalysis> {
    const prompt = `请分析以下从病历中删除的内容可能造成的信息损失。

删除的原文：
${removedText.substring(0, 300)}

上下文：
${context.substring(0, 300)}

请分析：
1. 可能丢失哪些临床信息？
2. 丢失的信息临床重要性如何？
3. 有什么改进建议？

请以 JSON 格式返回：
{
  "potentiallyLost": ["损失的信息1", "损失的信息2", ...],
  "clinicalSignificance": "none" | "low" | "medium" | "high" | "critical",
  "recommendation": "改进建议",
  "details": {
    "removedFact": "具体丢失的事实",
    "removedValue": "具体丢失的数值",
    "removedSymbol": "具体丢失的符号/标记"
  }
}`;

    const response = await this.llm.generate(prompt, {
      maxTokens: 500,
      temperature: 0.3,
    });

    try {
      const jsonStart = response.indexOf('{');
      const jsonEnd = response.lastIndexOf('}') + 1;
      if (jsonStart !== -1 && jsonEnd > jsonStart) {
        const jsonStr = response.substring(jsonStart, jsonEnd);
        const parsed = JSON.parse(jsonStr);

        return {
          potentiallyLost: parsed.potentiallyLost || [],
          clinicalSignificance: (parsed.clinicalSignificance ||
            'none') as 'none' | 'low' | 'medium' | 'high' | 'critical',
          recommendation: parsed.recommendation || '',
          details: parsed.details || {},
        };
      }
    } catch (err: any) {
      // Return default analysis
    }

    const significance = determineSignificance(removedText);

    return {
      potentiallyLost: ['可能丢失部分临床细节'],
      clinicalSignificance: significance,
      recommendation: '建议保留重要临床信息',
      details: {},
    };
  }

  /**
   * Generate summary of simplification
   */
  generateSummary(results: SimplificationResult[]): string {
    const totalSuggestions = results.reduce((sum, r) => sum + r.suggestions.length, 0);
    const totalReduction = results.reduce((sum, r) => sum + r.stats.reductionPercentage, 0);

    return `精简建议摘要：
- 总建议数: ${totalSuggestions}
- 平均缩减率: ${results.length > 0 ? Math.round(totalReduction / results.length) : 0}%

建议按优先级处理高冗余度的病历部分，重点关注关键段落的重复内容。`;
  }

  /**
   * Format output based on LLM output mode
   */
  formatOutput(result: SimplificationResult, mode?: LLMOutputMode): string {
    const outputMode = mode || this.options.outputMode || 'summary';

    switch (outputMode) {
      case 'full':
        return this.formatFullOutput(result);
      case 'detailed':
        return this.formatDetailedOutput(result);
      case 'suggestions-only':
        return this.formatSuggestionsOnly(result);
      case 'summary':
      default:
        return this.formatSummaryOutput(result);
    }
  }

  /**
   * Format as full output with all details
   */
  private formatFullOutput(result: SimplificationResult): string {
    let output = '=== LLM 精简分析完整报告 ===\n\n';

    if (result.llmMode && result.usageStats) {
      output += `【模型信息】
- 模型: ${result.model}
- Token 使用: ${result.usageStats.totalTokens}
- 预估成本: $${result.usageStats.estimatedCost.toFixed(4)}

`;
    }

    output += `【精简统计】
- 原始长度: ${result.stats.originalLength} 字符
- 精简后长度: ${result.stats.simplifiedLength} 字符
- 缩减率: ${result.stats.reductionPercentage}%
- 建议数量: ${result.stats.suggestionsCount}

【精简后文本】
${result.simplifiedText}

【精简建议】
`;
    for (const s of result.suggestions) {
      output += `- [${s.type.toUpperCase()}] 置信度: ${(s.confidence * 100).toFixed(0)}%
  原文: ${s.originalText.substring(0, 100)}${s.originalText.length > 100 ? '...' : ''}
  建议: ${s.suggestion}
  理由: ${s.rationale}

`;
    }

    output += `【信息损失分析】
- 临床重要性: ${result.lossAnalysis.clinicalSignificance}
- 可能丢失: ${result.lossAnalysis.potentiallyLost.join(', ') || '无'}
- 建议: ${result.lossAnalysis.recommendation}

【整体策略】
${result.rationale}
`;

    return output;
  }

  /**
   * Format as detailed output with suggestions
   */
  private formatDetailedOutput(result: SimplificationResult): string {
    let output = `=== 精简建议 ===\n`;
    output += `缩减率: ${result.stats.reductionPercentage}% | 建议数: ${result.stats.suggestionsCount}\n\n`;

    for (const s of result.suggestions) {
      output += `[${s.type.toUpperCase()}] ${s.originalText.substring(0, 50)}...\n`;
      output += `  → ${s.suggestion}\n`;
      output += `  理由: ${s.rationale}\n\n`;
    }

    if (result.llmMode && result.usageStats) {
      output += `Token: ${result.usageStats.totalTokens} | 成本: $${result.usageStats.estimatedCost.toFixed(4)}\n`;
    }

    return output;
  }

  /**
   * Format as suggestions only
   */
  private formatSuggestionsOnly(result: SimplificationResult): string {
    let output = '';
    for (const s of result.suggestions) {
      output += `[${s.type.toUpperCase()}] ${s.suggestion}\n`;
    }
    return output.trim();
  }

  /**
   * Format as summary output
   */
  private formatSummaryOutput(result: SimplificationResult): string {
    let output = `精简完成 - 缩减率: ${result.stats.reductionPercentage}% | 建议: ${result.stats.suggestionsCount}条`;

    if (result.llmMode && result.usageStats && this.options.showUsage) {
      output += ` | Token: ${result.usageStats.totalTokens}`;
    }

    if (result.lossAnalysis.clinicalSignificance !== 'none') {
      output += ` | 信息损失: ${result.lossAnalysis.clinicalSignificance}`;
    }

    return output;
  }
}

/**
 * Factory function to create LLM simplifier
 */
export function createLLMSimplifier(options: SimplifierOptions = {}): LLMSimplifier {
  return new LLMSimplifier(options);
}

/**
 * Generate simplification suggestions (convenience function)
 */
export async function generateSimplificationSuggestions(
  text: string,
  redundancyDetails: any,
  options: SimplifierOptions = {}
): Promise<SimplificationResult> {
  const simplifier = createLLMSimplifier(options);
  return simplifier.generateSuggestions(text, redundancyDetails);
}

export default LLMSimplifier;
