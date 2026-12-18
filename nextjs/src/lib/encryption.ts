const ALGORITHM = "AES-GCM";
const KEY_LENGTH = 256;
const IV_LENGTH = 12;
const TAG_LENGTH = 128;

const keyCache = new Map<string, string>();

export async function getEncryptionKey(applicationId: string): Promise<string | null> {
  const cached = keyCache.get(applicationId);
  if (cached) return cached;
  const res = await fetch(`/api/applications/${applicationId}/encryption-key`);
  if (!res.ok) return null;
  const { key } = await res.json();
  keyCache.set(applicationId, key);
  return key;
}

export async function generateKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: ALGORITHM, length: KEY_LENGTH },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportKey(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", key);
  return btoa(String.fromCharCode(...new Uint8Array(raw)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function importKey(encoded: string): Promise<CryptoKey> {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return crypto.subtle.importKey(
    "raw",
    bytes,
    { name: ALGORITHM, length: KEY_LENGTH },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function encrypt(
  key: CryptoKey,
  plaintext: ArrayBuffer
): Promise<ArrayBuffer> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: ALGORITHM,
      iv,
      tagLength: TAG_LENGTH,
    },
    key,
    plaintext
  );
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);
  return combined.buffer;
}

export async function decrypt(
  key: CryptoKey,
  combined: ArrayBuffer
): Promise<ArrayBuffer> {
  const iv = combined.slice(0, IV_LENGTH);
  const ciphertext = combined.slice(IV_LENGTH);
  return crypto.subtle.decrypt(
    {
      name: ALGORITHM,
      iv,
      tagLength: TAG_LENGTH,
    },
    key,
    ciphertext
  );
}

export async function encryptFile(file: File, key: CryptoKey): Promise<Blob> {
  const plaintext = await file.arrayBuffer();
  const ciphertext = await encrypt(key, plaintext);
  return new Blob([ciphertext], { type: "application/octet-stream" });
}

export async function decryptBlob(
  blob: Blob,
  key: CryptoKey
): Promise<ArrayBuffer> {
  const combined = await blob.arrayBuffer();
  return decrypt(key, combined);
}

export async function fetchAndDecryptFile(
  signedUrl: string,
  applicationId: string,
  metadata: { encrypted?: boolean; type?: string; original_name?: string } | null
): Promise<string> {
  const res = await fetch(signedUrl);
  if (!res.ok) throw new Error("Failed to fetch file");
  const blob = await res.blob();

  const isEncrypted = metadata && metadata.encrypted === true;

  if (!isEncrypted) {
    return URL.createObjectURL(blob);
  }

  const key = await getEncryptionKey(applicationId);
  if (!key) throw new Error("Failed to get decryption key");
  const cryptoKey = await importKey(key);
  const decrypted = await decryptBlob(blob, cryptoKey);

  let mimeType: string | undefined;
  if (metadata) {
    mimeType = metadata.type || inferMimeFromFilename(metadata.original_name);
  }
  return URL.createObjectURL(
    new Blob([decrypted], mimeType ? { type: mimeType } : undefined)
  );
}

const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
  svg: "image/svg+xml",
};

function inferMimeFromFilename(filename: string | undefined): string | undefined {
  if (!filename || typeof filename !== "string") return undefined;
  const ext = filename.split(".").pop()?.toLowerCase();
  return ext ? EXT_TO_MIME[ext] : undefined;
}
