/**
 * Redundancy Analyzer - Comprehensive Redundancy Analysis
 *
 * Integrates results from all detectors to calculate overall redundancy
 * scores and provide detailed analysis.
 */

import { DuplicateResult } from '../detector/exactMatcher';
import { SimilarityResult } from '../detector/nearMatcher';
import { TemplateResult } from '../detector/templateMatcher';
import { SemanticSimilarityResult } from '../detector/semanticMatcher';

/**
 * Redundancy analysis result
 */
export interface RedundancyResult {
  summary: {
    totalRedundantCharacters: number;
    totalCharacters: number;
    redundancyPercentage: number;
    exactDuplicates: number;
    nearDuplicates: number;
    semanticDuplicates: number;
    templateUsage: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    overallScore: number;
  };
  details: {
    exact: DuplicateResult[];
    near: SimilarityResult[];
    semantic: SemanticSimilarityResult[];
    template: TemplateResult;
  };
  byModule: Record<string, {
    charCount: number;
    redundantCharCount: number;
    redundancyPercentage: number;
  }>;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  recommendations: string[];
}

/**
 * Analysis options
 */
export interface RedundancyAnalyzerOptions {
  weightExact?: number; // Weight for exact duplicates
  weightNear?: number; // Weight for near duplicates
  weightSemantic?: number; // Weight for semantic duplicates
  weightTemplate?: number; // Weight for template usage
}

/**
 * Default weights
 */
const DEFAULT_WEIGHTS = {
  exact: 1.0,
  near: 0.8,
  semantic: 0.6,
  template: 0.5,
};

/**
 * Default options
 */
const DEFAULT_OPTIONS: RedundancyAnalyzerOptions = {
  weightExact: DEFAULT_WEIGHTS.exact,
  weightNear: DEFAULT_WEIGHTS.near,
  weightSemantic: DEFAULT_WEIGHTS.semantic,
  weightTemplate: DEFAULT_WEIGHTS.template,
};

/**
 * Common EMR modules/sections
 */
const EMR_MODULES = [
  '主诉',
  '现病史',
  '既往史',
  '个人史',
  '家族史',
  '查体',
  '辅助检查',
  '初步诊断',
  '诊断依据',
  '鉴别诊断',
  '诊疗计划',
  '治疗',
  '手术记录',
  '麻醉记录',
  '护理记录',
  '首次病程',
  '病程记录',
  '出院记录',
  '死亡记录',
];

/**
 * Extract EMR module from text
 */
function extractModule(text: string, position: number): string {
  let currentModule = '未知';

  for (const module of EMR_MODULES) {
    const modulePos = text.indexOf(module, Math.max(0, position - 200));
    if (modulePos !== -1 && modulePos < position) {
      // Find the end of this section
      const nextModulePos = EMR_MODULES
        .map(m => text.indexOf(m, modulePos + module.length))
        .filter(p => p !== -1)
        .sort()[0] || text.length;

      if (position < nextModulePos) {
        currentModule = module;
      }
    }
  }

  return currentModule;
}

/**
 * Calculate redundancy score based on weighted factors
 */
function calculateRedundancyScore(
  exactCount: number,
  nearCount: number,
  semanticCount: number,
  templateCoverage: number,
  options: RedundancyAnalyzerOptions
): number {
  // Calculate weighted sum
  const weightedScore = (exactCount * options.weightExact) +
                        (nearCount * options.weightNear) +
                        (semanticCount * options.weightSemantic) +
                        (templateCoverage * 100 * options.weightTemplate);

  // Normalize to 0-100 scale
  // Assuming typical values: 5 exact, 10 near, 5 semantic, 30% template
  const normalizedScore = Math.min(100, (weightedScore / 25) * 100);

  return Math.round(normalizedScore);
}

/**
 * Determine risk level based on redundancy score
 */
export function determineRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
  if (score < 20) {
    return 'low';
  } else if (score < 40) {
    return 'medium';
  } else if (score < 60) {
    return 'high';
  } else {
    return 'critical';
  }
}

/**
 * Generate recommendations based on redundancy analysis
 */
function generateRecommendations(
  exactCount: number,
  nearCount: number,
  semanticCount: number,
  templateCoverage: number,
  modules: string[]
): string[] {
  const recommendations: string[] = [];

  if (exactCount > 0) {
    recommendations.push(`发现 ${exactCount} 处完全重复段落，建议合并或删除重复内容`);
  }

  if (nearCount > 0) {
    recommendations.push(`发现 ${nearCount} 处近似重复段落，建议合并或改写`);
  }

  if (semanticCount > 0) {
    recommendations.push(`发现 ${semanticCount} 处语义重复，建议合并重复的临床表述`);
  }

  if (templateCoverage > 0.4) {
    recommendations.push(`模板化内容占比 ${Math.round(templateCoverage * 100)}%，建议增加个性化内容`);
  }

  if (modules.includes('死亡记录') || modules.includes('死亡讨论')) {
    recommendations.push('死亡记录/死亡讨论需特别仔细核对，避免信息不一致');
  }

  if (modules.length > 0) {
    recommendations.push(`建议按以下模块分类检查：${modules.join('、')}`);
  }

  // General recommendations
  if (recommendations.length === 0) {
    recommendations.push('病历冗余度较低，继续保持良好记录习惯');
  }

  return recommendations;
}

/**
 * Merge overlapping duplicate results
 */
function mergeOverlappingResults<T extends { source?: { position: number; length: number } }>(
  results: T[],
  textLength: number
): T[] {
  if (results.length === 0) return results;

  // Sort by position
  const sorted = [...results].sort((a, b) => {
    const posA = a.source?.position || 0;
    const posB = b.source?.position || 0;
    return posA - posB;
  });

  const merged: T[] = [];
  let lastRange: { start: number; end: number } | null = null;

  for (const result of sorted) {
    const startPos = result.source?.position || 0;
    const length = result.source?.length || 0;
    const endPos = startPos + length;

    if (lastRange && startPos < lastRange.end) {
      // Overlapping - extend range if needed
      if (endPos > lastRange.end) {
        lastRange.end = endPos;
      }
    } else {
      merged.push(result);
      lastRange = { start: startPos, end: endPos };
    }
  }

  return merged;
}

/**
 * RedundancyAnalyzer class
 */
export class RedundancyAnalyzer {
  private options: RedundancyAnalyzerOptions;

  constructor(options: RedundancyAnalyzerOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Analyze redundancy across all detector results
   */
  analyze(
    text: string,
    exactResults: DuplicateResult[],
    nearResults: SimilarityResult[],
    semanticResults: SemanticSimilarityResult[],
    templateResult: TemplateResult
  ): RedundancyResult {
    // Merge overlapping results
    const mergedExact = mergeOverlappingResults(exactResults, text.length);
    const mergedNear = mergeOverlappingResults(nearResults, text.length);
    const mergedSemantic = mergeOverlappingResults(semanticResults, text.length);

    // Calculate redundant character count
    const exactRedundantChars = this.calculateRedundantCharacters(exactResults);
    const nearRedundantChars = this.calculateRedundantCharacters(nearResults);
    const semanticRedundantChars = this.calculateRedundantCharacters(semanticResults);

    const totalRedundantChars = exactRedundantChars + nearRedundantChars + semanticRedundantChars;
    const totalChars = text.length;
    const redundancyPercentage = totalChars > 0 ? (totalRedundantChars / totalChars) * 100 : 0;

    // Calculate redundancy score
    const redundancyScore = calculateRedundancyScore(
      mergedExact.length,
      mergedNear.length,
      mergedSemantic.length,
      templateResult.totalCoverage,
      this.options
    );

    // Determine risk level
    const riskLevel = determineRiskLevel(redundancyScore);

    // Extract modules from text
    const modules = this.extractModulesFromResults(text, exactResults, nearResults, semanticResults);

    // Calculate by-module statistics
    const byModule = this.calculateByModule(text, exactResults, nearResults, semanticResults);

    // Generate recommendations
    const recommendations = generateRecommendations(
      mergedExact.length,
      mergedNear.length,
      mergedSemantic.length,
      templateResult.totalCoverage,
      modules
    );

    return {
      summary: {
        totalRedundantCharacters: totalRedundantChars,
        totalCharacters: totalChars,
        redundancyPercentage: Math.round(redundancyPercentage),
        exactDuplicates: mergedExact.length,
        nearDuplicates: mergedNear.length,
        semanticDuplicates: mergedSemantic.length,
        templateUsage: Math.round(templateResult.totalCoverage * 100),
        riskLevel,
        overallScore: redundancyScore,
      },
      details: {
        exact: mergedExact,
        near: mergedNear,
        semantic: mergedSemantic,
        template: templateResult,
      },
      byModule,
      riskLevel,
      recommendations,
    };
  }

  /**
   * Calculate redundant characters from results
   */
  private calculateRedundantCharacters<T extends {source?: {position: number; length: number}}>(results: T[]): number {
    const positions = new Set<number>();

    for (const result of results) {
      const startPos = result.source?.position || 0;
      const length = result.source?.length || 0;

      for (let i = startPos; i < startPos + length; i++) {
        positions.add(i);
      }
    }

    return positions.size;
  }

  /**
   * Extract EMR modules from results
   */
  private extractModulesFromResults(
    text: string,
    exactResults: DuplicateResult[],
    nearResults: SimilarityResult[],
    semanticResults: SemanticSimilarityResult[]
  ): string[] {
    const modules = new Set<string>();

    // Check all result positions
    const allPositions = [
      ...exactResults.map(r => r.source.position),
      ...nearResults.map(r => r.source.position),
      ...semanticResults.map(r => r.source.position),
    ];

    for (const position of allPositions) {
      const module = extractModule(text, position);
      if (module !== '未知') {
        modules.add(module);
      }
    }

    return Array.from(modules);
  }

  /**
   * Calculate statistics by EMR module
   */
  private calculateByModule(
    text: string,
    exactResults: DuplicateResult[],
    nearResults: SimilarityResult[],
    semanticResults: SemanticSimilarityResult[]
  ): Record<string, { charCount: number; redundantCharCount: number; redundancyPercentage: number }> {
    const moduleStats: Record<string, { charCount: number; coveredPositions: Set<number> }> = {};

    // Initialize modules
    for (const module of EMR_MODULES) {
      const pos = text.indexOf(module);
      if (pos !== -1) {
        const nextPos = EMR_MODULES
          .map(m => text.indexOf(m, pos + module.length))
          .filter(p => p !== -1)
          .sort()[0] || text.length;

        moduleStats[module] = {
          charCount: nextPos - pos,
          coveredPositions: new Set<number>(),
        };
      }
    }

    // If no modules found, use full text as one module
    if (Object.keys(moduleStats).length === 0) {
      moduleStats['全文'] = {
        charCount: text.length,
        coveredPositions: new Set<number>(),
      };
    }

    // Add default module for remainder
    moduleStats['其他'] = {
      charCount: text.length,
      coveredPositions: new Set<number>(),
    };

    // Mark covered positions for each result type
    const markPositions = (results: any[], startPosKey: string, lengthKey: string) => {
      for (const result of results) {
        const startPos = result[startPosKey]?.position || 0;
        const length = result[lengthKey]?.length || 0;
        const endPos = startPos + length;

        // Find which module this belongs to
        let belongsTo = '其他';
        for (const module of EMR_MODULES) {
          const moduleStart = text.indexOf(module);
          if (moduleStart !== -1) {
            const nextPos = EMR_MODULES
              .map(m => text.indexOf(m, moduleStart + module.length))
              .filter(p => p !== -1)
              .sort()[0] || text.length;

            if (startPos >= moduleStart && startPos < nextPos) {
              belongsTo = module;
              break;
            }
          }
        }

        if (moduleStats[belongsTo]) {
          for (let i = startPos; i < endPos; i++) {
            moduleStats[belongsTo].coveredPositions.add(i);
          }
        }
      }
    };

    markPositions(exactResults, 'source', 'length');
    markPositions(nearResults, 'source', 'length');
    markPositions(semanticResults, 'source', 'length');

    // Calculate redundancy percentage for each module
    const result: Record<string, { charCount: number; redundantCharCount: number; redundancyPercentage: number }> = {};

    for (const [module, stats] of Object.entries(moduleStats)) {
      if (stats.charCount > 0) {
        result[module] = {
          charCount: stats.charCount,
          redundantCharCount: stats.coveredPositions.size,
          redundancyPercentage: (stats.coveredPositions.size / stats.charCount) * 100,
        };
      }
    }

    return result;
  }

  /**
   * Calculate weighted redundancy score
   */
  calculateWeightedScore(
    exactCount: number,
    nearCount: number,
    semanticCount: number,
    templateCoverage: number
  ): number {
    return calculateRedundancyScore(
      exactCount,
      nearCount,
      semanticCount,
      templateCoverage,
      this.options
    );
  }

  /**
   * Compare two documents for redundancy similarity
   */
  compareDocuments(
    doc1: string,
    doc2: string,
    doc1Results: RedundancyResult,
    doc2Results: RedundancyResult
  ): {
    similarity: number;
    doc1Redundancy: number;
    doc2Redundancy: number;
    comparison: 'similar' | 'different' | 'doc1_more_redundant' | 'doc2_more_redundant';
  } {
    const redundancy1 = doc1Results.summary.redundancyPercentage;
    const redundancy2 = doc2Results.summary.redundancyPercentage;

    const similarity = 100 - Math.abs(redundancy1 - redundancy2);

    let comparison: 'similar' | 'different' | 'doc1_more_redundant' | 'doc2_more_redundant' = 'similar';
    if (Math.abs(redundancy1 - redundancy2) < 10) {
      comparison = 'similar';
    } else if (redundancy1 > redundancy2) {
      comparison = 'doc1_more_redundant';
    } else {
      comparison = 'doc2_more_redundant';
    }

    return {
      similarity,
      doc1Redundancy: redundancy1,
      doc2Redundancy: redundancy2,
      comparison,
    };
  }

  /**
   * Get detailed analysis by category
   */
  getDetailedAnalysis(
    text: string,
    exactResults: DuplicateResult[],
    nearResults: SimilarityResult[],
    semanticResults: SemanticSimilarityResult[],
    templateResult: TemplateResult
  ): {
    byType: {
      exact: {
        count: number;
        chars: number;
        percentage: number;
        details: DuplicateResult[];
      };
      near: {
        count: number;
        chars: number;
        percentage: number;
        details: SimilarityResult[];
      };
      semantic: {
        count: number;
        chars: number;
        percentage: number;
        details: SemanticSimilarityResult[];
      };
      template: {
        coverage: number;
        level: 'low' | 'medium' | 'high' | 'critical';
      };
    };
  } {
    const exactRedundant = this.calculateRedundantCharacters(exactResults);
    const nearRedundant = this.calculateRedundantCharacters(nearResults);
    const semanticRedundant = this.calculateRedundantCharacters(semanticResults);
    const totalChars = text.length;

    return {
      byType: {
        exact: {
          count: exactResults.length,
          chars: exactRedundant,
          percentage: totalChars > 0 ? (exactRedundant / totalChars) * 100 : 0,
          details: exactResults,
        },
        near: {
          count: nearResults.length,
          chars: nearRedundant,
          percentage: totalChars > 0 ? (nearRedundant / totalChars) * 100 : 0,
          details: nearResults,
        },
        semantic: {
          count: semanticResults.length,
          chars: semanticRedundant,
          percentage: totalChars > 0 ? (semanticRedundant / totalChars) * 100 : 0,
          details: semanticResults,
        },
        template: {
          coverage: templateResult.totalCoverage,
          level: templateResult.riskLevel,
        },
      },
    };
  }
}

/**
 * Factory function to create redundancy analyzer
 */
export function createRedundancyAnalyzer(options: RedundancyAnalyzerOptions = {}): RedundancyAnalyzer {
  return new RedundancyAnalyzer(options);
}

/**
 * Analyze redundancy (convenience function)
 */
export function analyzeRedundancy(
  text: string,
  exactResults: DuplicateResult[],
  nearResults: SimilarityResult[],
  semanticResults: SemanticSimilarityResult[],
  templateResult: TemplateResult,
  options: RedundancyAnalyzerOptions = {}
): RedundancyResult {
  const analyzer = createRedundancyAnalyzer(options);
  return analyzer.analyze(text, exactResults, nearResults, semanticResults, templateResult);
}

export default RedundancyAnalyzer;
