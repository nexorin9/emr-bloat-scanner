/**
 * Template Matcher - Template Usage Detection for EMR
 *
 * Identifies templated content in electronic medical records,
 * such as common phrases and standard expressions.
 */

/**
 * Template match result
 */
export interface TemplateMatch {
  templateName: string;
  matchedText: string;
  position: number;
  length: number;
  confidence: number;
  coverageRatio: number;
}

/**
 * Template detection result
 */
export interface TemplateResult {
  type: 'template';
  templateMatches: TemplateMatch[];
  totalCoverage: number; // Percentage of text covered by templates
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Template detection options
 */
export interface TemplateMatcherOptions {
  sensitivity?: 'low' | 'medium' | 'high'; // affects threshold
  minMatchLength?: number;
  minConfidence?: number;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: TemplateMatcherOptions = {
  sensitivity: 'medium',
  minMatchLength: 10,
  minConfidence: 0.7,
};

/**
 * Common EMR template phrases (Chinese)
 * Categorized by medical context
 */
const EMR_TEMPLATES: Record<string, string[]> = {
  // Patient information templates
  patient_info: [
    '患者因',
    '入院时',
    '神志清',
    '精神可',
    '自动体位',
    '查体见',
    '发育正常',
    '营养良好',
    '步入病房',
    '轮椅推入',
    '平车推送',
    '患者自述',
    '诉',
  ],

  // History of present illness templates
  hpi: [
    '现病史：',
    '患者于',
    '日前因',
    '出现',
    '症状',
    '无明显诱因',
    '行',
    '检查',
    '诊断为',
    '予以',
    '治疗',
    '症状',
    '持续',
    '加重',
    '缓解',
    '未出现',
    '无明显',
  ],

  // Physical examination templates
  physical_exam: [
    'T：',
    'P：',
    'R：',
    'BP：',
    '神志清',
    '精神可',
    '查体见',
    '皮肤粘膜',
    '浅表淋巴结',
    '头颅',
    '颈软',
    '双肺',
    '心界',
    '心率',
    '腹平软',
    '肝脾',
    '四肢',
    '脊柱',
    '神经系统',
    '生理反射',
    '病理反射',
  ],

  // Diagnosis templates
  diagnosis: [
    '初步诊断：',
    '诊断：',
    '主要诊断：',
    '继发',
    '并发症',
    '入院诊断：',
    '出院诊断：',
    '确诊',
    '考虑',
    '疑似',
    '排除',
  ],

  // Treatment templates
  treatment: [
    '予以',
    '给予',
    '应用',
    '使用',
    '进行',
    '实施',
    '治疗',
    '药物',
    '手术',
    '护理',
    '观察',
    '监测',
    '随访',
    '复查',
  ],

  // Medical advice templates
  advice: [
    '建议',
    '注意',
    '避免',
    '保持',
    '适量',
    '定期',
    '按时',
    '饭前',
    '饭后',
    '口服',
    '静脉滴注',
    '肌肉注射',
    '皮下注射',
    '每日',
    '每次',
    '疗程',
  ],

  // Intensive care templates
  icu: [
    'icomment',
    '特.level',
    '一级护理',
    '二级护理',
    '三级护理',
    '心电监护',
    '血氧饱和度',
    '生命体征',
    '吸氧',
    '吸痰',
    '约束',
    '留陪',
  ],

  // General templates
  general: [
    '详细询问',
    '仔细检查',
    '综合分析',
    '明确诊断',
    '制定方案',
    '积极治疗',
    '密切观察',
    '及时处理',
    '随时评估',
    '动态监测',
    '综合评估',
    '多学科',
    'MDT讨论',
  ],
};

/**
 * Calculate sensitivity threshold
 */
function getSensitivityThreshold(sensitivity: string): number {
  switch (sensitivity) {
    case 'low':
      return 0.9; // Require higher confidence match
    case 'high':
      return 0.6; // Lower threshold, more matches
    default:
      return 0.7; // medium
  }
}

/**
 * Find template matches in text
 */
export function findTemplateMatches(text: string, minMatchLength: number = 10): TemplateMatch[] {
  const matches: TemplateMatch[] = [];
  const matchedPositions = new Set<number>();

  // Check each category
  for (const [category, templates] of Object.entries(EMR_TEMPLATES)) {
    for (const template of templates) {
      const index = text.indexOf(template);
      if (index !== -1) {
        // Ensure we don't count overlapping matches
        let canAdd = true;
        for (let i = index; i < index + template.length; i++) {
          if (matchedPositions.has(i)) {
            canAdd = false;
            break;
          }
        }

        if (canAdd && template.length >= minMatchLength) {
          for (let i = index; i < index + template.length; i++) {
            matchedPositions.add(i);
          }

          matches.push({
            templateName: `${category}.${template}`,
            matchedText: template,
            position: index,
            length: template.length,
            confidence: 1.0,
            coverageRatio: 0,
          });
        }
      }
    }
  }

  return matches;
}

/**
 * Calculate coverage ratio for template matches
 */
function calculateCoverage(matches: TemplateMatch[], textLength: number): number {
  if (textLength === 0) return 0;

  let coveredLength = 0;
  const coveredRanges: { start: number; end: number }[] = [];

  // Merge overlapping ranges
  for (const match of matches) {
    let merged = false;
    for (const range of coveredRanges) {
      if (match.position <= range.end && match.position + match.length >= range.start) {
        range.start = Math.min(range.start, match.position);
        range.end = Math.max(range.end, match.position + match.length);
        merged = true;
        break;
      }
    }
    if (!merged) {
      coveredRanges.push({
        start: match.position,
        end: match.position + match.length,
      });
    }
  }

  // Sum up covered length
  for (const range of coveredRanges) {
    coveredLength += range.end - range.start;
  }

  return coveredLength / textLength;
}

/**
 * Determine risk level based on template usage
 */
export function determineRiskLevel(coverageRatio: number): 'low' | 'medium' | 'high' | 'critical' {
  if (coverageRatio < 0.2) {
    return 'low';
  } else if (coverageRatio < 0.4) {
    return 'medium';
  } else if (coverageRatio < 0.6) {
    return 'high';
  } else {
    return 'critical';
  }
}

/**
 * TemplateMatcher class
 */
export class TemplateMatcher {
  private options: TemplateMatcherOptions;

  constructor(options: TemplateMatcherOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Set sensitivity level
   */
  setSensitivity(level: 'low' | 'medium' | 'high'): void {
    this.options.sensitivity = level;
  }

  /**
   * Detect template usage in text
   */
  detectTemplates(text: string): TemplateResult {
    const minMatchLength = this.options.minMatchLength || 10;
    const minConfidence = this.options.minConfidence || 0.7;
    const threshold = getSensitivityThreshold(this.options.sensitivity || 'medium');

    // Find all template matches
    const matches = findTemplateMatches(text, minMatchLength);

    // Filter by confidence threshold
    const filteredMatches = matches.filter(m => m.confidence >= minConfidence);

    // Calculate coverage
    const coverageRatio = calculateCoverage(filteredMatches, text.length);

    // Determine risk level
    const riskLevel = determineRiskLevel(coverageRatio);

    // Update coverage ratio for each match
    const formattedMatches = filteredMatches.map(m => ({
      ...m,
      coverageRatio: m.length / text.length,
    }));

    return {
      type: 'template',
      templateMatches: formattedMatches,
      totalCoverage: coverageRatio,
      riskLevel,
    };
  }

  /**
   * Check if text has significant template usage
   */
  hasSignificantTemplateUsage(text: string, threshold: number = 0.7): boolean {
    const result = this.detectTemplates(text);
    return result.totalCoverage >= threshold;
  }

  /**
   * Get detailed analysis of template usage
   */
  getAnalysis(text: string): {
    overall: {
      totalTemplates: number;
      totalCoverage: number;
      riskLevel: 'low' | 'medium' | 'high' | 'critical';
    };
    byCategory: Record<string, { count: number; coverage: number }>;
  } {
    const minMatchLength = this.options.minMatchLength || 10;

    // Find all matches
    const matches = findTemplateMatches(text, minMatchLength);

    // Group by category
    const byCategory: Record<string, string[]> = {};
    for (const match of matches) {
      const parts = match.templateName.split('.');
      const category = parts.length > 1 ? parts[0] : 'unknown';
      if (!byCategory[category]) {
        byCategory[category] = [];
      }
      byCategory[category].push(match.matchedText);
    }

    // Calculate coverage by category
    const coverageByCategory: Record<string, { count: number; coverage: number }> = {};
    let totalCovered = 0;

    for (const [category, categoryMatches] of Object.entries(byCategory)) {
      const coveredRanges: { start: number; end: number }[] = [];
      for (const match of matches) {
        if (match.templateName.startsWith(category + '.')) {
          let merged = false;
          for (const range of coveredRanges) {
            if (match.position <= range.end && match.position + match.length >= range.start) {
              range.start = Math.min(range.start, match.position);
              range.end = Math.max(range.end, match.position + match.length);
              merged = true;
              break;
            }
          }
          if (!merged) {
            coveredRanges.push({
              start: match.position,
              end: match.position + match.length,
            });
          }
        }
      }

      let coveredLength = 0;
      for (const range of coveredRanges) {
        coveredLength += range.end - range.start;
      }

      coverageByCategory[category] = {
        count: categoryMatches.length,
        coverage: coveredLength / Math.max(1, text.length),
      };
      totalCovered += coveredLength;
    }

    // Remove categories with zero coverage
    for (const category of Object.keys(coverageByCategory)) {
      if (coverageByCategory[category].coverage === 0) {
        delete coverageByCategory[category];
      }
    }

    // Calculate overall coverage
    const overallCoverage = totalCovered / Math.max(1, text.length);
    const riskLevel = determineRiskLevel(overallCoverage);

    return {
      overall: {
        totalTemplates: matches.length,
        totalCoverage: overallCoverage,
        riskLevel,
      },
      byCategory: coverageByCategory,
    };
  }

  /**
   * Get list of template phrases that match the text
   */
  getMatchingTemplates(text: string): string[] {
    const matches = findTemplateMatches(text, this.options.minMatchLength || 10);
    return matches.map(m => m.matchedText);
  }

  /**
   * Get category distribution of template usage
   */
  getCategoryDistribution(text: string): Record<string, number> {
    const analysis = this.getAnalysis(text);
    return Object.fromEntries(
      Object.entries(analysis.byCategory).map(([cat, data]) => [cat, data.count])
    );
  }

  /**
   * Identify specific template phrases used
   */
  identifyUsedTemplates(text: string): {
    [category: string]: string[];
  } {
    const result: { [category: string]: string[] } = {};
    const matches = findTemplateMatches(text, this.options.minMatchLength || 10);

    for (const match of matches) {
      const parts = match.templateName.split('.');
      const category = parts.length > 1 ? parts[0] : 'unknown';
      if (!result[category]) {
        result[category] = [];
      }
      if (!result[category].includes(match.matchedText)) {
        result[category].push(match.matchedText);
      }
    }

    return result;
  }

  /**
   * Calculate template usage score (0-100)
   */
  calculateTemplateScore(text: string): number {
    const result = this.detectTemplates(text);
    // Convert coverage ratio to score (0-100)
    return Math.round(result.totalCoverage * 100);
  }
}

/**
 * Factory function to create template matcher
 */
export function createTemplateMatcher(options: TemplateMatcherOptions = {}): TemplateMatcher {
  return new TemplateMatcher(options);
}

/**
 * Detect template usage (convenience function)
 */
export function detectTemplateUsage(text: string, options: TemplateMatcherOptions = {}): TemplateResult {
  const matcher = createTemplateMatcher(options);
  return matcher.detectTemplates(text);
}

/**
 * Get template analysis (convenience function)
 */
export function analyzeTemplateUsage(text: string, options: TemplateMatcherOptions = {}): {
  overall: {
    totalTemplates: number;
    totalCoverage: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
  };
  byCategory: Record<string, { count: number; coverage: number }>;
} {
  const matcher = createTemplateMatcher(options);
  return matcher.getAnalysis(text);
}

export default TemplateMatcher;
