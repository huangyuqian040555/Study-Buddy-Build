import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiConfigError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
    this.statusCode = 500;
  }
}

function getErrorStatusCode(error: unknown): number | undefined {
  if (error && typeof error === 'object') {
    const maybeErr = error as { status?: unknown; code?: unknown; statusCode?: unknown };
    for (const val of [maybeErr.status, maybeErr.statusCode, maybeErr.code]) {
      if (typeof val === 'number' && val >= 400 && val < 600) {
        return val;
      }
    }
  }
  return undefined;
}

export function isTransientGeminiError(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (status === 503 || status === 502 || status === 504) {
    return true;
  }

  const rawMsg =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const upper = rawMsg.toUpperCase();

  return (
    /\b(503|502|504)\b/.test(rawMsg) ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('SERVICE UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('SOCKET HANG UP') ||
    rawMsg.toLowerCase().includes('fetch failed')
  );
}

export function formatGeminiError(error: unknown): { status: number; message: string } {
  if (error instanceof GeminiConfigError) {
    return { status: error.statusCode, message: error.message };
  }

  const rawMsg =
    error instanceof Error ? error.message : typeof error === 'string' ? error : 'Unknown AI service error';

  const statusFromProp = getErrorStatusCode(error);
  const statusMatch = rawMsg.match(/\b(400|403|404|429|500|502|503|504)\b/);
  const detectedStatus = statusFromProp ?? (statusMatch ? Number(statusMatch[1]) : 500);

  if (
    detectedStatus === 503 ||
    detectedStatus === 502 ||
    detectedStatus === 504 ||
    isTransientGeminiError(error)
  ) {
    return {
      status: 503,
      message:
        'Study Buddy is temporarily unavailable because the AI service is busy. Please wait a moment and try again—your progress and materials are saved.',
    };
  }

  if (
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('API_KEY_INVALID') ||
    detectedStatus === 403 ||
    detectedStatus === 400
  ) {
    return {
      status: detectedStatus === 403 ? 403 : 400,
      message:
        'The Gemini API key was rejected or is invalid. Please check GEMINI_API_KEY in the Settings > Secrets panel.',
    };
  }

  if (rawMsg.includes('RESOURCE_EXHAUSTED') || detectedStatus === 429) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached right now. Please wait a moment and try again, or check your quota in Settings > Secrets.',
    };
  }

  if (rawMsg.includes('NOT_FOUND') || detectedStatus === 404) {
    return {
      status: 502,
      message: 'The configured Gemini model could not be reached. Please try again shortly.',
    };
  }

  return {
    status: 500,
    message:
      'Study Buddy could not complete this request right now. Please try again—your existing session data has been preserved.',
  };
}

export async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 4): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err) || attempt === maxAttempts) {
        throw err;
      }
      // Increasing delays: 800ms, 1600ms, 3200ms
      const delayMs = 800 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}
