import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';

export type AiAssistantMode = 'chat' | 'explain' | 'debug' | 'breakdown' | 'ci_diagnose';

export interface AiStreamInput {
  model: string;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  prompt: string;
}

export interface AiProvider {
  isConfigured(): boolean;
  streamGenerate(input: AiStreamInput): AsyncIterable<string>;
}

class GeminiSdkProvider implements AiProvider {
  isConfigured(): boolean {
    return env.GEMINI_API_KEY.trim().length > 0;
  }

  async *streamGenerate(input: AiStreamInput): AsyncIterable<string> {
    if (!this.isConfigured()) {
      throw new AppError(
        'Gemini AI is not configured on the server. Set GEMINI_API_KEY in .env to enable live AI responses.',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    const client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const contents = [
      ...input.history.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      })),
      {
        role: 'user',
        parts: [{ text: input.prompt }],
      },
    ];

    const stream = await client.models.generateContentStream({
      model: input.model,
      contents,
      config: {
        systemInstruction: input.systemInstruction,
        temperature: 0.3,
      },
    });

    for await (const chunk of stream) {
      const text = chunk.text;
      if (text) {
        yield text;
      }
    }
  }
}

const defaultProvider = new GeminiSdkProvider();
let overrideProvider: AiProvider | null = null;

export function setAiProviderForTesting(provider: AiProvider | null): void {
  overrideProvider = provider;
}

export function getAiProvider(): AiProvider {
  return overrideProvider ?? defaultProvider;
}

export function buildSystemInstruction(mode: AiAssistantMode, contextBlock: string): string {
  const modeGuidance: Record<AiAssistantMode, string> = {
    chat: 'Provide clear, actionable engineering guidance grounded in the provided project context.',
    explain: 'Explain the provided code snippet, architecture, or flow concisely with key edge cases.',
    debug: 'Analyze the bug report, reproduction details, and stack trace to identify probable root causes and concrete fixes.',
    breakdown: 'Break the feature or task into 3-7 crisp, testable engineering subtasks or checklist steps.',
    ci_diagnose: 'Analyze the CI/CD workflow failure excerpt and recommend exact diagnostic commands or fixes.',
  };

  return [
    'You are DevFlow, an AI engineering assistant embedded inside a software project management & DevOps platform.',
    modeGuidance[mode],
    'Keep answers practical, concise, and formatted in clean Markdown.',
    'Never fabricate observed test outputs or API keys.',
    contextBlock ? `\n--- ATTACHED READ-ONLY CONTEXT ---\n${contextBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}
