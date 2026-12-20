import {
  DEFAULT_CUSTOM_BASE_URL,
  DEFAULT_LLM_MODELS,
  type LlmConfig,
  type RewriteRequest,
  type RewriteResult,
  type RewriteTone,
} from './types';

const TONE_INSTRUCTIONS: Record<RewriteTone, string> = {
  fix: 'Fix all grammar, spelling, punctuation, and awkward phrasing while preserving the original meaning and voice.',
  clearer: 'Rewrite to maximize clarity, flow, and readability while preserving the original meaning.',
  concise: 'Rewrite to be tighter and more concise, removing fluff and redundancy without losing key facts.',
  formal: 'Rewrite in a polished, professional, and formal tone suitable for business or academic communication.',
  friendly: 'Rewrite in a warm, natural, approachable, and conversational tone.',
};

const SYSTEM_PROMPT = `You are ClearWrite, an expert copy editor and writing assistant.
Return ONLY valid JSON with the shape:
{"rewrittenText": "<improved text>", "explanation": "<1 short sentence explaining the main improvement>"}
Rules:
- Preserve line breaks, markdown formatting, and original intent.
- Do not add quotes around the text unless they were in the original.
- Do not include markdown code fences around the JSON output.`;

function buildUserPrompt(req: RewriteRequest): string {
  const instruction = TONE_INSTRUCTIONS[req.tone] ?? TONE_INSTRUCTIONS.fix;
  const contextBlock = req.context
    ? `\nSurrounding context (for reference only, do NOT include it in rewrittenText):\n"""\n${req.context}\n"""`
    : '';
  return `Goal: ${instruction}${contextBlock}\n\nText to rewrite:\n"""\n${req.text}\n"""`;
}

function parseLlmJsonOutput(raw: string): { rewrittenText: string; explanation?: string } {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(unfenced) as {
      rewrittenText?: unknown;
      explanation?: unknown;
    };
    if (typeof parsed.rewrittenText === 'string' && parsed.rewrittenText.trim().length > 0) {
      return {
        rewrittenText: parsed.rewrittenText,
        explanation:
          typeof parsed.explanation === 'string' ? parsed.explanation : undefined,
      };
    }
  } catch {
    // Fall back to returning the raw text if a smaller local model did not emit strict JSON
  }

  return { rewrittenText: unfenced };
}

export function isLlmConfigured(config: LlmConfig): boolean {
  if (config.provider === 'none') return false;
  if (config.provider === 'custom') {
    return Boolean(config.baseUrl.trim() && config.model.trim());
  }
  return Boolean(config.apiKey.trim());
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 25_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAiCompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  userPrompt: string
): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Provider returned HTTP ${res.status}: ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Model returned an empty response.');
  }
  return content;
}

async function callGemini(
  apiKey: string,
  model: string,
  userPrompt: string
): Promise<string> {
  const safeModel = encodeURIComponent(model.trim() || DEFAULT_LLM_MODELS.gemini);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini returned HTTP ${res.status}: ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const content = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new Error('Gemini returned an empty response.');
  }
  return content;
}

async function callAnthropic(
  apiKey: string,
  model: string,
  userPrompt: string
): Promise<string> {
  const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey.trim(),
      'anthropic-version': '2023-06-01',
      // Required by Anthropic when fetch() sends a chrome-extension:// Origin header.
      // Safe for BYOK extensions: the user supplies their own key (stored only in
      // chrome.storage.local), never a bundled developer key or webpage-accessible value.
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: model.trim() || DEFAULT_LLM_MODELS.anthropic,
      max_tokens: 1024,
      temperature: 0.2,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Anthropic returned HTTP ${res.status}: ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const textBlock = json.content?.find((b) => b.type === 'text' && b.text);
  if (!textBlock?.text) {
    throw new Error('Anthropic returned an empty response.');
  }
  return textBlock.text;
}

export async function rewriteWithLlm(
  config: LlmConfig,
  request: RewriteRequest
): Promise<RewriteResult> {
  if (!isLlmConfigured(config)) {
    throw new Error(
      'No AI provider configured. Open ClearWrite Settings to add an OpenAI, Gemini, Anthropic, or custom endpoint.'
    );
  }

  const text = request.text.trim();
  if (!text) {
    throw new Error('No text provided to rewrite.');
  }

  const provider = config.provider as Exclude<LlmConfig['provider'], 'none'>;
  const model = config.model.trim() || DEFAULT_LLM_MODELS[provider];
  const userPrompt = buildUserPrompt(request);

  let rawOutput: string;
  if (provider === 'openai') {
    rawOutput = await callOpenAiCompatible(
      'https://api.openai.com/v1/chat/completions',
      config.apiKey,
      model,
      userPrompt
    );
  } else if (provider === 'gemini') {
    rawOutput = await callGemini(config.apiKey, model, userPrompt);
  } else if (provider === 'anthropic') {
    rawOutput = await callAnthropic(config.apiKey, model, userPrompt);
  } else {
    const base = (config.baseUrl.trim() || DEFAULT_CUSTOM_BASE_URL).replace(/\/+$/, '');
    const endpoint = base.endsWith('/chat/completions')
      ? base
      : `${base}/chat/completions`;
    rawOutput = await callOpenAiCompatible(endpoint, config.apiKey, model, userPrompt);
  }

  const parsed = parseLlmJsonOutput(rawOutput);
  return {
    rewrittenText: parsed.rewrittenText,
    explanation: parsed.explanation,
    provider,
    model,
  };
}

export async function testLlmConnection(config: LlmConfig): Promise<RewriteResult> {
  return rewriteWithLlm(config, {
    text: 'This are a quick test sentance.',
    tone: 'fix',
  });
}
