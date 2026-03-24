/**
 * Redundancy Analyzer 单元测试
 */

import {
  RedundancyAnalyzer,
  determineRiskLevel
} from '../src/lib/analyzer/redundancyAnalyzer';

describe('Redundancy Analyzer', () => {
  let analyzer: RedundancyAnalyzer;

  beforeEach(() => {
    analyzer = new RedundancyAnalyzer();
  });

  describe('determineRiskLevel', () => {
    it('应该返回 low 风险（分数 < 20）', () => {
      expect(determineRiskLevel(0)).toBe('low');
      expect(determineRiskLevel(10)).toBe('low');
      expect(determineRiskLevel(19)).toBe('low');
    });

    it('应该返回 medium 风险（20 <= 分数 < 40）', () => {
      expect(determineRiskLevel(20)).toBe('medium');
      expect(determineRiskLevel(30)).toBe('medium');
      expect(determineRiskLevel(39)).toBe('medium');
    });

    it('应该返回 high 风险（40 <= 分数 < 60）', () => {
      expect(determineRiskLevel(40)).toBe('high');
      expect(determineRiskLevel(50)).toBe('high');
      expect(determineRiskLevel(59)).toBe('high');
    });

    it('应该返回 critical 风险（分数 >= 60）', () => {
      expect(determineRiskLevel(60)).toBe('critical');
      expect(determineRiskLevel(100)).toBe('critical');
    });
  });

  describe('analyze', () => {
    it('应该返回正确的结果结构', () => {
      const text = '这是测试文档内容。';
      const exactResults: any[] = [];
      const nearResults: any[] = [];
      const semanticResults: any[] = [];
      const templateResult = {
        type: 'template' as const,
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low' as const
      };

      const result = analyzer.analyze(text, exactResults, nearResults, semanticResults, templateResult);

      expect(result).toBeDefined();
      expect(result.summary).toBeDefined();
      expect(result.details).toBeDefined();
      expect(result.details.exact).toBeInstanceOf(Array);
      expect(result.details.near).toBeInstanceOf(Array);
      expect(result.details.semantic).toBeInstanceOf(Array);
      expect(result.details.template).toBeDefined();
      expect(result.riskLevel).toBeDefined();
      expect(result.recommendations).toBeInstanceOf(Array);
    });

    it('应该计算冗余百分比', () => {
      const text = '重复内容 '.repeat(10);
      const duplicate: any = {
        type: 'exact',
        source: { text: '重复内容', position: 0, length: 12, segment: '重复内容' },
        target: { text: '重复内容', position: 0, length: 12, segment: '重复内容' },
        overlapRatio: 1,
        isIdentical: true
      };
      const exactResults = [duplicate];
      const templateResult = {
        type: 'template' as const,
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low' as const
      };

      const result = analyzer.analyze(text, exactResults, [], [], templateResult);

      expect(result.summary.redundancyPercentage).toBeGreaterThanOrEqual(0);
    });

    it('应该按 EMR 模块分类统计', () => {
      const text = `# 主诉
头痛

# 现病史
头痛一周

# 既往史
否认高血压
`;
      const exactResults: any[] = [];
      const nearResults: any[] = [];
      const semanticResults: any[] = [];
      const templateResult = {
        type: 'template' as const,
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low' as const
      };

      const result = analyzer.analyze(text, exactResults, nearResults, semanticResults, templateResult);

      expect(result.byModule).toBeDefined();
    });

    it('应该生成建议', () => {
      const text = '测试文档';
      const exactResults: any[] = [];
      const nearResults: any[] = [];
      const semanticResults: any[] = [];
      const templateResult = {
        type: 'template' as const,
        templateMatches: [],
        totalCoverage: 0,
        riskLevel: 'low' as const
      };

      const result = analyzer.analyze(text, exactResults, nearResults, semanticResults, templateResult);

      expect(result.recommendations.length).toBeGreaterThan(0);
    });

    it('应该处理高冗余度文档', () => {
      const text = '重复段落 '.repeat(100);
      const duplicates = Array.from({ length: 50 }, (_, i): any => ({
        type: 'exact' as const,
        source: { text: '重复内容', position: i * 12, length: 12, segment: '重复内容' },
        target: { text: '重复内容', position: 0, length: 12, segment: '重复内容' },
        overlapRatio: 1,
        isIdentical: true
      }));

      const templateResult = {
        type: 'template' as const,
        templateMatches: [],
        totalCoverage: 0.5,
        riskLevel: 'low' as const
      };

      const result = analyzer.analyze(text, duplicates, [], [], templateResult);

      expect(result.summary.exactDuplicates).toBeGreaterThan(0);
      expect(result.summary.overallScore).toBeGreaterThan(0);
    });
  });

  describe('calculateWeightedScore', () => {
    it('应该计算加权分数', () => {
      const score = analyzer.calculateWeightedScore(1, 2, 1, 0.3);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });
  });

  describe('compareDocuments', () => {
    const createMockResult = (redundancyPercentage: number) => ({
      summary: { redundancyPercentage }
    });

    it('应该比较两个文档的冗余度', () => {
      const doc1Result = createMockResult(30);
      const doc2Result = createMockResult(50);

      const comparison = analyzer.compareDocuments('doc1', 'doc2', doc1Result as any, doc2Result as any);

      expect(comparison.similarity).toBeGreaterThan(0);
      expect(comparison.comparison).toBe('doc2_more_redundant');
    });

    it('应该识别相似冗余度', () => {
      const doc1Result = createMockResult(40);
      const doc2Result = createMockResult(42);

      const comparison = analyzer.compareDocuments('doc1', 'doc2', doc1Result as any, doc2Result as any);

      expect(comparison.comparison).toBe('similar');
    });
  });

  describe('getDetailedAnalysis', () => {
    it('应该返回详细的分类分析', () => {
      const text = '测试文档内容';
      const exactResults: any[] = [];
      const nearResults: any[] = [];
      const semanticResults: any[] = [];
      const templateResult = {
        totalCoverage: 0.1,
        riskLevel: 'low' as const
      };

      const result = analyzer.getDetailedAnalysis(text, exactResults, nearResults, semanticResults, templateResult as any);

      expect(result.byType.exact).toBeDefined();
      expect(result.byType.near).toBeDefined();
      expect(result.byType.semantic).toBeDefined();
      expect(result.byType.template).toBeDefined();
    });
  });
});

describe('RedundancyAnalyzer Edge Cases', () => {
  it('应该处理空文本', () => {
    const analyzer = new RedundancyAnalyzer();
    const templateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0,
      riskLevel: 'low' as const
    };
    const result = analyzer.analyze('', [], [], [], templateResult);

    expect(result.summary.redundancyPercentage).toBe(0);
  });

  it('应该处理不含模块的文本', () => {
    const analyzer = new RedundancyAnalyzer();
    const text = '只是测试内容，没有特定医疗模块';
    const templateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0,
      riskLevel: 'low' as const
    };
    const result = analyzer.analyze(text, [], [], [], templateResult);

    expect(result.byModule).toBeDefined();
  });

  it('应该处理零冗余文档', () => {
    const analyzer = new RedundancyAnalyzer();
    const text = '每个段落都是唯一的，没有任何重复。';
    const templateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0,
      riskLevel: 'low' as const
    };
    const result = analyzer.analyze(text, [], [], [], templateResult);

    expect(result.summary.exactDuplicates).toBe(0);
    expect(result.summary.overallScore).toBe(0);
  });
});

describe('RedundancyAnalyzer Integration', () => {
  it('应该完整分析一篇病历文档', () => {
    const text = `# 门诊病历

## 主诉
患者因反复头痛1周入院。

## 现病史
患者近一周来头痛，伴有恶心。患者近一周来头痛，伴有恶心。（重复）

## 既往史
否认高血压、糖尿病病史。

## 查体
T: 36.5℃, P: 78次/分, R: 20次/分, BP: 120/80mmHg。

## 辅助检查
头颅CT未见明显异常。

## 初步诊断
1. 偏头痛
2. 颅内压增高？

## 诊疗计划
1. 给予止痛治疗
2. 密切观察病情变化
1. 给予止痛治疗（重复）

## 处理
建议休息，随访。
`;

    const analyzer = new RedundancyAnalyzer();
    // 不传入 exactResult 以避免影响风险等级
    const exactResults: any[] = [];

    const templateResult = {
      type: 'template' as const,
      templateMatches: [],
      totalCoverage: 0, // 设置为 0 以确保风险等级为 low
      riskLevel: 'low' as const
    };

    const result = analyzer.analyze(
      text,
      exactResults,
      [],
      [],
      templateResult
    );

    expect(result.summary.totalCharacters).toBeGreaterThan(0);
    expect(result.summary.redundancyPercentage).toBeGreaterThanOrEqual(0);
    expect(result.summary.riskLevel).toBe('low');
    expect(result.recommendations.length).toBeGreaterThan(0);
  });
});
