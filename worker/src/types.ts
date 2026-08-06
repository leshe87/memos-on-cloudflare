export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  CACHE?: KVNamespace;
  AI: Ai;
  JWT_SECRET: string;
  INSTANCE_NAME: string;
  APP_VERSION: string;
  TG_BOT_TOKEN?: string;
  TG_CHAT_ID?: string;
  TG_PROXY_URL?: string;
}

export interface UserPayload {
  id: number;
  username: string;
  role: string;
  status: string;
}

export interface JWTClaims {
  sub: string;
  iss: string;
  aud: string;
  name: string;
  role: string;
  status: string;
  exp: number;
  iat: number;
  tid?: string;
}
