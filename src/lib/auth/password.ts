import "server-only";
import { hash, verify, type Options } from "@node-rs/argon2";

const options: Options = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

export function hashPassword(password: string) { return hash(password, options); }
export function verifyPassword(hashValue: string, password: string) { return verify(hashValue, password, options); }
