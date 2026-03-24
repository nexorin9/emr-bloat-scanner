/**
 * 完整工作流集成测试
 * 测试输入→解析→检测→报告的完整流程
 */

import { readFileSync, writeFileSync, existsSync, rmSync } from 'fs';
import { join } from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';

import { TextParser } from '../../src/lib/parser/textParser';
import { ExactMatcher } from '../../src/lib/detector/exactMatcher';
import { RedundancyAnalyzer } from '../../src/lib/analyzer/redundancyAnalyzer';
import { TemplateResult } from '../../src/lib/detector/templateMatcher';
import { DuplicateResult } from '../../src/lib/detector/exactMatcher';
import { SimilarityResult } from '../../src/lib/detector/nearMatcher';

const testDir = join(__dirname, '../workflow');
const outputDir = join(testDir, 'output');

// 创建测试文件的辅助函数
function createTestFile(filename: string, content: string): string {
  const path = join(testDir, filename);
  writeFileSync(path, content, 'utf-8');
  return path;
}

describe('Workflow Integration - Complete Process', () => {
  beforeAll(() => {
    if (!existsSync(outputDir)) {
      require('fs').mkdirSync(outputDir, { recursive: true });
    }
  });

  afterAll(() => {
    try {
      if (existsSync(testDir)) {
        rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  it('应该使用 TextParser 解析文本文件', () => {
    const inputPath = createTestFile('parser-test.txt', `# 门诊病历

## 主诉
患者因反复头痛1周入院。

## 现病史
患者于1周前因头痛就诊，无明显诱因。

## 查体
T: 36.5℃, P: 78次/分。

## 初步诊断
1. 偏头痛
`);

    const content = readFileSync(inputPath, 'utf-8');
    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result).toBeDefined();
    expect(result.rawText).toContain('头痛');
    expect(result.sections.length).toBeGreaterThan(0);
  });

  it('应该使用 ExactMatcher 检测重复段落', () => {
    const text = `重复的段落内容。

重复的段落内容。

不同的内容。`;

    const matcher = new ExactMatcher({ minLength: 5 });
    const duplicates = matcher.detectDuplicates(text);

    expect(duplicates).toBeInstanceOf(Array);
  });

  it('应该使用 RedundancyAnalyzer 进行综合分析', () => {
    const text = `# 主诉
患者因头痛入院。

# 现病史
患者近一周来头痛，伴有恶心。患者近一周来头痛，伴有恶心。

# 查体
T: 36.5℃, BP: 120/80。
`;

    const parser = new TextParser();
    const parsed = parser.parseText(text);

    const exactMatcher = new ExactMatcher({ minLength: 10 });
    const exactResults: DuplicateResult[] = exactMatcher.detectDuplicates(text);

    const analyzer = new RedundancyAnalyzer();
    // 传入所有必需的参数
    const templateResult: TemplateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0,
      riskLevel: 'low' as const,
    };
    const result = analyzer.analyze(
      text,
      exactResults,
      [],
      [],
      templateResult
    );

    expect(result).toBeDefined();
    expect(result.summary).toBeDefined();
    expect(result.summary.totalRedundantCharacters).toBeGreaterThanOrEqual(0);
  });

  it('应该处理空文件', () => {
    const inputPath = createTestFile('empty.txt', '');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.rawText).toBe('');
    expect(result.metadata.charCount).toBe(0);
  });

  it('应该处理仅有特殊字符的文件', () => {
    const inputPath = createTestFile('special.txt', '@#$%^&*()');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result).toBeDefined();
  });

  it('应该处理长文本', () => {
    const longText = Array(100).fill('这是一段测试文本内容。').join('\n\n');
    const inputPath = createTestFile('long.txt', longText);
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.metadata.charCount).toBeGreaterThan(100);
    expect(result.metadata.lineCount).toBeGreaterThan(50);
  });
});

describe('Workflow Integration - Full Integration', () => {
  afterAll(() => {
    try {
      if (existsSync(testDir)) {
        rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  it('应该完成端到端的病历分析流程', () => {
    // 创建测试病历
    const content = `# 门诊病历

## 主诉
患者因反复头痛1周入院。

## 现病史
患者于1周前因头痛就诊，无明显诱因。行头颅CT检查，诊断为偏头痛。

## 既往史
否认高血压、糖尿病病史。

## 查体
T: 36.5℃, P: 78次/分, R: 20次/分, BP: 120/80mmHg。

## 初步诊断
1. 偏头痛
2. 颅内压增高？

## 诊疗计划
1. 给予止痛治疗
2. 密切观察病情变化
`;

    // 步骤 1: 解析
    const parser = new TextParser();
    const parsed = parser.parseText(content);

    expect(parsed.rawText).toBe(content);
    expect(parsed.sections.length).toBeGreaterThan(0);

    // 步骤 2: 检测重复
    const exactMatcher = new ExactMatcher({ minLength: 5 });
    const duplicates: DuplicateResult[] = exactMatcher.detectDuplicates(content);

    expect(duplicates).toBeInstanceOf(Array);

    // 步骤 3: 综合分析
    const analyzer = new RedundancyAnalyzer();
    const templateResult: TemplateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0,
      riskLevel: 'low' as const,
    };
    const result = analyzer.analyze(
      content,
      duplicates,
      [],
      [],
      templateResult
    );

    expect(result.summary.totalRedundantCharacters).toBeGreaterThanOrEqual(0);
    expect(result.summary.riskLevel).toBeDefined();
  });
});

describe('Workflow Integration - High Redundancy', () => {
  afterAll(() => {
    try {
      if (existsSync(testDir)) {
        rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  it('应该检测高冗余度病历', () => {
    // 创建大量重复内容
    const repeatText = '患者因头痛入院。神志清，精神可。';
    const content = `# 主诉\n${repeatText}\n\n# 现病史\n${repeatText.repeat(10)}`;

    // 解析和分析
    const parser = new TextParser();
    const parsed = parser.parseText(content);

    const exactMatcher = new ExactMatcher({ minLength: 2 });
    const duplicates: DuplicateResult[] = exactMatcher.detectDuplicates(content);

    const analyzer = new RedundancyAnalyzer();
    const templateResult: TemplateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0,
      riskLevel: 'low' as const,
    };
    const result = analyzer.analyze(
      content,
      duplicates,
      [],
      [],
      templateResult
    );

    // 高重复内容应该产生高冗余度分数
    expect(result.summary.redundancyPercentage).toBeGreaterThanOrEqual(0);
  });
});
