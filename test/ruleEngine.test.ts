/**
 * Rule Engine 单元测试
 */

import { RuleEngine, createRuleEngine, loadDefaultRules } from '../src/lib/rules/ruleEngine';

describe('Rule Engine', () => {
  let engine: RuleEngine;

  beforeEach(() => {
    engine = new RuleEngine();
  });

  describe('loadRules', () => {
    it('应该加载规则数组', () => {
      const rules = [
        {
          id: 'test_rule',
          name: '测试规则',
          type: 'exact_duplicate' as const,
          threshold: 100,
          minLength: 50,
          action: 'alert' as const,
          enabled: true,
        },
      ];

      engine.loadRules(rules);
      const loadedRule = engine.getRule('test_rule');
      expect(loadedRule).toBeDefined();
      expect(loadedRule?.name).toBe('测试规则');
    });

    it('应该保留默认规则', () => {
      const originalCount = engine.getAllRules().length;
      expect(originalCount).toBeGreaterThan(0);
    });
  });

  describe('getEnabledRules', () => {
    it('应该返回已启用的规则', () => {
      const enabledRules = engine.getEnabledRules();
      expect(enabledRules.length).toBeGreaterThan(0);
      enabledRules.forEach(rule => {
        expect(rule.enabled).toBe(true);
      });
    });
  });

  describe('enableRule/disableRule', () => {
    it('应该能够启用规则', () => {
      engine.disableRule('exact_paragraph');
      const enabled = engine.enableRule('exact_paragraph');
      expect(enabled).toBe(true);
      const rule = engine.getRule('exact_paragraph');
      expect(rule?.enabled).toBe(true);
    });

    it('应该能够禁用规则', () => {
      const disabled = engine.disableRule('exact_paragraph');
      expect(disabled).toBe(true);
      const rule = engine.getRule('exact_paragraph');
      expect(rule?.enabled).toBe(false);
    });

    it('应该对不存在的规则返回 false', () => {
      const enabled = engine.enableRule('nonexistent_rule');
      const disabled = engine.disableRule('nonexistent_rule');
      expect(enabled).toBe(false);
      expect(disabled).toBe(false);
    });
  });

  describe('removeRule', () => {
    it('应该能够删除规则', () => {
      const removed = engine.removeRule('exact_paragraph');
      expect(removed).toBe(true);
      const rule = engine.getRule('exact_paragraph');
      expect(rule).toBeUndefined();
    });

    it('应该对不存在的规则返回 false', () => {
      const removed = engine.removeRule('nonexistent_rule');
      expect(removed).toBe(false);
    });
  });

  describe('addRule', () => {
    it('应该添加新规则', () => {
      const newRule = {
        id: 'custom_rule',
        name: '自定义规则',
        type: 'custom' as const,
        threshold: 80,
        minLength: 20,
        action: 'alert' as const,
        enabled: true,
      };

      engine.addRule(newRule);
      const rule = engine.getRule('custom_rule');
      expect(rule).toBeDefined();
      expect(rule?.name).toBe('自定义规则');
    });

    it('应该更新现有规则', () => {
      const existingRule = engine.getRule('exact_paragraph');
      expect(existingRule).toBeDefined();

      engine.addRule({
        ...(existingRule as any),
        name: '更新后的规则',
      });

      const rule = engine.getRule('exact_paragraph');
      expect(rule?.name).toBe('更新后的规则');
    });
  });

  describe('validateRule', () => {
    it('应该验证有效规则', () => {
      const validRule = {
        id: 'test',
        name: '测试',
        type: 'exact_duplicate' as const,
        threshold: 80,
        minLength: 10,
        action: 'alert' as const,
        enabled: true,
      };

      const result = engine.validateRule(validRule as any);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeUndefined();
    });

    it('应该拒绝缺少 ID 的规则', () => {
      const invalidRule = {
        name: '测试',
        type: 'exact_duplicate' as const,
        threshold: 80,
        action: 'alert' as const,
      };

      const result = engine.validateRule(invalidRule as any);
      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });
  });

  describe('executeAllRules', () => {
    it('应该执行所有启用的规则', () => {
      const text = '测试文本';
      const results = engine.executeAllRules(text, [], []);

      // executeAllRules 只返回检测到问题或启用日志的规则结果
      expect(results).toBeInstanceOf(Array);
      results.forEach(result => {
        expect(result).toHaveProperty('ruleId');
        expect(result).toHaveProperty('detected');
      });
    });
  });

  describe('executeWithSummary', () => {
    it('应该返回执行摘要', () => {
      const text = '测试文本';
      const result = engine.executeWithSummary(text, [], []);

      expect(result.summary).toBeDefined();
      expect(result.summary.totalRules).toBeGreaterThan(0);
      expect(result.summary.enabledRules).toBeGreaterThan(0);
      expect(result.ruleResults).toBeInstanceOf(Array);
    });
  });
});

describe('Rule Engine Factory Functions', () => {
  it('createRuleEngine 应该创建实例', () => {
    const engine = createRuleEngine();
    expect(engine).toBeDefined();
  });

  it('loadDefaultRules 应该加载默认规则', () => {
    const engine = loadDefaultRules();
    const rules = engine.getAllRules();
    expect(rules.length).toBeGreaterThan(0);
  });
});

describe('Rule Engine Edge Cases', () => {
  it('应该处理空规则列表', () => {
    const engine = createRuleEngine();
    engine.loadRules([]);
    const enabledRules = engine.getEnabledRules();
    expect(enabledRules.length).toBeGreaterThan(0);
  });

  it('应该处理阈值为 0 和 100', () => {
    const engine = createRuleEngine();
    const rule1 = {
      id: 'test_0',
      name: '测试0',
      type: 'exact_duplicate' as const,
      threshold: 0,
      minLength: 10,
      action: 'alert' as const,
      enabled: true,
    };
    engine.addRule(rule1);

    const rule2 = {
      id: 'test_100',
      name: '测试100',
      type: 'exact_duplicate' as const,
      threshold: 100,
      minLength: 10,
      action: 'alert' as const,
      enabled: true,
    };
    engine.addRule(rule2);

    expect(engine.getRule('test_0')?.threshold).toBe(0);
    expect(engine.getRule('test_100')?.threshold).toBe(100);
  });

  it('应该处理大量规则', () => {
    const engine = createRuleEngine();
    const rules = Array.from({ length: 20 }, (_, i) => ({
      id: `rule_${i}`,
      name: `规则 ${i}`,
      type: 'exact_duplicate' as const,
      threshold: 80,
      minLength: 10,
      action: 'alert' as const,
      enabled: true,
    }));

    engine.loadRules(rules);
    expect(engine.getAllRules().length).toBeGreaterThanOrEqual(20);
  });
});

describe('Rule Engine Integration', () => {
  it('应该完整执行规则流程', () => {
    const text = `# 主诉
患者因头痛入院。

# 现病史
患者头痛一周。患者头痛一周。（重复）

# 查体
T: 36.5, BP: 120/80。
`;

    const engine = new RuleEngine();
    const exactResults: any[] = [
      {
        type: 'exact' as const,
        source: { text: '患者头痛一周。', position: 25, length: 12 },
        target: { text: '患者头痛一周。', position: 42, length: 12 },
        overlapRatio: 1,
        isIdentical: true,
      },
    ];

    const nearResults: any[] = [];

    const results = engine.executeAllRules(text, exactResults, nearResults);

    const exactRuleResult = results.find(r => r.ruleId === 'exact_paragraph');
    expect(exactRuleResult).toBeDefined();
    expect(exactRuleResult?.detected).toBe(true);
  });
});
