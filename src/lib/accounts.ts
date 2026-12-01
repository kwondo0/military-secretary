import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Collection, Db } from "mongodb";

const PASSWORD_KEY_LENGTH = 64;

export type Account = {
  _id: string;
  nickname: string;
  nicknameKey: string;
  passwordHash: string;
  createdAt: Date;
};

export type PublicAccount = {
  id: string;
  nickname: string;
};

export function normalizeNickname(value: string) {
  return value.trim().toLocaleLowerCase("en-US");
}

export function isValidNickname(value: string) {
  return /^[\p{L}\p{N}_-]{2,20}$/u.test(value);
}

export function isValidPassword(value: string) {
  return value.length >= 10 && value.length <= 128;
}

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, PASSWORD_KEY_LENGTH, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, encodedSalt, encodedKey, extra] = storedHash.split("$");
  if (algorithm !== "scrypt" || !encodedSalt || !encodedKey || extra) return false;

  const salt = Buffer.from(encodedSalt, "base64url");
  const expectedKey = Buffer.from(encodedKey, "base64url");
  if (salt.length !== 16 || expectedKey.length !== PASSWORD_KEY_LENGTH) return false;
  const suppliedKey = await deriveKey(password, salt);
  return timingSafeEqual(suppliedKey, expectedKey);
}

export function getAccountsCollection(database: Db): Collection<Account> {
  return database.collection<Account>("accounts");
}

export async function ensureAccountIndexes(database: Db) {
  await getAccountsCollection(database).createIndex({ nicknameKey: 1 }, { unique: true });
}

export function toPublicAccount(account: Account): PublicAccount {
  return { id: account._id, nickname: account.nickname };
}
