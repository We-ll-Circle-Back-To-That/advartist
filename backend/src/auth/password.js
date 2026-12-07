import argon2 from 'argon2';

// argon2id is the recommended password hashing algorithm. The library picks a
// random salt for every hash and stores it inside the hash string.
export function hashPassword(plain) {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(hash, plain) {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}
