export interface PinHashRecord {
  salt: string;
  hash: string;
  iterations: number;
  algorithm: "PBKDF2-HMAC-SHA-256";
}

export interface PinHasher {
  hash(pin: string): Promise<PinHashRecord>;
  verify(pin: string, record: PinHashRecord): Promise<boolean>;
}
