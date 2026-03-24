/**
 * Interactive CLI - Interactive Command Line Interface for EMR Bloat Scanner
 *
 * Provides an interactive mode for step-by-step analysis and review
 * of redundant medical records.
 */

import * as readline from 'readline';
import { RedundancyResult } from '../analyzer/redundancyAnalyzer';
import { SimplificationResult } from '../llm/simplifier';
import { RiskAssessmentResult } from '../analyzer/riskAssessor';

/**
 * Interactive session state
 */
interface InteractiveState {
  currentFileIndex: number;
  currentResult?: RedundancyResult;
  files: string[];
  isRunning: boolean;
  logs: string[];
  operationLog: InteractiveOperation[];
}

/**
 * Operation log entry
 */
interface InteractiveOperation {
  timestamp: string;
  action: string;
  details: Record<string, any>;
}

/**
 * Interactive mode options
 */
export interface InteractiveOptions {
  Welcome?: boolean;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: InteractiveOptions = {
  Welcome: true,
};

/**
 * Interactive CLI class
 */
export class InteractiveCLI {
  private rl: readline.Interface;
  private state: InteractiveState;
  private options: InteractiveOptions;

  constructor(options: InteractiveOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    this.state = {
      currentFileIndex: 0,
      files: [],
      isRunning: false,
      logs: [],
      operationLog: [],
    };
  }

  /**
   * Start interactive session
   */
  async start(files: string[], results: RedundancyResult[]): Promise<void> {
    this.state.isRunning = true;
    this.log('开始交互式分析会话');

    if (this.options.Welcome) {
      this.printWelcome(files.length, results.length);
    }

    while (this.state.isRunning && this.state.currentFileIndex < results.length) {
      const currentResult = results[this.state.currentFileIndex];
      this.state.currentResult = currentResult;

      const command = await this.showMainMenu(currentResult, files[this.state.currentFileIndex]);

      await this.handleCommand(command, currentResult);
    }

    this.printSummary(results);
    this.log('交互式会话结束');

    // Save operation log
    this.saveOperationLog();
  }

  /**
   * Print welcome message
   */
  private printWelcome(fileCount: number, resultCount: number): void {
    this.clearScreen();
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║         病历冗余度扫描仪 - 交互式分析模式                 ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log('');
    console.log(`✓ 已加载 ${fileCount} 个文件，${resultCount} 个分析结果`);
    console.log('');
    console.log('使用快捷键：');
    console.log('  n / Enter      - 下一个文件');
    console.log('  p              - 上一个文件');
    console.log('  r              - 刷新当前结果');
    console.log('  y              - 确认当前操作');
    console.log('  q              - 退出');
    console.log('  ?              - 显示帮助');
    console.log('');
    console.log('按任意键开始...');
    this.rl.question('', () => this.clearScreen());
  }

  /**
   * Show main menu for current file
   */
  private async showMainMenu(result: RedundancyResult, filename: string): Promise<string> {
    this.clearScreen();

    console.log('═══════════════════════════════════════════════════════════');
    console.log(`当前文件: ${filename}`);
    console.log(`文件索引: ${this.state.currentFileIndex + 1} / ${this.state.currentResult ? (this.state.files.length > 0 ? this.state.files.length : '?') : '?'}`);
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    // Basic stats
    this.printStat('风险等级', result.summary.riskLevel, this.getRiskColor(result.summary.riskLevel));
    this.printStat('冗余度', `${result.summary.redundancyPercentage}%`);
    this.printStat('精确重复', result.summary.exactDuplicates.toString());
    this.printStat('近似重复', result.summary.nearDuplicates.toString());
    this.printStat('语义重复', result.summary.semanticDuplicates.toString());
    this.printStat('模板使用率', `${result.summary.templateUsage}%`);
    this.printStat('严重度分数', result.summary.overallScore.toString());

    console.log('');
    console.log('功能菜单：');
    console.log('  [1] 查看详细结果');
    console.log('  [2] 查看风险评估');
    console.log('  [3] 查看精简建议');
    console.log('  [4] 查看模板使用详情');
    console.log('  [5] 查看按模块统计');
    console.log('');
    console.log('导航：');
    console.log('  [n] 下一个文件');
    console.log('  [p] 上一个文件');
    console.log('  [q] 退出');
    console.log('  [?] 帮助');
    console.log('');

    return this.ask('请选择操作: ');
  }

  /**
   * Handle user command
   */
  private async handleCommand(command: string, result?: RedundancyResult): Promise<void> {
    const cmd = command.trim().toLowerCase();

    switch (cmd) {
      case 'n':
      case '':
        this.nextFile();
        break;
      case 'p':
        this.prevFile();
        break;
      case 'r':
        this.refresh();
        break;
      case 'q':
        this.exit();
        break;
      case '?':
        this.showHelp();
        break;
      case '1':
        if (result) await this.showDetailedResults(result);
        break;
      case '2':
        if (result) await this.showRiskAssessment(result);
        break;
      case '3':
        if (result) await this.showSimplificationSuggestions(result);
        break;
      case '4':
        if (result) await this.showTemplateDetails(result);
        break;
      case '5':
        if (result) await this.showModuleStats(result);
        break;
      default:
        console.log(`未知命令: ${command}`);
        console.log('按任意键返回...');
        this.rl.question('', () => this.showMainMenu(result || this.state.currentResult!, ''));
    }
  }

  /**
   * Show detailed results
   */
  private async showDetailedResults(result: RedundancyResult): Promise<void> {
    this.clearScreen();
    console.log('详细结果');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    // Exact duplicates
    if (result.details.exact.length > 0) {
      console.log(`精确重复 (${result.details.exact.length} 处):`);
      for (let i = 0; i < Math.min(5, result.details.exact.length); i++) {
        const d = result.details.exact[i];
        console.log(`  ${i + 1}. [${d.overlapRatio * 100}%] ${d.source.segment?.substring(0, 100)}...`);
        console.log(`     -> ${d.target.segment?.substring(0, 100)}...`);
      }
      if (result.details.exact.length > 5) {
        console.log(`  ... 还有 ${result.details.exact.length - 5} 处`);
      }
    } else {
      console.log('未发现精确重复');
    }
    console.log('');

    // Near duplicates
    if (result.details.near.length > 0) {
      console.log(`近似重复 (${result.details.near.length} 处):`);
      for (let i = 0; i < Math.min(5, result.details.near.length); i++) {
        const d = result.details.near[i];
        console.log(`  ${i + 1}. [${d.confidence * 100}%] ${d.source.segment?.substring(0, 100)}...`);
        console.log(`     编辑距离: ${d.editDistance}`);
      }
      if (result.details.near.length > 5) {
        console.log(`  ... 还有 ${result.details.near.length - 5} 处`);
      }
    } else {
      console.log('未发现近似重复');
    }
    console.log('');

    // Semantic duplicates
    if (result.details.semantic.length > 0) {
      console.log(`语义重复 (${result.details.semantic.length} 处):`);
      for (let i = 0; i < Math.min(5, result.details.semantic.length); i++) {
        const d = result.details.semantic[i];
        console.log(`  ${i + 1}. [${d.confidence * 100}%] ${d.source.segment?.substring(0, 100)}...`);
        console.log(`     ${d.semanticReason}`);
      }
      if (result.details.semantic.length > 5) {
        console.log(`  ... 还有 ${result.details.semantic.length - 5} 处`);
      }
    } else {
      console.log('未发现语义重复');
    }
    console.log('');

    console.log('按任意键返回...');
    this.log('查看详细结果');
    this.state.operationLog.push({
      timestamp: new Date().toISOString(),
      action: 'show_detailed_results',
      details: {
        exactCount: result.details.exact.length,
        nearCount: result.details.near.length,
        semanticCount: result.details.semantic.length,
      },
    });

    this.rl.question('', () => this.showMainMenu(result, ''));
  }

  /**
   * Show risk assessment
   */
  private async showRiskAssessment(result: RedundancyResult): Promise<void> {
    this.clearScreen();
    console.log('风险评估');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    // Risk level with color code
    const riskColor = this.getRiskColor(result.summary.riskLevel);
    console.log(`风险等级: ${result.summary.riskLevel} (严重度: ${result.summary.overallScore}/100)`);
    console.log('');

    // Risk factors (mock - would use actual RiskAssessmentResult if available)
    const riskFactors = this.getMockRiskFactors(result);
    if (riskFactors.length > 0) {
      console.log('风险因子:');
      riskFactors.forEach((f, i) => {
        console.log(`  ${i + 1}. [${f.severity}] ${f.description}`);
        console.log(`     ${f.recommendation}`);
      });
    } else {
      console.log('未发现明显风险因子');
    }
    console.log('');

    // Recommendations
    if (result.recommendations && result.recommendations.length > 0) {
      console.log('改进建议:');
      result.recommendations.forEach((rec, i) => {
        console.log(`  ${i + 1}. ${rec}`);
      });
    }
    console.log('');

    console.log('按任意键返回...');
    this.log('查看风险评估');

    this.rl.question('', () => this.showMainMenu(result, ''));
  }

  /**
   * Show simplification suggestions
   */
  private async showSimplificationSuggestions(result: RedundancyResult): Promise<void> {
    this.clearScreen();
    console.log('精简建议');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    if (result.recommendations && result.recommendations.length > 0) {
      console.log('总体建议:');
      result.recommendations.forEach((rec, i) => {
        console.log(`  ${i + 1}. ${rec}`);
      });
    } else {
      console.log('病历冗余度较低，建议保持现有记录习惯');
    }
    console.log('');

    // Module-specific recommendations
    if (Object.keys(result.byModule).length > 0) {
      console.log('按模块建议:');
      for (const [module, data] of Object.entries(result.byModule)) {
        if (data.redundancyPercentage > 30) {
          console.log(`  ${module}: 建议重点关注，冗余度 ${data.redundancyPercentage}%`);
        }
      }
    }
    console.log('');

    console.log('按任意键返回...');
    this.log('查看精简建议');

    this.rl.question('', () => this.showMainMenu(result, ''));
  }

  /**
   * Show template usage details
   */
  private async showTemplateDetails(result: RedundancyResult): Promise<void> {
    this.clearScreen();
    console.log('模板使用详情');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    if (result.details.template.templateMatches.length > 0) {
      console.log(`发现 ${result.details.template.templateMatches.length} 处模板使用`);
      console.log('');
      console.log('常用模板:');
      const templateCounts: Record<string, number> = {};
      for (const match of result.details.template.templateMatches) {
        const name = match.templateName.split('.')[0] || 'unknown';
        templateCounts[name] = (templateCounts[name] || 0) + 1;
      }
      for (const [name, count] of Object.entries(templateCounts)) {
        console.log(`  ${name}: ${count} 次`);
      }
      console.log('');
      console.log(`模板覆盖率: ${result.details.template.totalCoverage * 100}%`);
      console.log(`风险等级: ${result.details.template.riskLevel}`);
    } else {
      console.log('未发现模板使用');
    }
    console.log('');

    console.log('按任意键返回...');
    this.log('查看模板详情');

    this.rl.question('', () => this.showMainMenu(result, ''));
  }

  /**
   * Show module statistics
   */
  private async showModuleStats(result: RedundancyResult): Promise<void> {
    this.clearScreen();
    console.log('按模块统计');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    if (Object.keys(result.byModule).length > 0) {
      const sorted = Object.entries(result.byModule)
        .sort((a, b) => b[1].redundancyPercentage - a[1].redundancyPercentage);

      for (const [module, data] of sorted) {
        const barLength = Math.min(30, Math.round(data.redundancyPercentage / 3));
        const bar = '█'.repeat(barLength) + '░'.repeat(30 - barLength);
        console.log(`${module.padEnd(15, ' ')} ${bar} ${data.redundancyPercentage}%`);
        console.log(`                ${data.redundantCharCount} / ${data.charCount} 字符`);
      }
    } else {
      console.log('无模块统计信息');
    }
    console.log('');

    console.log('按任意键返回...');
    this.log('查看模块统计');

    this.rl.question('', () => this.showMainMenu(result, ''));
  }

  /**
   * Show help
   */
  private showHelp(): void {
    this.clearScreen();
    console.log('帮助 - 快捷键说明');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log('导航:');
    console.log('  n / Enter      - 下一个文件');
    console.log('  p              - 上一个文件');
    console.log('  r              - 刷新当前结果');
    console.log('  q              - 退出');
    console.log('');
    console.log('功能:');
    console.log('  [1] 查看详细结果');
    console.log('  [2] 查看风险评估');
    console.log('  [3] 查看精简建议');
    console.log('  [4] 查看模板使用详情');
    console.log('  [5] 查看按模块统计');
    console.log('');
    console.log('按任意键返回...');
    this.log('查看帮助');

    this.rl.question('', () => this.showMainMenu(this.state.currentResult!, ''));
  }

  /**
   * Print stat with optional color
   */
  private printStat(label: string, value: string, color?: string): void {
    const coloredValue = color ? `\x1b[38;5;${color}m${value}\x1b[0m` : value;
    console.log(`  ${label.padEnd(12, ' ')} ${coloredValue}`);
  }

  /**
   * Get color code for risk level
   */
  private getRiskColor(level: string): string {
    switch (level) {
      case 'low': return '2'; // green
      case 'medium': return '3'; // yellow
      case 'high': return '1'; // red
      case 'critical': return '9'; // bold red
      default: return '0';
    }
  }

  /**
   * Get mock risk factors (would use actual RiskAssessmentResult)
   */
  private getMockRiskFactors(result: RedundancyResult): { severity: string; description: string; recommendation: string }[] {
    const factors: { severity: string; description: string; recommendation: string }[] = [];

    if (result.summary.exactDuplicates > 5) {
      factors.push({
        severity: 'high',
        description: '存在多处完全重复段落',
        recommendation: '检查并合并重复的段落',
      });
    }

    if (result.summary.templateUsage > 40) {
      factors.push({
        severity: 'medium',
        description: '模板化内容占比过高',
        recommendation: '增加个性化内容，反映患者具体情况',
      });
    }

    return factors;
  }

  /**
   * Clear screen
   */
  private clearScreen(): void {
    // Multiple clear strategies for compatibility
    console.clear();
    process.stdout.write('\x1Bc');
  }

  /**
   * Ask question
   */
  private async ask(prompt: string): Promise<string> {
    return new Promise((resolve) => {
      this.rl.question(prompt, (answer) => {
        resolve(answer);
      });
    });
  }

  /**
   * Log message
   */
  private log(message: string): void {
    const timestamp = new Date().toISOString();
    this.state.logs.push(`${timestamp} - ${message}`);
  }

  /**
   * Save operation log
   */
  private saveOperationLog(): void {
    // Would save to file in real implementation
    // console.log('操作日志已保存');
  }

  /**
   * Show summary
   */
  private printSummary(results: RedundancyResult[]): void {
    this.clearScreen();
    console.log('═══════════════════════════════════════════════════════════');
    console.log('分析完成');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    let totalExact = 0;
    let totalNear = 0;
    let totalTemplate = 0;

    for (const result of results) {
      totalExact += result.summary.exactDuplicates;
      totalNear += result.summary.nearDuplicates;
      totalTemplate += result.summary.templateUsage;
    }

    console.log(`处理文件数: ${results.length}`);
    console.log(`总精确重复: ${totalExact}`);
    console.log(`总近似重复: ${totalNear}`);
    console.log(`平均模板使用率: ${results.length > 0 ? Math.round(totalTemplate / results.length) : 0}%`);
    console.log('');

    console.log('感谢使用病历冗余度扫描仪');
    console.log('');
  }

  /**
   * Next file
   */
  private nextFile(): void {
    if (this.state.currentFileIndex < this.state.files.length - 1) {
      this.state.currentFileIndex++;
      this.log(`跳转到下一个文件: ${this.state.currentFileIndex}`);
      this.showMainMenu(this.state.currentResult!, '');
    }
  }

  /**
   * Previous file
   */
  private prevFile(): void {
    if (this.state.currentFileIndex > 0) {
      this.state.currentFileIndex--;
      this.log(`跳转到上一个文件: ${this.state.currentFileIndex}`);
      this.showMainMenu(this.state.currentResult!, '');
    }
  }

  /**
   * Refresh current display
   */
  private refresh(): void {
    this.log('刷新当前显示');
    this.showMainMenu(this.state.currentResult!, '');
  }

  /**
   * Exit interactive mode
   */
  private exit(): void {
    this.state.isRunning = false;
    this.log('退出交互式模式');
    this.rl.close();
  }
}

/**
 * Factory function to create interactive CLI
 */
export function createInteractiveCLI(options: InteractiveOptions = {}): InteractiveCLI {
  return new InteractiveCLI(options);
}

/**
 * Run interactive session (convenience function)
 */
export async function runInteractiveSession(
  files: string[],
  results: RedundancyResult[],
  options: InteractiveOptions = {}
): Promise<void> {
  const cli = createInteractiveCLI(options);
  await cli.start(files, results);
}

export default InteractiveCLI;
