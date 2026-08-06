import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Env, UserPayload } from "../types";
import { authOptional } from "../middleware/auth";
import { verifyRefreshToken } from "../auth/jwt";
import * as shareDB from "../db/share";
import { fetchTelegramChunkWithRetry, fetchTelegramFile, parseTelegramReference, type TelegramChunk } from "../storage/telegram";

type FileApp = { Bindings: Env; Variables: { user: UserPayload } };

export const fileRoutes = new Hono<FileApp>();

const UNSAFE_MIME_TYPES = new Set([
  "text/html",
  "text/xml",
  "image/svg+xml",
  "application/xhtml+xml",
]);

function parseRangeHeader(rangeHeader: string | undefined, totalSize: number) {
  if (!rangeHeader || totalSize <= 0) {
    return undefined;
  }

  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) {
    return undefined;
  }

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) {
    return undefined;
  }

  let start: number;
  let end: number;

  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return undefined;
    }
    start = Math.max(totalSize - suffixLength, 0);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : totalSize - 1;
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= totalSize) {
    return undefined;
  }

  end = Math.min(end, totalSize - 1);
  return { start, end, length: end - start + 1 };
}

const resolveUserFromRequest = async (c: { req: { header: (name: string) => string | undefined }; env: Env; get: (key: "user") => UserPayload | undefined }) => {
  const existingUser = c.get("user");
  if (existingUser) {
    return existingUser;
  }

  const refreshToken = getCookie(c as any, "memos_refresh");
  if (!refreshToken) {
    return undefined;
  }

  try {
    const claims = await verifyRefreshToken(refreshToken, c.env.JWT_SECRET);
    return {
      id: Number(claims.sub),
      username: claims.name,
      role: claims.role,
      status: claims.status,
    };
  } catch {
    return undefined;
  }
};

async function hasValidShareTokenForAttachment(db: D1Database, token: string | undefined, memoId: number | null) {
  if (!token || !memoId) {
    return false;
  }

  const share = await shareDB.getShareByUid(db, token);
  if (!share || share.memo_id !== memoId) {
    return false;
  }

  return !share.expires_ts || share.expires_ts >= Math.floor(Date.now() / 1000);
}

const UPSTREAM_FILE_HEADERS = [
  "Range",
  "If-Range",
  "If-Match",
  "If-None-Match",
  "If-Modified-Since",
  "If-Unmodified-Since",
];

function buildUpstreamHeaders(c: { req: { header: (name: string) => string | undefined } }): Headers | undefined {
  const headers = new Headers();
  for (const name of UPSTREAM_FILE_HEADERS) {
    const value = c.req.header(name);
    if (value) {
      headers.set(name, value);
    }
  }
  return headers;
}

function serveChunkedFile(
  env: Env,
  c: { req: { header: (name: string) => string | undefined } },
  chunks: TelegramChunk[],
  contentType: string,
  cacheControl: string,
) {
  const totalSize = chunks.reduce((total, chunk) => total + (chunk.size || 0), 0);
  const etag = `"tg-chunked-${chunks.length}-${totalSize}"`;
  const range = parseRangeHeader(c.req.header("Range"), totalSize);
  const ifRange = c.req.header("If-Range");

  if (c.req.header("If-None-Match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    "Accept-Ranges": "bytes",
    "ETag": etag,
  };

  // If-Range mismatch: ignore Range and serve the full file
  const effectiveRange = ifRange && ifRange !== etag ? undefined : range;

  if (c.req.header("Range") && !effectiveRange) {
    if (range) {
      return new Response(null, { status: 200, headers: { ...headers, "Content-Length": String(totalSize) } });
    }
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${totalSize}` } });
  }

  if (effectiveRange) {
    headers["Content-Range"] = `bytes ${effectiveRange.start}-${effectiveRange.end}/${totalSize}`;
    headers["Content-Length"] = String(effectiveRange.length);
  } else {
    headers["Content-Length"] = String(totalSize);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let currentPosition = 0;
        for (const chunk of chunks) {
          const chunkSize = chunk.size || 0;
          if (currentPosition + chunkSize <= (effectiveRange?.start ?? 0)) {
            currentPosition += chunkSize;
            continue;
          }
          if (currentPosition > (effectiveRange?.end ?? totalSize - 1)) {
            break;
          }
          const chunkData = await fetchTelegramChunkWithRetry(env, chunk);
          if (!chunkData) {
            throw new Error(`Failed to fetch chunk ${chunk.index}`);
          }
          const chunkStart = Math.max(0, (effectiveRange?.start ?? 0) - currentPosition);
          const chunkEnd = Math.min(chunkSize, (effectiveRange?.end ?? totalSize - 1) - currentPosition + 1);
          if (chunkStart > 0 || chunkEnd < chunkSize) {
            controller.enqueue(chunkData.slice(chunkStart, chunkEnd));
          } else {
            controller.enqueue(chunkData);
          }
          currentPosition += chunkSize;
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });

  return new Response(stream, { status: effectiveRange ? 206 : 200, headers });
}

// Serve attachment file
fileRoutes.get("/attachments/:uid/:filename", authOptional, async (c) => {
  const uid = c.req.param("uid");
  const filename = c.req.param("filename");

  const att = await c.env.DB.prepare(
    "SELECT * FROM attachment WHERE uid = ?"
  ).bind(uid).first<{ id: number; creator_id: number; type: string; size: number; reference: string; memo_id: number | null; filename: string }>();

  if (!att) return c.notFound();

  let cacheControl = "private, no-store";
  const hasShareAccess = await hasValidShareTokenForAttachment(c.env.DB, c.req.query("share_token") || c.req.query("shareToken"), att.memo_id);

  // Check visibility via memo
  if (att.memo_id) {
    const memo = await c.env.DB.prepare(
      "SELECT visibility, creator_id FROM memo WHERE id = ?"
    ).bind(att.memo_id).first<{ visibility: string; creator_id: number }>();

    if (memo) {
      if (!hasShareAccess) {
        const user = await resolveUserFromRequest(c);
        if (memo.visibility === "PRIVATE" && (!user || user.id !== memo.creator_id)) {
          return c.json({ error: "Permission denied" }, 403);
        }
        if (memo.visibility === "PROTECTED" && !user) {
          return c.json({ error: "Authentication required" }, 401);
        }
        if (memo.visibility === "PUBLIC") {
          cacheControl = "public, max-age=31536000, immutable";
        } else if (user?.id === memo.creator_id) {
          cacheControl = "private, max-age=300";
        }
      }
    } else {
      const user = await resolveUserFromRequest(c);
      if (!user || (user.id !== att.creator_id && user.role !== "ADMIN")) {
        return c.json({ error: "Permission denied" }, 403);
      }
    }
  } else {
    const user = await resolveUserFromRequest(c);
    if (!user || (user.id !== att.creator_id && user.role !== "ADMIN")) {
      return c.json({ error: "Permission denied" }, 403);
    }
  }

  const tgRef = parseTelegramReference(att.reference);
  if (!tgRef) {
    return c.notFound();
  }

  let contentType = att.type || "application/octet-stream";
  if (UNSAFE_MIME_TYPES.has(contentType)) {
    contentType = "application/octet-stream";
  }

  if (tgRef.kind === "chunked") {
    return serveChunkedFile(c.env, c, tgRef.chunks, contentType, cacheControl);
  }

  const upstream = await fetchTelegramFile(c.env, tgRef.fileId, buildUpstreamHeaders(c), c.req.method === "HEAD" ? "HEAD" : "GET");
  if (!upstream || !upstream.ok) {
    return c.notFound();
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    "Accept-Ranges": "bytes",
  };

  const upstreamContentRange = upstream.headers.get("Content-Range");
  const upstreamContentLength = upstream.headers.get("Content-Length");
  if (upstream.status === 206 && upstreamContentRange) {
    headers["Content-Range"] = upstreamContentRange;
  }
  if (upstreamContentLength) {
    headers["Content-Length"] = upstreamContentLength;
  }

  return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers });
});

// Serve user avatar
fileRoutes.get("/users/:identifier/avatar", async (c) => {
  const identifier = c.req.param("identifier");

  const user = await c.env.DB.prepare(
    "SELECT avatar_url FROM user WHERE username = ? OR id = ?"
  ).bind(identifier, Number(identifier) || 0).first<{ avatar_url: string }>();

  if (!user || !user.avatar_url) {
    // Return default avatar SVG
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="50" fill="#e2e8f0"/>
      <circle cx="50" cy="35" r="18" fill="#94a3b8"/>
      <ellipse cx="50" cy="85" rx="30" ry="25" fill="#94a3b8"/>
    </svg>`;
    return new Response(svg, {
      headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" },
    });
  }

  // Legacy R2 avatar references are no longer supported
  if (user.avatar_url.startsWith("avatars/")) {
    return new Response(null, { status: 404 });
  }

  // Redirect to external URL
  return Response.redirect(user.avatar_url, 302);
});
