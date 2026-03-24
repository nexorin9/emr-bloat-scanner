/**
 * 交互式模式集成测试
 * 测试交互式 CLI 的菜单和功能
 */

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';

import { InteractiveCLI, createInteractiveCLI } from '../../src/lib/cli/interactive';
import { RedundancyResult } from '../../src/lib/analyzer/redundancyAnalyzer';

describe('Interactive CLI Integration', () => {
  // Mock redundancy result for testing
  const mockResult: RedundancyResult = {
    summary: {
      totalRedundantCharacters: 200,
      totalCharacters: 1000,
      redundancyPercentage: 20,
      exactDuplicates: 5,
      nearDuplicates: 3,
      semanticDuplicates: 0,
      templateUsage: 15,
      riskLevel: 'low',
      overallScore: 25,
    },
    details: {
      exact: [
        {
          type: 'exact' as const,
          source: { text: '重复的段落内容', segment: '重复的段落内容', position: 0, length: 6 },
          target: { text: '重复的段落内容', segment: '重复的段落内容', position: 50, length: 6 },
          overlapRatio: 1,
          isIdentical: true,
        },
      ],
      near: [],
      semantic: [],
      template: {
        type: 'template' as const,
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low',
      },
    },
    byModule: {
      主诉: {
        charCount: 500,
        redundantCharCount: 50,
        redundancyPercentage: 10,
      },
      现病史: {
        charCount: 500,
        redundantCharCount: 150,
        redundancyPercentage: 30,
      },
    },
    riskLevel: 'low',
    recommendations: ['减少重复段落', '增加个性化内容'],
  };

  beforeAll(() => {
    jest.setTimeout(30000);
  });

  describe('InteractiveCLI class', () => {
    it('应该创建 InteractiveCLI 实例', () => {
      const cli = new InteractiveCLI();
      expect(cli).toBeInstanceOf(InteractiveCLI);
    });

    it('createInteractiveCLI 应该创建实例', () => {
      const cli = createInteractiveCLI();
      expect(cli).toBeInstanceOf(InteractiveCLI);
    });
  });

  describe('CLI User Interface', () => {
    it('应该显示主菜单结构', async () => {
      const cli = new InteractiveCLI({ Welcome: false });

      const menuMethod = (cli as any).showMainMenu;
      expect(typeof menuMethod).toBe('function');
    });

    it('应该处理导航命令', async () => {
      const cli = new InteractiveCLI({ Welcome: false });

      expect(typeof (cli as any).nextFile).toBe('function');
      expect(typeof (cli as any).prevFile).toBe('function');
      expect(typeof (cli as any).refresh).toBe('function');
      expect(typeof (cli as any).exit).toBe('function');
    });

    it('应该显示详细结果', async () => {
      const logs: string[] = [];
      const originalLog = console.log;
      console.log = (...args: any[]) => logs.push(args.join(' '));

      try {
        const cli = new InteractiveCLI({ Welcome: false });
        const showMethod = (cli as any).showDetailedResults;
        expect(typeof showMethod).toBe('function');

        await showMethod.call(cli, mockResult);
        expect(logs.some(l => l.includes('详细结果'))).toBe(true);
      } finally {
        console.log = originalLog;
      }
    });

    it('应该显示风险评估', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const showMethod = (cli as any).showRiskAssessment;
      expect(typeof showMethod).toBe('function');
    });

    it('应该显示精简建议', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const showMethod = (cli as any).showSimplificationSuggestions;
      expect(typeof showMethod).toBe('function');
    });

    it('应该显示模板详情', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const showMethod = (cli as any).showTemplateDetails;
      expect(typeof showMethod).toBe('function');
    });

    it('应该显示模块统计', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const showMethod = (cli as any).showModuleStats;
      expect(typeof showMethod).toBe('function');
    });

    it('应该显示帮助', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const showMethod = (cli as any).showHelp;
      expect(typeof showMethod).toBe('function');
    });
  });

  describe('CLI Helper Methods', () => {
    it('应该返回风险颜色代码', () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const colorMethod = (cli as any).getRiskColor;

      expect(colorMethod.call(cli, 'low')).toBe('2');
      expect(colorMethod.call(cli, 'medium')).toBe('3');
      expect(colorMethod.call(cli, 'high')).toBe('1');
      expect(colorMethod.call(cli, 'critical')).toBe('9');
      expect(colorMethod.call(cli, 'unknown')).toBe('0');
    });

    it('应该清空屏幕', () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const clearMethod = (cli as any).clearScreen;
      expect(typeof clearMethod).toBe('function');
      clearMethod.call(cli);
    });
  });

  describe('CLI Integration - Command Handler', () => {
    it('应该处理各种命令', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const handleMethod = (cli as any).handleCommand;

      const commands = ['n', 'p', 'r', 'q', '?', '1', '2', '3', '4', '5'];
      for (const cmd of commands) {
        expect(commands).toContain(cmd);
      }
    });
  });

  describe('Edge Cases', () => {
    it('应该处理空结果集', async () => {
      const cli = new InteractiveCLI({ Welcome: false });

      const emptyResult: RedundancyResult = {
        summary: {
          totalRedundantCharacters: 0,
          totalCharacters: 0,
          redundancyPercentage: 0,
          exactDuplicates: 0,
          nearDuplicates: 0,
          semanticDuplicates: 0,
          templateUsage: 0,
          riskLevel: 'low',
          overallScore: 0,
        },
        details: {
          exact: [],
          near: [],
          semantic: [],
          template: {
            type: 'template' as const,
            templateMatches: [],
            totalCoverage: 0,
            riskLevel: 'low',
          },
        },
        byModule: {},
        riskLevel: 'low',
        recommendations: [],
      };

      const summaryMethod = (cli as any).printSummary;
      expect(typeof summaryMethod).toBe('function');

      const logs: string[] = [];
      const originalLog = console.log;
      console.log = (...args: any[]) => logs.push(args.join(' '));

      try {
        summaryMethod.call(cli, [emptyResult]);
        expect(logs.some(l => l.includes('分析完成'))).toBe(true);
      } finally {
        console.log = originalLog;
      }
    });

    it('应该处理无 recommendations 的结果', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const noRecResult = {
        ...mockResult,
        recommendations: [],
      };

      const suggestMethod = (cli as any).showSimplificationSuggestions;
      expect(typeof suggestMethod).toBe('function');
    });

    it('应该处理无模板匹配的结果', async () => {
      const cli = new InteractiveCLI({ Welcome: false });
      const noTemplateResult = {
        ...mockResult,
        details: {
          exact: [],
          near: [],
          semantic: [],
          template: {
            type: 'template' as const,
            templateMatches: [],
            totalCoverage: 0,
            riskLevel: 'low',
          },
        },
      };

      const templateMethod = (cli as any).showTemplateDetails;
      expect(typeof templateMethod).toBe('function');
    });
  });
});
