import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * 개인정보 필드 암호화 (AES-256-GCM).
 * 저장 형식: "v1:<iv>:<authTag>:<ciphertext>" (모두 base64)
 * - 같은 비밀번호라도 매번 다른 IV 를 써서 암호문이 달라집니다.
 * - GCM 인증 태그로 DB 에서 암호문이 조작되면 복호화가 실패합니다.
 * 키: .env 의 FIELD_ENCRYPTION_KEY (32바이트 base64). 키를 잃어버리면 복호화할 수 없으니 안전하게 백업하세요.
 */
const VERSION = "v1";

function key(): Buffer {
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) throw new Error("FIELD_ENCRYPTION_KEY 가 설정되지 않았습니다.");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("FIELD_ENCRYPTION_KEY 는 32바이트(base64)여야 합니다.");
  return buf;
}

export function encryptField(plain: string | null | undefined): string | null {
  if (plain == null || plain === "") return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(":");
}

/** 관리자 화면 조회용. 실패 시 예외 대신 안내 문구를 돌려줍니다. */
export function decryptField(encrypted: string | null | undefined): string | null {
  if (!encrypted) return null;
  try {
    const [version, iv, tag, data] = encrypted.split(":");
    if (version !== VERSION || !iv || !tag || !data) throw new Error("format");
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return "(복호화 실패)";
  }
}
