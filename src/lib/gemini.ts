import { GoogleGenAI, type Content } from "@google/genai";

export type GeminiTier = "fast" | "smart";

const TIER_MODELS: Record<GeminiTier, readonly string[]> = {
  fast: ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen"],
  smart: ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"],
};

function getClient(): GoogleGenAI {
  if (typeof window !== "undefined") {
    throw new Error("src/lib/gemini.ts chỉ được phép chạy phía server.");
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Thiếu biến môi trường GEMINI_API_KEY trong .env.local.");
  }
  return new GoogleGenAI({ apiKey });
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isAuthError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("401") ||
    lower.includes("unauthenticated") ||
    lower.includes("api key not valid")
  );
}

function isNotFoundError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return lower.includes("404") || lower.includes("not found");
}

function isRetryableOverload(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("503") ||
    lower.includes("resource_exhausted") ||
    lower.includes("unavailable") ||
    lower.includes("rate limit") ||
    lower.includes("high demand")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface GenerateGeminiOptions {
  tier: GeminiTier;
  systemInstruction?: string;
  prompt?: string;
  contents?: Content[];
  jsonMode?: boolean;
  temperature?: number;
}

export interface GenerateGeminiResult {
  text: string;
  model: string;
}

export async function generateGeminiText(
  options: GenerateGeminiOptions
): Promise<GenerateGeminiResult> {
  const ai = getClient();
  const models = TIER_MODELS[options.tier];
  const requestContents: string | Content[] =
    options.contents && options.contents.length > 0
      ? options.contents
      : (options.prompt ?? "");

  let lastError: unknown = null;

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: requestContents,
          config: {
            systemInstruction: options.systemInstruction,
            responseMimeType: options.jsonMode ? "application/json" : undefined,
            temperature: options.temperature ?? (options.jsonMode ? 0.2 : 0.4),
          },
        });

        const text = (response.text ?? "").trim();
        if (!text) {
          throw new Error(`Model ${model} trả về nội dung rỗng.`);
        }

        return { text, model };
      } catch (err) {
        lastError = err;
        const msg = getErrorMessage(err);

        if (isAuthError(msg)) {
          throw new Error(
            `GEMINI_API_KEY không hợp lệ hoặc bị từ chối xác thực: ${msg}`
          );
        }

        if (isNotFoundError(msg)) {
          // Skip immediately to next fallback model
          break;
        }

        if (isRetryableOverload(msg)) {
          if (attempt === 1) {
            await sleep(1200);
            continue;
          }
          // Fall back to next model
          break;
        }

        // Other errors: fall back to next model
        break;
      }
    }
  }

  throw new Error(
    `Không thể kết nối tới các model Gemini (tier=${options.tier}): ${getErrorMessage(
      lastError
    )}`
  );
}

export function extractJsonFromText<T>(raw: string): T {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const jsonString = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(jsonString) as T;
}
