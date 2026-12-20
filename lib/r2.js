// lib/r2.js
// Server-only Cloudflare R2 helpers for the marketplace. Private files (PDFs
// and seller proof documents) live in a SEPARATE private bucket
// (R2_PRIVATE_BUCKET_NAME) and are only reachable through short-lived signed
// links. The public bucket (R2_BUCKET_NAME) holds preview images only.
//
// The browser PUTs straight to R2 with the signed upload URL, because Vercel
// rejects function request bodies over 4.5MB. The bucket needs a CORS rule
// allowing PUT from the site origin.
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let client = null;
function s3() {
  if (client) return client;
  client = new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
  return client;
}

function privateBucket() {
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  if (!bucket) throw new Error('R2_PRIVATE_BUCKET_NAME is not set');
  return bucket;
}

// Signed PUT link. The content type and length are part of the signature, so
// the browser must upload exactly what was declared.
export async function signPrivateUpload({ key, contentType, contentLength, expiresIn = 600 }) {
  const command = new PutObjectCommand({
    Bucket: privateBucket(),
    Key: key,
    ContentType: contentType,
    ContentLength: contentLength,
  });
  return getSignedUrl(s3(), command, { expiresIn });
}

// Signed GET link; `filename` makes the browser download it.
export async function signPrivateDownload({ key, filename, expiresIn = 60 }) {
  const command = new GetObjectCommand({
    Bucket: privateBucket(),
    Key: key,
    ResponseContentDisposition: filename
      ? `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
      : undefined,
  });
  return getSignedUrl(s3(), command, { expiresIn });
}

// Returns { size, contentType } or null if the object does not exist.
export async function headPrivateObject(key) {
  try {
    const res = await s3().send(new HeadObjectCommand({ Bucket: privateBucket(), Key: key }));
    return { size: res.ContentLength ?? 0, contentType: res.ContentType ?? null };
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') return null;
    throw err;
  }
}

// Uploads a small file (preview image) to the PUBLIC bucket and returns its URL.
export async function putPublicObject({ key, body, contentType }) {
  await s3().send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
  return `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/${key}`;
}
