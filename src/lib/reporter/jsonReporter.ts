/**
 * JSON Reporter - Generate Structured JSON Reports for EMR Bloat Scanner
 *
 * Generates comprehensive redundancy detection reports in JSON format
 * with summary, details, and examples.
 */

import { DuplicateResult } from '../detector/exactMatcher';
import { SimilarityResult } from '../detector/nearMatcher';
import { SemanticSimilarityResult } from '../detector/semanticMatcher';
import { TemplateResult } from '../detector/templateMatcher';
import { RedundancyResult } from '../analyzer/redundancyAnalyzer';
import { RiskAssessmentResult } from '../analyzer/riskAssessor';
import { SimplificationResult } from '../llm/simplifier';

/**
 * Report metadata
 */
export interface ReportMetadata {
  version: string;
  generatedAt: string;
  scannerVersion: string;
  inputFiles: string[];
  durationMs?: number;
}

/**
 * Example of redundancy
 */
export interface RedundancyExample {
  type: 'exact' | 'near' | 'semantic' | 'template';
  description: string;
  original: string;
  suggestion?: string;
  locations: {
    file: string;
    position: number;
    length: number;
  }[];
}

/**
 * Package.json data (optional)
 */
interface PackageInfo {
  name: string;
  version: string;
}

/**
 * Main redundancy report structure
 */
export interface RedundancyReport {
  metadata: ReportMetadata;
  summary: {
    totalFiles: number;
    totalDocuments: number;
    totalCharacters: number;
    totalRedundantCharacters: number;
    overallRedundancyPercentage: number;
    exactDuplicates: {
      count: number;
      percentage: number;
    };
    nearDuplicates: {
      count: number;
      percentage: number;
    };
    semanticDuplicates: {
      count: number;
      percentage: number;
    };
    templateUsage: {
      coverage: number;
      riskLevel: string;
    };
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    severityScore: number;
  };
  details: {
    exact: DuplicateResult[];
    near: SimilarityResult[];
    semantic: SemanticSimilarityResult[];
    template: TemplateResult;
  };
  documents: {
    filePath: string;
    fileName: string;
    size: number;
    redundancy: {
      percentage: number;
      riskLevel: string;
      exactCount: number;
      nearCount: number;
      semanticCount: number;
      templateCoverage: number;
    };
  }[];
  examples: RedundancyExample[];
  riskAssessment?: RiskAssessmentResult;
  simplificationSuggestions?: SimplificationResult[];
  packageInfo?: PackageInfo;
}

/**
 * Report options
 */
export interface ReportOptions {
  pretty?: boolean; // Pretty print JSON
  includeDetails?: boolean; // Include full details
  includeExamples?: boolean; // Include examples
  includeDocuments?: boolean; // Include per-document breakdown
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: ReportOptions = {
  pretty: true,
  includeDetails: true,
  includeExamples: true,
  includeDocuments: true,
};

/**
 * JSON Reporter class
 */
export class JsonReporter {
  private options: ReportOptions;
  private version: string;
  private scannerVersion: string;

  constructor(options: ReportOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.version = '1.0.0';
    this.scannerVersion = '1.0.0';
  }

  /**
   * Set version
   */
  setVersion(version: string): void {
    this.version = version;
  }

  /**
   * Set scanner version
   */
  setScannerVersion(version: string): void {
    this.scannerVersion = version;
  }

  /**
   * Generate a complete redundancy report
   */
  generateReport(
    redundancyResults: RedundancyResult[],
    fileInfos: { filePath: string; fileName: string; size: number }[],
    riskResults?: RiskAssessmentResult[],
    simplificationResults?: SimplificationResult[],
    durationMs?: number
  ): string {
    const report: RedundancyReport = {
      metadata: {
        version: this.version,
        generatedAt: new Date().toISOString(),
        scannerVersion: this.scannerVersion,
        inputFiles: fileInfos.map(f => f.filePath),
        durationMs,
      },
      summary: this.generateSummary(redundancyResults),
      details: this.options.includeDetails ? this.generateDetails(redundancyResults) : { exact: [], near: [], semantic: [], template: { type: 'template', templateMatches: [], totalCoverage: 0, riskLevel: 'low' as const } },
      documents: this.options.includeDocuments
        ? this.generateDocuments(redundancyResults, fileInfos)
        : [],
      examples: this.options.includeExamples ? this.generateExamples(redundancyResults) : [],
    };

    if (riskResults && riskResults.length > 0) {
      report.riskAssessment = riskResults[0];
    }

    if (simplificationResults && simplificationResults.length > 0) {
      report.simplificationSuggestions = simplificationResults;
    }

    // Add package info if available
    try {
      const packageJson = require('../../package.json');
      report.packageInfo = {
        name: packageJson.name,
        version: packageJson.version,
      };
    } catch (err: any) {
      // ignore
    }

    return JSON.stringify(report, null, this.options.pretty ? 2 : 0);
  }

  /**
   * Generate summary section
   */
  private generateSummary(redundancyResults: RedundancyResult[]): RedundancyReport['summary'] {
    let totalChars = 0;
    let totalRedundant = 0;
    let totalExact = 0;
    let totalNear = 0;
    let totalSemantic = 0;
    let totalTemplate = 0;

    // Aggregate across all results
    for (const result of redundancyResults) {
      totalChars += result.summary.totalCharacters || 1;
      totalRedundant += result.summary.totalRedundantCharacters;
      totalExact += result.summary.exactDuplicates;
      totalNear += result.summary.nearDuplicates;
      totalSemantic += result.summary.semanticDuplicates;
      totalTemplate += result.summary.templateUsage;
    }

    const numFiles = redundancyResults.length;
    const avgTemplate = numFiles > 0 ? Math.round(totalTemplate / numFiles) : 0;
    const overallRedundancy = totalChars > 0
      ? Math.round((totalRedundant / totalChars) * 100)
      : 0;

    return {
      totalFiles: numFiles,
      totalDocuments: numFiles,
      totalCharacters: totalChars,
      totalRedundantCharacters: totalRedundant,
      overallRedundancyPercentage: overallRedundancy,
      exactDuplicates: {
        count: totalExact,
        percentage: totalChars > 0 ? Math.round((totalExact / totalChars) * 100) : 0,
      },
      nearDuplicates: {
        count: totalNear,
        percentage: totalChars > 0 ? Math.round((totalNear / totalChars) * 100) : 0,
      },
      semanticDuplicates: {
        count: totalSemantic,
        percentage: totalChars > 0 ? Math.round((totalSemantic / totalChars) * 100) : 0,
      },
      templateUsage: {
        coverage: avgTemplate,
        riskLevel: avgTemplate > 60 ? 'critical' : avgTemplate > 40 ? 'high' : avgTemplate > 20 ? 'medium' : 'low',
      },
      riskLevel: overallRedundancy > 60 ? 'critical' : overallRedundancy > 40 ? 'high' : overallRedundancy > 20 ? 'medium' : 'low',
      severityScore: Math.min(100, Math.round(overallRedundancy * 1.5)),
    };
  }

  /**
   * Generate details section
   */
  private generateDetails(redundancyResults: RedundancyResult[]): RedundancyReport['details'] {
    const allExact: DuplicateResult[] = [];
    const allNear: SimilarityResult[] = [];
    const allSemantic: SemanticSimilarityResult[] = [];
    let allTemplate: TemplateResult | null = null;

    for (const result of redundancyResults) {
      allExact.push(...result.details.exact);
      allNear.push(...result.details.near);
      allSemantic.push(...result.details.semantic);

      if (!allTemplate && result.details.template) {
        allTemplate = result.details.template;
      }
    }

    return {
      exact: allExact,
      near: allNear,
      semantic: allSemantic,
      template: allTemplate || {
        type: 'template',
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low',
      },
    };
  }

  /**
   * Generate per-document breakdown
   */
  private generateDocuments(
    redundancyResults: RedundancyResult[],
    fileInfos: { filePath: string; fileName: string; size: number }[]
  ): RedundancyReport['documents'] {
    const map = new Map<string, { filePath: string; fileName: string; size: number }>();
    for (const info of fileInfos) {
      map.set(info.filePath, info);
    }

    const documents: RedundancyReport['documents'] = [];

    for (let i = 0; i < redundancyResults.length; i++) {
      const result = redundancyResults[i];
      const fileInfo = map.get(result.details.exact[0]?.source.text || '') ||
        (i < fileInfos.length ? fileInfos[i] : { filePath: '', fileName: 'unknown', size: 0 });

      documents.push({
        filePath: fileInfo.filePath,
        fileName: fileInfo.fileName,
        size: fileInfo.size,
        redundancy: {
          percentage: result.summary.redundancyPercentage,
          riskLevel: result.summary.riskLevel,
          exactCount: result.summary.exactDuplicates,
          nearCount: result.summary.nearDuplicates,
          semanticCount: result.summary.semanticDuplicates,
          templateCoverage: result.summary.templateUsage,
        },
      });
    }

    return documents;
  }

  /**
   * Generate examples of redundancy
   */
  private generateExamples(redundancyResults: RedundancyResult[]): RedundancyReport['examples'] {
    const examples: RedundancyReport['examples'] = [];

    // Get top examples from each category
    for (const result of redundancyResults) {
      // Add exact duplicate example
      if (result.details.exact.length > 0) {
        examples.push({
          type: 'exact',
          description: '完全重复段落',
          original: result.details.exact[0].source.segment || '',
          suggestion: '删除或合并重复内容',
          locations: [{
            file: result.details.exact[0].source.text,
            position: result.details.exact[0].source.position,
            length: result.details.exact[0].source.length,
          }],
        });
      }

      // Add near duplicate example
      if (result.details.near.length > 0) {
        examples.push({
          type: 'near',
          description: '近似重复段落',
          original: result.details.near[0].source.segment || '',
          suggestion: '合并或改写近似重复内容',
          locations: [{
            file: result.details.near[0].source.text,
            position: result.details.near[0].source.position,
            length: result.details.near[0].source.length,
          }],
        });
      }

      // Add template example
      if (result.details.template.templateMatches.length > 0) {
        examples.push({
          type: 'template',
          description: '模板化内容',
          original: result.details.template.templateMatches[0].matchedText,
          suggestion: '增加个性化内容',
          locations: [{
            file: result.details.template.templateMatches[0].matchedText,
            position: result.details.template.templateMatches[0].position,
            length: result.details.template.templateMatches[0].length,
          }],
        });
      }
    }

    return examples;
  }

  /**
   * Generate a compact (minified) report
   */
  generateCompactReport(...args: Parameters<this['generateReport']>): string {
    return this.generateReport(
      args[0],
      args[1],
      args[2],
      args[3],
      args[4]
    );
  }

  /**
   * Write report to file
   */
  writeToFile(filePath: string, redundancyResults?: RedundancyResult[], fileInfos?: { filePath: string; fileName: string; size: number }[]): void {
    const reportContent = this.generateReport(redundancyResults || [], fileInfos || []);
    // This would use fs.writeFileSync in a real implementation
    // fs.writeFileSync(filePath, reportContent);
  }

  /**
   * Generate report with specific options
   */
  generateWithOptions(
    options: ReportOptions,
    redundancyResults?: RedundancyResult[],
    fileInfos?: { filePath: string; fileName: string; size: number }[],
    riskResults?: RiskAssessmentResult[],
    simplificationResults?: SimplificationResult[]
  ): string {
    const originalOptions = { ...this.options };
    this.options = { ...this.options, ...options };

    try {
      return this.generateReport(redundancyResults || [], fileInfos || [], riskResults, simplificationResults);
    } finally {
      this.options = originalOptions;
    }
  }
}

/**
 * Factory function to create JSON reporter
 */
export function createJsonReporter(options: ReportOptions = {}): JsonReporter {
  return new JsonReporter(options);
}

/**
 * Generate redundancy report (convenience function)
 */
export function generateRedundancyReport(
  redundancyResults: RedundancyResult[],
  fileInfos: { filePath: string; fileName: string; size: number }[],
  options: ReportOptions = {}
): string {
  const reporter = createJsonReporter(options);
  return reporter.generateReport(redundancyResults, fileInfos);
}

/**
 * Generate compact report (minified JSON)
 */
export function generateCompactReport(
  redundancyResults: RedundancyResult[],
  fileInfos: { filePath: string; fileName: string; size: number }[]
): string {
  const reporter = createJsonReporter({ pretty: false });
  return reporter.generateReport(redundancyResults, fileInfos);
}

export default JsonReporter;
