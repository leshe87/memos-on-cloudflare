import type { Env } from "../types";

export const TG_CHUNK_SIZE = 16 * 1024 * 1024;
export const TG_MAX_CHUNKS = 50;

export interface TelegramChunk {
  index: number;
  fileId: string;
  size: number;
  fileName: string;
}

export interface TelegramUploadResult {
  reference: string;
  chunks: TelegramChunk[];
}

export class TelegramNotConfiguredError extends Error {}
export class TelegramFileTooLargeError extends Error {}

function getTelegramConfig(env: Env) {
  const token = env.TG_BOT_TOKEN;
  const chatId = env.TG_CHAT_ID;
  if (!token || !chatId) {
    throw new TelegramNotConfiguredError("Telegram storage is not configured: set TG_BOT_TOKEN and TG_CHAT_ID secrets");
  }
  const apiDomain = env.TG_PROXY_URL || "api.telegram.org";
  return { token, chatId, apiDomain };
}

const apiBase = (domain: string, token: string) => `https://${domain}/bot${token}`;

const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
};

interface TelegramApiResponse<T> {
  ok: boolean;
  description?: string;
  result?: T;
}

// Telegram may save an uploaded file as a sticker/photo/video/audio instead of a
// document (e.g. WebP files become stickers), so accept any of those fields.
function extractUploadedFileId(result: Record<string, unknown> | undefined): { fileId: string; size?: number } | null {
  if (!result) {
    return null;
  }
  const candidates = ["document", "sticker", "video", "audio", "animation"] as const;
  for (const field of candidates) {
    const media = result[field] as { file_id?: string; file_size?: number } | undefined;
    if (media?.file_id) {
      return { fileId: media.file_id, size: media.file_size };
    }
  }
  const photo = result.photo as Array<{ file_id?: string; file_size?: number }> | undefined;
  if (Array.isArray(photo) && photo.length > 0) {
    const largest = photo.reduce((a, b) => ((a.file_size ?? 0) > (b.file_size ?? 0) ? a : b));
    if (largest.file_id) {
      return { fileId: largest.file_id, size: largest.file_size };
    }
  }
  return null;
}

async function sendDocumentToTelegram(domain: string, token: string, chatId: string, blob: Blob, fileName: string, caption?: string) {
  const formData = new FormData();
  formData.append("chat_id", chatId);
  formData.append("document", blob, fileName);
  if (caption) {
    formData.append("caption", caption);
  }

  const response = await fetch(`${apiBase(domain, token)}/sendDocument`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: formData,
  });
  if (!response.ok) {
    throw new Error(`Telegram API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as TelegramApiResponse<Record<string, unknown>>;
  if (!data.ok) {
    throw new Error(`Telegram API error: ${data.description || "unknown"} (status ${response.status})`);
  }
  const uploaded = extractUploadedFileId(data.result);
  if (!uploaded) {
    throw new Error(`Telegram API error: no file_id in response: ${JSON.stringify(data).slice(0, 500)}`);
  }
  return { file_id: uploaded.fileId, file_size: uploaded.size };
}

async function uploadChunkWithRetry(env: Env, blob: Blob, fileName: string, chunkIndex: number, totalChunks: number, maxRetries = 2) {
  const { token, chatId, apiDomain } = getTelegramConfig(env);
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const document = await sendDocumentToTelegram(apiDomain, token, chatId, blob, fileName, `Part ${chunkIndex + 1}/${totalChunks}`);
      return document;
    } catch (error) {
      console.warn(`Telegram chunk ${chunkIndex + 1}/${totalChunks} upload attempt ${attempt + 1} failed:`, (error as Error).message);
      if (attempt === maxRetries - 1) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw new Error("Telegram chunk upload failed");
}

export async function uploadAttachmentToTelegram(env: Env, file: File, filename: string): Promise<TelegramUploadResult> {
  const { token, chatId, apiDomain } = getTelegramConfig(env);

  if (file.size > TG_CHUNK_SIZE) {
    const totalChunks = Math.ceil(file.size / TG_CHUNK_SIZE);
    if (totalChunks > TG_MAX_CHUNKS) {
      throw new TelegramFileTooLargeError(`File too large. Maximum upload size is ${Math.floor((TG_CHUNK_SIZE * TG_MAX_CHUNKS) / 1024 / 1024)}MB.`);
    }

    const chunks: TelegramChunk[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const start = i * TG_CHUNK_SIZE;
      const end = Math.min(start + TG_CHUNK_SIZE, file.size);
      const chunkFileName = `${filename}.part${String(i).padStart(3, "0")}`;
      const chunkBlob = file.slice(start, end);
      const document = await uploadChunkWithRetry(env, chunkBlob, chunkFileName, i, totalChunks);
      chunks.push({
        index: i,
        fileId: document.file_id,
        size: document.file_size ?? end - start,
        fileName: chunkFileName,
      });
    }

    return { reference: `tg:chunked:${JSON.stringify(chunks)}`, chunks };
  }

  const document = await sendDocumentToTelegram(apiDomain, token, chatId, file, filename);
  return { reference: `tg:${document.file_id}`, chunks: [] };
}

export type TelegramReference =
  | { kind: "single"; fileId: string }
  | { kind: "chunked"; chunks: TelegramChunk[] };

export function parseTelegramReference(reference: string): TelegramReference | null {
  if (reference.startsWith("tg:chunked:")) {
    try {
      const chunks = JSON.parse(reference.slice("tg:chunked:".length));
      if (Array.isArray(chunks) && chunks.length > 0) {
        return { kind: "chunked", chunks: chunks.sort((a: TelegramChunk, b: TelegramChunk) => a.index - b.index) };
      }
    } catch {
      return null;
    }
    return null;
  }
  if (reference.startsWith("tg:")) {
    return { kind: "single", fileId: reference.slice(3) };
  }
  return null;
}

export async function getTelegramFilePath(env: Env, fileId: string): Promise<string | null> {
  const { token, apiDomain } = getTelegramConfig(env);
  const response = await fetch(`${apiBase(apiDomain, token)}/getFile?file_id=${encodeURIComponent(fileId)}`, {
    headers: DEFAULT_HEADERS,
  });
  if (!response.ok) {
    return null;
  }
  const data = await response.json() as TelegramApiResponse<{ file_path?: string }>;
  if (data.ok && data.result?.file_path) {
    return data.result.file_path;
  }
  return null;
}

export async function fetchTelegramFile(env: Env, fileId: string, headers?: Headers, method: "GET" | "HEAD" = "GET"): Promise<Response | null> {
  const filePath = await getTelegramFilePath(env, fileId);
  if (!filePath) {
    return null;
  }
  const { token, apiDomain } = getTelegramConfig(env);
  const url = `https://${apiDomain}/file/bot${token}/${filePath}`;
  return fetch(url, { headers, method });
}

export async function fetchTelegramChunkWithRetry(env: Env, chunk: TelegramChunk, maxRetries = 3): Promise<Uint8Array | null> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetchTelegramFile(env, chunk.fileId);
      if (!response || !response.ok) {
        throw new Error(`HTTP ${response?.status ?? "error"}`);
      }
      const data = await response.arrayBuffer();
      return new Uint8Array(data);
    } catch (error) {
      console.warn(`Telegram chunk ${chunk.index} fetch attempt ${attempt + 1} failed:`, (error as Error).message);
      if (attempt === maxRetries - 1) {
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  return null;
}
