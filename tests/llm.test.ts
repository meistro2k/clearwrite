import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLlmConfigured, rewriteWithLlm } from '../src/shared/llm';
import type { LlmConfig } from '../src/shared/types';

describe('BYOK LLM router', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates provider configuration requirements', () => {
    expect(
      isLlmConfigured({ provider: 'none', apiKey: 'sk-123', model: 'gpt-4o-mini', baseUrl: '' })
    ).toBe(false);
    expect(
      isLlmConfigured({ provider: 'openai', apiKey: '', model: 'gpt-4o-mini', baseUrl: '' })
    ).toBe(false);
    expect(
      isLlmConfigured({ provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini', baseUrl: '' })
    ).toBe(true);
    expect(
      isLlmConfigured({
        provider: 'custom',
        apiKey: '',
        model: 'llama3.2',
        baseUrl: 'http://localhost:11434/v1',
      })
    ).toBe(true);
  });

  it('calls OpenAI chat completions and parses JSON output', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  rewrittenText: 'This is a clean sentence.',
                  explanation: 'Fixed verb agreement and spelling.',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const cfg: LlmConfig = {
      provider: 'openai',
      apiKey: 'sk-demo',
      model: 'gpt-4o-mini',
      baseUrl: '',
    };

    const res = await rewriteWithLlm(cfg, {
      text: 'This are a clean sentance.',
      tone: 'fix',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.rewrittenText).toBe('This is a clean sentence.');
    expect(res.explanation).toBe('Fixed verb agreement and spelling.');
    expect(res.provider).toBe('openai');
  });

  it('calls Gemini generateContent and handles fenced JSON output', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '```json\n{"rewrittenText":"Please see the updated report.","explanation":"Made tone more formal."}\n```',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await rewriteWithLlm(
      {
        provider: 'gemini',
        apiKey: 'AIza-demo',
        model: 'gemini-2.5-flash',
        baseUrl: '',
      },
      { text: 'hey check out the new report', tone: 'formal' }
    );

    expect(res.rewrittenText).toBe('Please see the updated report.');
    expect(res.provider).toBe('gemini');
  });

  it('calls Anthropic messages API with direct-browser header', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [
            {
              type: 'text',
              text: '{"rewrittenText":"Cut redundant words.","explanation":"Shortened phrasing."}',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await rewriteWithLlm(
      {
        provider: 'anthropic',
        apiKey: 'sk-ant-demo',
        model: 'claude-haiku-4-5',
        baseUrl: '',
      },
      { text: 'In order to basically cut redundant words out', tone: 'concise' }
    );

    expect(res.rewrittenText).toBe('Cut redundant words.');
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Record<string, string>)['anthropic-dangerous-direct-browser-access']).toBe(
      'true'
    );
  });
});
