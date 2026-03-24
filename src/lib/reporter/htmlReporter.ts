/**
 * HTML Reporter - Generate Human-Readable HTML Reports for EMR Bloat Scanner
 *
 * Generates interactive HTML reports with visual representation
 * of redundancy detection results.
 */

import { RedundancyResult } from '../analyzer/redundancyAnalyzer';
import { DuplicateResult } from '../detector/exactMatcher';
import { SimilarityResult } from '../detector/nearMatcher';
import { TemplateResult } from '../detector/templateMatcher';

/**
 * HTML report data
 */
export interface HtmlReportData {
  metadata: {
    title: string;
    generatedAt: string;
    inputFiles: number;
    files: string[];
  };
  summary: {
    totalDocuments: number;
    totalCharacters: number;
    redundantCharacters: number;
    redundancyPercentage: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    exactDuplicates: number;
    nearDuplicates: number;
    semanticDuplicates: number;
    templateUsage: number;
    severityScore: number;
  };
  details: {
    exact: DuplicateResult[];
    near: SimilarityResult[];
    template: TemplateResult;
  };
  byModule: Record<string, {
    charCount: number;
    redundantCharCount: number;
    redundancyPercentage: number;
  }>;
  examples: {
    type: string;
    original: string;
    suggestion?: string;
    location: string;
  }[];
}

/**
 * HTML report options
 */
export interface HtmlReporterOptions {
  title?: string;
  includeExamples?: boolean;
  enableCollapsible?: boolean;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: HtmlReporterOptions = {
  title: '病历冗余度扫描报告',
  includeExamples: true,
  enableCollapsible: true,
};

/**
 * Risk level colors
 */
const RISK_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  low: { bg: '#d4edda', text: '#155724', border: '#c3e6cb' },
  medium: { bg: '#fff3cd', text: '#856404', border: '#ffeeba' },
  high: { bg: '#f8d7da', text: '#721c24', border: '#f5c6cb' },
  critical: { bg: '#f5c6cb', text: '#721c24', border: '#f5c6cb' },
};

/**
 * HTML Reporter class
 */
export class HtmlReporter {
  private options: HtmlReporterOptions;

  constructor(options: HtmlReporterOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Generate HTML report from redundancy results
   */
  generateReport(
    redundancyResults: RedundancyResult[],
    inputFiles: string[]
  ): string {
    const reportData: HtmlReportData = {
      metadata: {
        title: this.options.title || '病历冗余度扫描报告',
        generatedAt: new Date().toLocaleString('zh-CN'),
        inputFiles: redundancyResults.length,
        files: inputFiles,
      },
      summary: this.generateSummary(redundancyResults),
      details: this.generateDetails(redundancyResults),
      byModule: this.generateByModule(redundancyResults),
      examples: this.generateExamples(redundancyResults),
    };

    return this.buildHtml(reportData);
  }

  /**
   * Generate summary section data
   */
  private generateSummary(redundancyResults: RedundancyResult[]): HtmlReportData['summary'] {
    let totalDocs = 0;
    let totalChars = 0;
    let totalRedundant = 0;
    let totalExact = 0;
    let totalNear = 0;
    let totalSemantic = 0;
    let totalTemplate = 0;
    let avgSeverity = 0;

    for (const result of redundancyResults) {
      totalDocs++;
      totalChars += result.summary.totalCharacters;
      totalRedundant += result.summary.totalRedundantCharacters;
      totalExact += result.summary.exactDuplicates;
      totalNear += result.summary.nearDuplicates;
      totalSemantic += result.summary.semanticDuplicates;
      totalTemplate += result.summary.templateUsage;
      avgSeverity += result.summary.overallScore;
    }

    avgSeverity = totalDocs > 0 ? avgSeverity / totalDocs : 0;

    const redundancyPercentage = totalChars > 0
      ? Math.round((totalRedundant / totalChars) * 100)
      : 0;

    // Determine risk level based on redundancy percentage
    let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
    if (redundancyPercentage >= 60) riskLevel = 'critical';
    else if (redundancyPercentage >= 40) riskLevel = 'high';
    else if (redundancyPercentage >= 20) riskLevel = 'medium';

    return {
      totalDocuments: totalDocs,
      totalCharacters: totalChars,
      redundantCharacters: totalRedundant,
      redundancyPercentage,
      riskLevel,
      exactDuplicates: totalExact,
      nearDuplicates: totalNear,
      semanticDuplicates: totalSemantic,
      templateUsage: Math.round(totalTemplate / totalDocs) || 0,
      severityScore: Math.round(avgSeverity),
    };
  }

  /**
   * Generate details section data
   */
  private generateDetails(redundancyResults: RedundancyResult[]): HtmlReportData['details'] {
    const allExact: DuplicateResult[] = [];
    const allNear: SimilarityResult[] = [];
    let allTemplate: TemplateResult | null = null;

    for (const result of redundancyResults) {
      allExact.push(...result.details.exact);
      allNear.push(...result.details.near);

      if (!allTemplate && result.details.template) {
        allTemplate = result.details.template;
      }
    }

    return {
      exact: allExact,
      near: allNear,
      template: allTemplate || {
        type: 'template',
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low',
      },
    };
  }

  /**
   * Generate by-module breakdown
   */
  private generateByModule(redundancyResults: RedundancyResult[]): Record<string, any> {
    const modules: Record<string, { charCount: number; redundantCharCount: number }> = {};

    for (const result of redundancyResults) {
      for (const [moduleName, moduleData] of Object.entries(result.byModule)) {
        if (!modules[moduleName]) {
          modules[moduleName] = {
            charCount: 0,
            redundantCharCount: 0,
          };
        }
        modules[moduleName].charCount += moduleData.charCount;
        modules[moduleName].redundantCharCount += moduleData.redundantCharCount;
      }
    }

    // Calculate percentages
    const result: Record<string, any> = {};
    for (const [moduleName, data] of Object.entries(modules)) {
      result[moduleName] = {
        charCount: data.charCount,
        redundantCharCount: data.redundantCharCount,
        redundancyPercentage: data.charCount > 0
          ? Math.round((data.redundantCharCount / data.charCount) * 100)
          : 0,
      };
    }

    return result;
  }

  /**
   * Generate examples
   */
  private generateExamples(redundancyResults: RedundancyResult[]): HtmlReportData['examples'] {
    const examples: HtmlReportData['examples'] = [];

    for (const result of redundancyResults) {
      if (result.details.exact.length > 0) {
        examples.push({
          type: '完全重复',
          original: result.details.exact[0].source.segment?.substring(0, 100) || '',
          suggestion: '删除或合并重复内容',
          location: result.details.exact[0].source.text || '',
        });
      }

      if (result.details.near.length > 0) {
        examples.push({
          type: '近似重复',
          original: result.details.near[0].source.segment?.substring(0, 100) || '',
          suggestion: '合并或改写近似重复内容',
          location: result.details.near[0].source.text || '',
        });
      }

      if (result.details.template.templateMatches.length > 0) {
        examples.push({
          type: '模板化内容',
          original: result.details.template.templateMatches[0]?.matchedText || '',
          suggestion: '增加个性化内容',
          location: '模板检测',
        });
      }
    }

    return examples;
  }

  /**
   * Build HTML content from report data
   */
  private buildHtml(data: HtmlReportData): string {
    const riskColor = RISK_COLORS[data.summary.riskLevel] || RISK_COLORS.low;

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${data.metadata.title}</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background: #f5f5f5;
      padding: 20px;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
    }
    .header {
      background: #fff;
      padding: 20px;
      border-radius: 8px;
      margin-bottom: 20px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header h1 {
      font-size: 24px;
      margin-bottom: 10px;
      color: #2c3e50;
    }
    .header .meta {
      color: #666;
      font-size: 14px;
    }
    .risk-score {
      background: ${riskColor.bg};
      color: ${riskColor.text};
      border: 2px solid ${riskColor.border};
      padding: 15px 20px;
      border-radius: 8px;
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .risk-score .score {
      font-size: 48px;
      font-weight: bold;
    }
    .risk-score .label {
      font-size: 24px;
      text-transform: uppercase;
    }
    .card {
      background: #fff;
      border-radius: 8px;
      margin-bottom: 20px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    .card-header {
      background: #f8f9fa;
      padding: 15px 20px;
      border-bottom: 1px solid #eee;
      font-weight: 600;
      font-size: 16px;
    }
    .card-body {
      padding: 20px;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 20px;
    }
    .stat-item {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 6px;
      text-align: center;
    }
    .stat-item .value {
      font-size: 24px;
      font-weight: bold;
      color: #2c3e50;
    }
    .stat-item .label {
      color: #666;
      font-size: 12px;
      margin-top: 5px;
    }
    .progress-bar {
      height: 10px;
      background: #e9ecef;
      border-radius: 5px;
      overflow: hidden;
      margin: 10px 0;
    }
    .progress-fill {
      height: 100%;
      background: var(--color);
      transition: width 0.3s ease;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
    }
    .table th,
    .table td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #eee;
    }
    .table th {
      background: #f8f9fa;
      font-weight: 600;
    }
    .table tr:hover {
      background: #f8f9fa;
    }
    .collapsible {
      cursor: pointer;
    }
    .collapsible::before {
      content: '▼ ';
      display: inline-block;
      transition: transform 0.3s;
    }
    .collapsible.collapsed::before {
      transform: rotate(-90deg);
    }
    .collapsible-content {
      display: block;
    }
    .collapsible-content.hidden {
      display: none;
    }
    .badge {
      display: inline-block;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge-exact {
      background: #e3f2fd;
      color: #1565c0;
    }
    .badge-near {
      background: #fff3e0;
      color: #ef6c00;
    }
    .badge-template {
      background: #f3e5f5;
      color: #7b1fa2;
    }
    .example-box {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    .example-box .original {
      margin-bottom: 10px;
      padding: 10px;
      background: #fff;
      border-left: 3px solid #2196f3;
      font-family: 'Courier New', monospace;
      font-size: 13px;
    }
    .example-box .suggestion {
      color: #2e7d32;
      font-weight: 500;
    }
    .risk-level-low { color: #2e7d32; }
    .risk-level-medium { color: #f57c00; }
    .risk-level-high { color: #d32f2f; }
    .risk-level-critical { color: #b71c1c; font-weight: bold; }
    .module-card {
      margin-bottom: 15px;
    }
    .module-card h4 {
      margin-bottom: 10px;
      font-size: 14px;
    }
    .empty-state {
      text-align: center;
      padding: 40px;
      color: #666;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${data.metadata.title}</h1>
      <div class="meta">
        <span>生成时间: ${data.metadata.generatedAt}</span>
        <span style="margin-left: 20px;">处理文件: ${data.metadata.inputFiles} 个</span>
      </div>
    </div>

    <!-- Risk Score Card -->
    <div class="risk-score">
      <div>
        <div class="score">${data.summary.severityScore}/100</div>
        <div class="label">风险等级: <span class="risk-level-${data.summary.riskLevel}">
          ${data.summary.riskLevel === 'low' ? '低' : data.summary.riskLevel === 'medium' ? '中' : data.summary.riskLevel === 'high' ? '高' : '危急'}
        </span></div>
      </div>
      <div style="text-align: right;">
        <div>冗余度: <strong style="font-size: 20px;">${data.summary.redundancyPercentage}%</strong></div>
        <div style="font-size: 12px; opacity: 0.8;">共 ${data.summary.totalCharacters} 字符，${data.summary.redundantCharacters} 字冗余</div>
      </div>
    </div>

    <!-- Summary Stats -->
    <div class="card">
      <div class="card-header">总体统计</div>
      <div class="card-body">
        <div class="stats-grid">
          <div class="stat-item">
            <div class="value">${data.summary.totalDocuments}</div>
            <div class="label">文件数量</div>
          </div>
          <div class="stat-item">
            <div class="value">${data.summary.totalCharacters.toLocaleString()}</div>
            <div class="label">总字符数</div>
          </div>
          <div class="stat-item">
            <div class="value">${data.summary.exactDuplicates}</div>
            <div class="label">完全重复</div>
          </div>
          <div class="stat-item">
            <div class="value">${data.summary.nearDuplicates}</div>
            <div class="label">近似重复</div>
          </div>
          <div class="stat-item">
            <div class="value">${data.summary.semanticDuplicates}</div>
            <div class="label">语义重复</div>
          </div>
          <div class="stat-item">
            <div class="value">${data.summary.templateUsage}%</div>
            <div class="label">模板使用率</div>
          </div>
        </div>
        <div style="margin-top: 20px;">
          <div style="margin-bottom: 8px;">模板使用百分比</div>
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${data.summary.templateUsage}%; background: #7b1fa2;"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Module Breakdown -->
    ${this.renderModuleBreakdown(data.byModule)}

    <!-- Examples -->
    ${this.renderExamples(data.examples)}

    <!-- Detailed Results -->
    <div class="card">
      <div class="card-header">详细结果</div>
      <div class="card-body">
        ${this.renderDetailedResults(data.details)}
      </div>
    </div>

    <!-- Input Files -->
    <div class="card">
      <div class="card-header">处理的文件</div>
      <div class="card-body">
        <ul style="padding-left: 20px;">
          ${data.metadata.files.map(f => `<li>${f}</li>`).join('')}
        </ul>
      </div>
    </div>
  </div>

  <script>
    // Collapsible functionality
    document.querySelectorAll('.collapsible').forEach(el => {
      el.addEventListener('click', () => {
        const target = el.dataset.target;
        const content = document.getElementById(target);
        if (content) {
          content.classList.toggle('hidden');
          el.classList.toggle('collapsed');
        }
      });
    });
  </script>
</body>
</html>`;
  }

  /**
   * Render module breakdown section
   */
  private renderModuleBreakdown(modules: Record<string, any>): string {
    const moduleEntries = Object.entries(modules);
    if (moduleEntries.length === 0) {
      return '';
    }

    return `<!-- Module Breakdown -->
    <div class="card">
      <div class="card-header">按模块统计</div>
      <div class="card-body">
        ${moduleEntries.map(([name, data]) => `
          <div class="module-card">
            <h4>${name} (冗余度: ${data.redundancyPercentage}%)</h4>
            <div class="progress-bar">
              <div class="progress-fill" style="width: ${data.redundancyPercentage}%; background: ${data.redundancyPercentage > 40 ? '#d32f2f' : data.redundancyPercentage > 20 ? '#f57c00' : '#2e7d32'};"></div>
            </div>
            <div style="font-size: 12px; color: #666; margin-top: 5px;">
              ${data.redundantCharCount} / ${data.charCount} 字符
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
  }

  /**
   * Render examples section
   */
  private renderExamples(examples: HtmlReportData['examples']): string {
    if (examples.length === 0) {
      return `<div class="card">
        <div class="card-header">样例</div>
        <div class="card-body">
          <div class="empty-state">未发现明显冗余模式</div>
        </div>
      </div>`;
    }

    return `<div class="card">
      <div class="card-header">典型样例</div>
      <div class="card-body">
        ${examples.map((ex, idx) => `
          <div class="example-box">
            <span class="badge badge-${idx % 3 === 0 ? 'exact' : idx % 3 === 1 ? 'near' : 'template'}">
              ${ex.type}
            </span>
            <div class="original">
              ${this.escapeHtml(ex.original)}
            </div>
            <div class="suggestion">
              建议: ${ex.suggestion}
            </div>
            <div style="font-size: 12px; color: #666; margin-top: 8px;">
              位置: ${ex.location}
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
  }

  /**
   * Render detailed results section
   */
  private renderDetailedResults(details: HtmlReportData['details']): string {
    const html: string[] = [];

    // Exact duplicates
    if (details.exact.length > 0) {
      html.push(`
        <div>
          <h4 style="margin-bottom: 15px;">完全重复段落 (${details.exact.length} 处)</h4>
          <table class="table">
            <thead>
              <tr>
                <th>来源</th>
                <th>目标</th>
                <th>重叠率</th>
                <th>位置</th>
              </tr>
            </thead>
            <tbody>
              ${details.exact.slice(0, 10).map(d => `
                <tr>
                  <td>${this.escapeHtml(d.source.segment?.substring(0, 50) || '')}</td>
                  <td>${this.escapeHtml(d.target.segment?.substring(0, 50) || '')}</td>
                  <td>${(d.overlapRatio * 100).toFixed(1)}%</td>
                  <td>${d.source.position}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
      `);
    }

    // Near duplicates
    if (details.near.length > 0) {
      html.push(`
        <div>
          <h4 style="margin-bottom: 15px;">近似重复段落 (${details.near.length} 处)</h4>
          <table class="table">
            <thead>
              <tr>
                <th>来源</th>
                <th>目标</th>
                <th>置信度</th>
                <th>编辑距离</th>
                <th>位置</th>
              </tr>
            </thead>
            <tbody>
              ${details.near.slice(0, 10).map(d => `
                <tr>
                  <td>${this.escapeHtml(d.source.segment?.substring(0, 50) || '')}</td>
                  <td>${this.escapeHtml(d.target.segment?.substring(0, 50) || '')}</td>
                  <td>${(d.confidence * 100).toFixed(1)}%</td>
                  <td>${d.editDistance}</td>
                  <td>${d.source.position}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
      `);
    }

    // Template usage
    if (details.template.templateMatches.length > 0) {
      html.push(`
        <div>
          <h4 style="margin-bottom: 15px;">模板化内容 (${details.template.templateMatches.length} 处)</h4>
          <table class="table">
            <thead>
              <tr>
                <th>模板名称</th>
                <th>匹配文本</th>
                <th>覆盖率</th>
                <th>位置</th>
              </tr>
            </thead>
            <tbody>
              ${details.template.templateMatches.slice(0, 10).map(d => `
                <tr>
                  <td>${this.escapeHtml(d.templateName)}</td>
                  <td>${this.escapeHtml(d.matchedText)}</td>
                  <td>${(d.coverageRatio * 100).toFixed(1)}%</td>
                  <td>${d.position}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `);
    }

    return html.join('\n') || '<div class="empty-state">未发现重复内容</div>';
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

/**
 * Factory function to create HTML reporter
 */
export function createHtmlReporter(options: HtmlReporterOptions = {}): HtmlReporter {
  return new HtmlReporter(options);
}

/**
 * Generate HTML report (convenience function)
 */
export function generateHtmlReport(
  redundancyResults: RedundancyResult[],
  inputFiles: string[],
  options: HtmlReporterOptions = {}
): string {
  const reporter = createHtmlReporter(options);
  return reporter.generateReport(redundancyResults, inputFiles);
}

export default HtmlReporter;
