/**
 * LLM Assistant - LLM Call Encapsulation
 *
 * Provides a unified interface for LLM-based semantic analysis.
 * Falls back to mock mode when API key is not available or limits are reached.
 */

/**
 * LLM message interface
 */
export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * LLM response interface
 */
export interface LLMResponse {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * LLM assistant options
 */
export interface LLMAssistantOptions {
  model?: string; // LLM model name
  apiKey?: string; // API key (optional, uses mock if not provided)
  baseUrl?: string; // API base URL (optional, uses default OpenAI if not provided)
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string; // Default system prompt
  maxCalls?: number; // Maximum number of LLM calls allowed (0 = unlimited)
  costLimit?: number; // Maximum cost in USD (0 = unlimited)
}

/**
 * LLM usage statistics
 */
export interface LLMUsageStats {
  totalCalls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCost: number; // USD
  lastCallTime?: Date;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: LLMAssistantOptions = {
  model: 'gpt-4o-mini',
  maxTokens: 2000,
  temperature: 0.3,
  systemPrompt: 'You are a helpful assistant for medical text analysis.',
  maxCalls: 10,
  costLimit: 1.0,
};

/**
 * Cost estimation per 1K tokens (approximate, in USD)
 * Based on OpenAI GPT-4o-mini pricing (2024)
 */
const COST_PER_1K_PROMPT_TOKENS = 0.00015; // $0.15/1M tokens = $0.00015/1K
const COST_PER_1K_COMPLETION_TOKENS = 0.0006; // $0.60/1M tokens = $0.0006/1K

/**
 * Mock response generator for when API key is not available
 */
class MockLLMResponse implements LLMResponse {
  constructor(content: string, model: string = 'mock') {
    this.content = content;
    this.model = model;
    this.usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  }

  content: string;
  model: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}

/**
 * LLM Assistant class
 */
export class LLMAssistant {
  private options: LLMAssistantOptions;
  private isMock: boolean;
  private usageStats: LLMUsageStats;
  private callCount: number = 0;

  constructor(options: LLMAssistantOptions = {}) {
    // Merge with defaults
    this.options = { ...DEFAULT_OPTIONS, ...options };

    // Check if API key is provided (also check environment variable)
    const apiKeyFromEnv = process.env.BLOAT_LLM_API_KEY;
    const providedKey = this.options.apiKey || apiKeyFromEnv;
    this.isMock = !providedKey || providedKey === 'mock' || providedKey === '';

    // Initialize usage stats
    this.usageStats = {
      totalCalls: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCost: 0,
    };
  }

  /**
   * Check if LLM is available (has valid API key and within limits)
   */
  isAvailable(): boolean {
    if (this.isMock) return false;
    if (!this.checkLimits()) return false;
    return true;
  }

  /**
   * Check if we're within call and cost limits
   */
  private checkLimits(): boolean {
    const { maxCalls, costLimit } = this.options;

    // Check call limit
    if (maxCalls !== undefined && maxCalls > 0 && this.callCount >= maxCalls) {
      return false;
    }

    // Check cost limit
    if (costLimit !== undefined && costLimit > 0 && this.usageStats.estimatedCost >= costLimit) {
      return false;
    }

    return true;
  }

  /**
   * Get current usage statistics
   */
  getUsageStats(): LLMUsageStats {
    return { ...this.usageStats };
  }

  /**
   * Get remaining calls available
   */
  getRemainingCalls(): number {
    const { maxCalls } = this.options;
    if (maxCalls === undefined || maxCalls <= 0) return Infinity;
    return Math.max(0, maxCalls - this.callCount);
  }

  /**
   * Generate response from LLM
   */
  async generate(prompt: string, options?: Partial<LLMAssistantOptions>): Promise<string> {
    const mergedOptions = { ...this.options, ...options };

    if (this.isMock) {
      return this.generateMockResponse(prompt, mergedOptions);
    }

    // Check limits before making API call
    if (!this.checkLimits()) {
      console.warn(`LLM call limit reached (${this.callCount}/${this.options.maxCalls}). Falling back to mock mode.`);
      return this.generateMockResponse(prompt, mergedOptions);
    }

    // Real API call (requires API key)
    try {
      const response = await this.callAPI(prompt, mergedOptions);
      this.updateUsageStats(response);
      this.callCount++;
      return response.content;
    } catch (err: any) {
      console.error('LLM API call failed:', err.message);
      return this.generateMockResponse(prompt, mergedOptions);
    }
  }

  /**
   * Update usage statistics after a successful API call
   */
  private updateUsageStats(response: LLMResponse): void {
    if (response.usage) {
      this.usageStats.totalCalls++;
      this.usageStats.promptTokens += response.usage.promptTokens;
      this.usageStats.completionTokens += response.usage.completionTokens;
      this.usageStats.totalTokens += response.usage.totalTokens;
      this.usageStats.lastCallTime = new Date();

      // Estimate cost
      const promptCost = (response.usage.promptTokens / 1000) * COST_PER_1K_PROMPT_TOKENS;
      const completionCost = (response.usage.completionTokens / 1000) * COST_PER_1K_COMPLETION_TOKENS;
      this.usageStats.estimatedCost += promptCost + completionCost;
    }
  }

  /**
   * Call LLM API (OpenAI compatible)
   */
  private async callAPI(prompt: string, options: LLMAssistantOptions): Promise<LLMResponse> {
    const apiKey = options.apiKey || process.env.BLOAT_LLM_API_KEY;
    const baseUrl = options.baseUrl || process.env.BLOAT_LLM_BASE_URL || 'https://api.openai.com/v1';
    const model = options.model || process.env.BLOAT_LLM_MODEL || 'gpt-4o-mini';

    const url = `${baseUrl}/chat/completions`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'system', content: options.systemPrompt || 'You are a helpful assistant.' },
          { role: 'user', content: prompt },
        ],
        max_tokens: options.maxTokens,
        temperature: options.temperature,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API request failed: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    return {
      content: data.choices[0].message.content,
      model: data.model,
      usage: {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
        totalTokens: data.usage?.total_tokens || 0,
      },
    };
  }

  /**
   * Generate mock response for testing when API is unavailable
   */
  private generateMockResponse(prompt: string, options: LLMAssistantOptions): string {
    const lowerPrompt = prompt.toLowerCase();

    // Simple rule-based mock responses based on prompt content
    if (lowerPrompt.includes('相似') || lowerPrompt.includes('semantic')) {
      return JSON.stringify({
        isSemanticallySimilar: true,
        similarityScore: 0.85,
        reason: '两段文本在医学语义上高度相似，表达了相同的临床含义',
      });
    }

    if (lowerPrompt.includes('冗余') || lowerPrompt.includes('重复')) {
      return JSON.stringify({
        isRedundant: true,
        redundancyType: 'semantic',
        confidence: 0.8,
        explanation: '文本虽然措辞不同，但表达相同或非常相似的临床信息',
      });
    }

    if (lowerPrompt.includes('分析') || lowerPrompt.includes('判断')) {
      return JSON.stringify({
        analysis: '通过语义分析，两段文本表达了相似的临床含义',
        similarityScore: 0.82,
        confidence: 'high',
      });
    }

    // Default mock response
    return JSON.stringify({
      analysis: '语义分析已完成',
      similarityScore: 0.75,
      isRedundant: false,
      notes: '此为模拟响应，实际分析需要配置有效的 LLM API key',
    });
  }

  /**
   * Generate structured response from LLM
   */
  async generateStructured<T>(prompt: string, schema: T, options?: Partial<LLMAssistantOptions>): Promise<T> {
    const response = await this.generate(prompt, options);

    // Try to parse as JSON
    try {
      return JSON.parse(response) as T;
    } catch (err: any) {
      // Return schema default if parsing fails
      return schema;
    }
  }

  /**
   * Check API key validity (mock implementation)
   */
  async validateAPIKey(): Promise<boolean> {
    if (this.isMock) {
      return false;
    }

    // Real validation would make a test API call
    try {
      await this.callAPI('test', this.options);
      return true;
    } catch (err: any) {
      return false;
    }
  }
}

/**
 * Factory function to create LLM assistant
 */
export function createLLMAssistant(options: LLMAssistantOptions = {}): LLMAssistant {
  return new LLMAssistant(options);
}

/**
 * Get mockassistant instance (always uses mock mode)
 */
export function getMockLLM(): LLMAssistant {
  return createLLMAssistant({ apiKey: 'mock' });
}

/**
 * Check if LLM is available globally
 * Returns true if API key is configured and not in mock mode
 */
export function isLLMAvailable(): boolean {
  const apiKey = process.env.BLOAT_LLM_API_KEY;
  return !!apiKey && apiKey !== 'mock' && apiKey !== '';
}

/**
 * Get LLM availability status with details
 */
export interface LLMStatus {
  available: boolean;
  reason?: string;
  apiKeyConfigured: boolean;
  remainingCalls: number;
  estimatedCost: number;
  costLimit: number;
}

export function getLLMStatus(options?: LLMAssistantOptions): LLMStatus {
  const apiKeyConfigured = !!(process.env.BLOAT_LLM_API_KEY);
  const assistant = new LLMAssistant(options);
  const stats = assistant.getUsageStats();
  const remainingCalls = assistant.getRemainingCalls();
  const costLimit = options?.costLimit ?? DEFAULT_OPTIONS.costLimit ?? 1.0;

  let available = false;
  let reason: string | undefined;

  if (!apiKeyConfigured) {
    reason = 'API key not configured';
  } else if (remainingCalls <= 0) {
    reason = 'LLM call limit reached';
  } else if (stats.estimatedCost >= costLimit) {
    reason = 'Cost limit reached';
  } else {
    available = true;
  }

  return {
    available,
    reason,
    apiKeyConfigured,
    remainingCalls,
    estimatedCost: stats.estimatedCost,
    costLimit,
  };
}

export default LLMAssistant;
