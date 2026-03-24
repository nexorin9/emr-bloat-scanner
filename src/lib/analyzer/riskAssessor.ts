/**
 * Risk Assessor - Clinical Risk Assessment for Redundant EMR
 *
 * Evaluates the clinical risk level of redundant medical records,
 * identifying potentially dangerous patterns.
 */

import { DuplicateResult } from '../detector/exactMatcher';
import { RedundancyResult } from './redundancyAnalyzer';

/**
 * Risk factor definition
 */
export interface RiskFactor {
  id: string;
  type: 'overdue_diagnosis' | 'contradictory_info' | 'critical_section_duplicate' | 'missing_update' | 'template_abuse';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  section?: string;
  affectedText?: string;
  recommendation?: string;
}

/**
 * Risk assessment result
 */
export interface RiskAssessmentResult {
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  severityScore: number;
  riskFactors: RiskFactor[];
  recommendations: string[];
  criticalSections: string[];
  highRiskPatterns: string[];
}

/**
 * Risk assessment options
 */
export interface RiskAssessorOptions {
  enableCriticalSections?: boolean;
  criticalSectionWeights?: Record<string, number>;
}

/**
 * Default weights for critical sections
 */
const DEFAULT_CRITICAL_SECTION_WEIGHTS: Record<string, number> = {
  '死亡记录': 3.0,
  '死亡讨论': 3.0,
  '手术记录': 2.5,
  '首次病程': 2.0,
  '病程记录': 1.5,
  '查体': 1.5,
  '诊断': 1.5,
  '治疗': 1.2,
};

/**
 * Default options
 */
const DEFAULT_OPTIONS: RiskAssessorOptions = {
  enableCriticalSections: true,
  criticalSectionWeights: DEFAULT_CRITICAL_SECTION_WEIGHTS,
};

/**
 * Critical sections that require extra attention
 */
const CRITICAL_SECTIONS = [
  '死亡记录',
  '死亡讨论',
  '手术记录',
  '麻醉记录',
  '抢救记录',
  '首次病程',
  '病程记录',
  '诊断',
  '治疗',
  '手术同意书',
  '麻醉同意书',
];

/**
 * Determine risk level from score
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
 * RiskAssessor class
 */
export class RiskAssessor {
  private options: RiskAssessorOptions;

  constructor(options: RiskAssessorOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Assess risk from redundancy result
   */
  assess(
    redundancyResult: RedundancyResult,
    text: string
  ): RiskAssessmentResult {
    const riskFactors: RiskFactor[] = [];
    let severityScore = 0;

    // Check for overdue diagnosis (diagnosis not updated)
    const overdueDiagnosis = this.checkOverdueDiagnosis(text, redundancyResult);
    if (overdueDiagnosis) {
      riskFactors.push(overdueDiagnosis);
      severityScore += 15;
    }

    // Check for contradictory information
    const contradictoryInfo = this.checkContradictoryInfo(text, redundancyResult);
    if (contradictoryInfo) {
      riskFactors.push(contradictoryInfo);
      severityScore += 25;
    }

    // Check for critical section duplicates
    const criticalSectionDuplicates = this.checkCriticalSections(text, redundancyResult);
    if (criticalSectionDuplicates) {
      riskFactors.push(criticalSectionDuplicates);
      severityScore += 20;
    }

    // Check for missing update pattern
    const missingUpdate = this.checkMissingUpdate(text, redundancyResult);
    if (missingUpdate) {
      riskFactors.push(missingUpdate);
      severityScore += 10;
    }

    // Add template abuse risk factor
    const templateAbuse = this.checkTemplateAbuse(redundancyResult);
    if (templateAbuse) {
      riskFactors.push(templateAbuse);
      severityScore += 10;
    }

    // Calculate final severity score
    severityScore = Math.min(100, severityScore);

    // Determine risk level
    const riskLevel = determineRiskLevel(severityScore);

    // Identify critical sections involved
    const criticalSections = this.getIdentifiedCriticalSections(redundancyResult);

    // Identify high-risk patterns
    const highRiskPatterns = this.getIdentifiedHighRiskPatterns(redundancyResult);

    // Generate recommendations
    const recommendations = this.generateRecommendations(riskFactors, redundancyResult);

    return {
      riskLevel,
      severityScore,
      riskFactors,
      recommendations,
      criticalSections,
      highRiskPatterns,
    };
  }

  /**
   * Check for overdue diagnosis patterns
   */
  private checkOverdueDiagnosis(
    text: string,
    redundancyResult: RedundancyResult
  ): RiskFactor | null {
    // Check if diagnosis section has duplicates suggesting outdated info
    const diagnosisDuplication = redundancyResult.details.exact.some(
      r => r.source.text.includes('诊断') || r.target.text.includes('诊断')
    );

    if (diagnosisDuplication) {
      return {
        id: 'overdue_diagnosis',
        type: 'overdue_diagnosis',
        severity: 'high',
        description: '诊断部分存在重复，可能存在过时诊断未更新',
        section: '诊断',
        affectedText: '诊断相关内容重复',
        recommendation: '检查诊断部分，确保诊断信息是最新的，删除过时诊断记录',
      };
    }

    return null;
  }

  /**
   * Check for contradictory information patterns
   */
  private checkContradictoryInfo(
    text: string,
    redundancyResult: RedundancyResult
  ): RiskFactor | null {
    // Look for patterns that might indicate contradictions
    const contradictoryPatterns = [
      /治好了(.{0,20})症状没有好转/i,
      /好转(.{0,20})病情加重/i,
      /无好转(.{0,20})继续恶化/i,
      /(治愈|痊愈).{0,10}(未好转|无改善)/i,
    ];

    const matches: RegExpExecArray[] = [];
    for (const pattern of contradictoryPatterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        matches.push(match);
      }
    }

    if (matches.length > 0) {
      return {
        id: 'contradictory_info',
        type: 'contradictory_info',
        severity: 'critical',
        description: '发现可能矛盾的信息描述',
        section: '病程记录',
        affectedText: matches[0].input.substring(0, 100),
        recommendation: '仔细检查病程记录中的矛盾信息，确认诊疗过程的准确性',
      };
    }

    return null;
  }

  /**
   * Check for critical section duplicates
   */
  private checkCriticalSections(
    text: string,
    redundancyResult: RedundancyResult
  ): RiskFactor | null {
    const criticalSections = CRITICAL_SECTIONS.filter(section =>
      redundancyResult.byModule[section] &&
      redundancyResult.byModule[section].redundancyPercentage > 30
    );

    if (criticalSections.length > 0) {
      // Find the most severe critical section
      let maxSeverity = 1.0;
      let affectedSection = '';
      for (const section of criticalSections) {
        const weight = this.options.criticalSectionWeights?.[section] || 1.0;
        if (weight > maxSeverity) {
          maxSeverity = weight;
          affectedSection = section;
        }
      }

      const severity = maxSeverity >= 2.5 ? 'critical' : maxSeverity >= 2.0 ? 'high' : 'medium';

      return {
        id: 'critical_section_duplicate',
        type: 'critical_section_duplicate',
        severity,
        description: `关键段落(${affectedSection})存在重复`,
        section: affectedSection,
        affectedText: `重复率: ${redundancyResult.byModule[affectedSection]?.redundancyPercentage}%`,
        recommendation: `关键段落(${affectedSection})重复率过高，请仔细核对内容，确保信息一致且最新`,
      };
    }

    return null;
  }

  /**
   * Check for missing update pattern
   */
  private checkMissingUpdate(
    text: string,
    redundancyResult: RedundancyResult
  ): RiskFactor | null {
    // Check for patterns suggesting stale information
    const missingUpdatePatterns = [
      /(入院|就诊).{0,30}(好转|治愈|出院)/gi,
      /(症状|病情).{0,30}(无变化|无好转|无改善)/gi,
      /(治疗|用药).{0,30}(无效|无缓解|无效)/gi,
    ];

    let foundPattern = false;
    for (const pattern of missingUpdatePatterns) {
      if (pattern.test(text)) {
        foundPattern = true;
        break;
      }
    }

    if (foundPattern && redundancyResult.summary.redundancyPercentage > 20) {
      return {
        id: 'missing_update',
        type: 'missing_update',
        severity: 'medium',
        description: '发现可能缺失更新的记录模式',
        section: '病程记录',
        affectedText: '病程记录更新不足',
        recommendation: '检查病程记录，确保及时更新患者病情变化和治疗反应',
      };
    }

    return null;
  }

  /**
   * Check for template abuse
   */
  private checkTemplateAbuse(redundancyResult: RedundancyResult): RiskFactor | null {
    if (redundancyResult.summary.templateUsage > 60) {
      return {
        id: 'template_abuse',
        type: 'template_abuse',
        severity: 'high',
        description: '模板化内容占比过高',
        section: '全文',
        affectedText: `模板化内容占比 ${redundancyResult.summary.templateUsage}%`,
        recommendation: '病历过于依赖模板，建议增加个性化内容，反映患者具体情况',
      };
    }

    return null;
  }

  /**
   * Identify critical sections with redundancy
   */
  private getIdentifiedCriticalSections(redundancyResult: RedundancyResult): string[] {
    const sections: string[] = [];

    for (const section of CRITICAL_SECTIONS) {
      if (redundancyResult.byModule[section]) {
        const redundancy = redundancyResult.byModule[section].redundancyPercentage;
        if (redundancy > 20) {
          sections.push(section);
        }
      }
    }

    return sections;
  }

  /**
   * Identify high-risk patterns
   */
  private getIdentifiedHighRiskPatterns(redundancyResult: RedundancyResult): string[] {
    const patterns: string[] = [];

    if (redundancyResult.summary.exactDuplicates > 5) {
      patterns.push('存在多处完全重复段落');
    }

    if (redundancyResult.summary.nearDuplicates > 10) {
      patterns.push('存在大量近似重复段落');
    }

    if (redundancyResult.summary.semanticDuplicates > 3) {
      patterns.push('存在多处语义重复');
    }

    if (redundancyResult.summary.templateUsage > 40) {
      patterns.push('模板化内容占比高');
    }

    if (redundancyResult.summary.riskLevel === 'critical') {
      patterns.push('综合风险等级为危急');
    }

    return patterns;
  }

  /**
   * Generate recommendations based on risk factors
   */
  private generateRecommendations(
    riskFactors: RiskFactor[],
    redundancyResult: RedundancyResult
  ): string[] {
    const recommendations: string[] = [];

    if (riskFactors.length === 0) {
      recommendations.push('未发现明显风险因素，病历记录质量良好');
    } else {
      for (const factor of riskFactors) {
        if (factor.recommendation) {
          recommendations.push(factor.recommendation);
        }
      }
    }

    // Add general recommendations
    if (redundancyResult.summary.redundancyPercentage > 30) {
      recommendations.push('病历冗余度超过 30%，建议进行病历精简');
    }

    if (redundancyResult.summary.exactDuplicates > 0) {
      recommendations.push('检查并合并完全重复的段落');
    }

    return recommendations;
  }

  /**
   * Assess risk from individual text
   */
  assessDirect(
    text: string,
    exactResults: DuplicateResult[],
    nearResults: any[],
    semanticResults: any[],
    templateCoverage: number
  ): RiskAssessmentResult {
    const redundancyResult: RedundancyResult = {
      summary: {
        totalRedundantCharacters: 0,
        totalCharacters: text.length,
        redundancyPercentage: 0,
        exactDuplicates: exactResults.length,
        nearDuplicates: nearResults.length,
        semanticDuplicates: semanticResults.length,
        templateUsage: Math.round(templateCoverage * 100),
        riskLevel: 'low',
        overallScore: 0,
      },
      details: {
        exact: exactResults,
        near: nearResults,
        semantic: semanticResults,
        template: {
          type: 'template',
          templateMatches: [],
          totalCoverage: templateCoverage,
          riskLevel: determineRiskLevel(templateCoverage * 100),
        },
      },
      byModule: {},
      riskLevel: 'low',
      recommendations: [],
    };

    return this.assess(redundancyResult, text);
  }

  /**
   * Calculate risk score for high-risk scenarios
   */
  calculateHighRiskScore(
    text: string,
    criticalSection: string,
    duplicationCount: number
  ): number {
    let score = 0;

    // Base score for critical section
    const criticalWeight = this.options.criticalSectionWeights?.[criticalSection] || 1.0;
    score += 25 * criticalWeight;

    // Add score for duplication count
    score += duplicationCount * 5;

    return Math.min(100, score);
  }

  /**
   * Check for death record duplication (high risk)
   */
  checkDeathRecordPattern(text: string, redundancyResult: RedundancyResult): RiskFactor | null {
    if (text.includes('死亡记录') || text.includes('死亡讨论')) {
      const deathSection = redundancyResult.byModule['死亡记录'] || redundancyResult.byModule['死亡讨论'];
      if (deathSection && deathSection.redundancyPercentage > 20) {
        return {
          id: 'death_record_duplicate',
          type: 'critical_section_duplicate',
          severity: 'critical',
          description: '死亡记录/死亡讨论存在重复，可能有信息不一致的风险',
          section: '死亡记录/死亡讨论',
          affectedText: `重复率: ${deathSection.redundancyPercentage}%`,
          recommendation: '死亡记录/死亡讨论至关重要，必须确保内容准确、一致、最新。请仔细核对。',
        };
      }
    }

    return null;
  }
}

/**
 * Factory function to create risk assessor
 */
export function createRiskAssessor(options: RiskAssessorOptions = {}): RiskAssessor {
  return new RiskAssessor(options);
}

/**
 * Assess risk (convenience function)
 */
export function assessRisk(
  redundancyResult: RedundancyResult,
  text: string,
  options: RiskAssessorOptions = {}
): RiskAssessmentResult {
  const assessor = createRiskAssessor(options);
  return assessor.assess(redundancyResult, text);
}

export default RiskAssessor;
