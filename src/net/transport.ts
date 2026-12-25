/** The one interface the game uses to reach other players. */
export interface Transport {
  readonly kind: "online" | "local";
  readonly code: string;
  id: string;
  host: string;
  peers: string[];
  /** Sends to everyone else, or to the host alone. */
  send(data: unknown, toHost?: boolean): void;
  setHidden(hidden: boolean): void;
  close(): void;
  onMessage: (from: string, data: unknown) => void;
  onPeers: () => void;
  onStatus: (status: "up" | "retrying" | "lost") => void;
}

export type JoinError = "NOT_FOUND" | "TAKEN" | "FULL" | "BAD_CODE" | "UNREACHABLE";
export class WardError extends Error {
  constructor(readonly reason: JoinError) {
    super(reason);
  }
}

/** Room codes avoid vowels, so random letters never spell anything. */
export function randomCode(): string {
  const set = "BCDFGHJKLMNPQRSTVWXZ";
  return Array.from({ length: 4 }, () => set[Math.floor(Math.random() * set.length)]).join("");
}
export const isCode = (c: string): boolean => /^[A-Z0-9]{4,6}$/.test(c);
export const randomId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
