// The only place that talks to Cloudflare R2 (files) and Mux (video).
// Everything else in the app calls these functions, so tests can replace them.
import jwt from "jsonwebtoken";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2BucketName, getR2Client } from "./r2.js";

export class NotSetUp extends Error {}

export interface StoredObject { size: number }
export interface MuxAsset { status: "preparing" | "ready" | "errored"; playbackId: string | null; duration: number | null; problem: string | null }

const UPLOAD_SECONDS = 15 * 60;
const DOWNLOAD_SECONDS = 10 * 60;

function r2() {
  try {
    return { client: getR2Client(), bucket: getR2BucketName() };
  } catch (err: any) {
    throw new NotSetUp(err.message);
  }
}

// A short-lived link the browser uses to send one file straight to storage
export function uploadUrl(key: string, contentType: string, size: number): Promise<string> {
  const { client, bucket } = r2();
  return getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: size }), {
    expiresIn: UPLOAD_SECONDS,
  });
}

// A short-lived link for one download or viewing
export function downloadUrl(key: string, opts: { fileName?: string; contentType?: string; inline?: boolean } = {}): Promise<string> {
  const { client, bucket } = r2();
  const name = (opts.fileName || "file").replace(/[^A-Za-z0-9._ -]/g, "_");
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `${opts.inline ? "inline" : "attachment"}; filename="${name}"`,
      ...(opts.contentType ? { ResponseContentType: opts.contentType } : {}),
    }),
    { expiresIn: DOWNLOAD_SECONDS }
  );
}

// Is the file really there, and how big is it?
export async function objectInfo(key: string): Promise<StoredObject | null> {
  const { client, bucket } = r2();
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { size: Number(head.ContentLength ?? 0) };
  } catch (err: any) {
    if (err?.name === "NotFound" || err?.$metadata?.httpStatusCode === 404) return null;
    throw err;
  }
}

function muxAuth(): string {
  const id = process.env.MUX_TOKEN_ID;
  const secret = process.env.MUX_TOKEN_SECRET;
  if (!id || !secret) throw new NotSetUp("Video hosting is not set up.");
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

function assetOf(data: any): MuxAsset {
  const status = data?.status === "ready" ? "ready" : data?.status === "errored" ? "errored" : "preparing";
  return {
    status,
    playbackId: data?.playback_ids?.[0]?.id ?? null,
    duration: typeof data?.duration === "number" ? data.duration : null,
    problem: status === "errored" ? String(data?.errors?.messages?.[0] || "The video could not be processed.") : null,
  };
}

// Mux fetches the uploaded file from storage itself and prepares it for streaming
export async function createMuxAsset(key: string, passthrough: string): Promise<{ assetId: string } & MuxAsset> {
  const auth = muxAuth();
  const source = await downloadUrl(key, { fileName: "video" });
  const res = await fetch("https://api.mux.com/video/v1/assets", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({ input: [{ url: source }], playback_policy: ["signed"], passthrough }),
  });
  if (!res.ok) throw new Error(`Mux refused the video (${res.status}).`);
  const body = (await res.json()) as any;
  return { assetId: String(body?.data?.id), ...assetOf(body?.data) };
}

export async function getMuxAsset(assetId: string): Promise<MuxAsset> {
  const res = await fetch(`https://api.mux.com/video/v1/assets/${encodeURIComponent(assetId)}`, { headers: { Authorization: muxAuth() } });
  if (!res.ok) throw new Error(`Mux could not be reached (${res.status}).`);
  return assetOf(((await res.json()) as any)?.data);
}

// A one-hour key for the player. Only given after the access check.
export function playbackToken(playbackId: string): string {
  const keyId = process.env.MUX_PLAYBACK_SIGNING_KEY;
  const privateKey = process.env.MUX_PLAYBACK_SIGNING_PRIVATE_KEY;
  if (!keyId || !privateKey) throw new NotSetUp("Video playback is not set up.");
  return jwt.sign(
    { sub: playbackId, aud: "v", exp: Math.floor(Date.now() / 1000) + 3600, kid: keyId },
    Buffer.from(privateKey, "base64").toString("utf8"),
    { algorithm: "RS256", keyid: keyId }
  );
}
