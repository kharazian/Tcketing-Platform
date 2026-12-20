/** Read-only source history. Each event is a full ownership/status snapshot.
 * Providers guarantee that every transition within the coverage window is included. */
export interface OwnershipParty {
  id: string;
  name: string;
}
export type OwnershipStatus =
  | "open"
  | "in_progress"
  | "waiting"
  | "resolved"
  | "closed";
export interface OwnershipEvent {
  id: string;
  sequence: number;
  at: string;
  person: OwnershipParty | null;
  team: OwnershipParty | null;
  status: OwnershipStatus;
}
export interface OwnershipHistory {
  coverageFrom: string;
  coverageUntil: string;
  events: OwnershipEvent[];
}
export interface OwnershipSegment {
  id: string;
  from: string;
  to: string;
  durationMs: number;
  kind: "owned" | "stopped" | "unknown";
  person: OwnershipParty | null;
  team: OwnershipParty | null;
  status: OwnershipStatus | null;
}
export interface OwnershipTotal {
  id: string | null;
  name: string;
  durationMs: number;
  waitingMs: number;
  visits: number;
}
export interface OwnershipReport {
  ticketId: string;
  ticketNumber: string;
  subject: string;
  asOf: string;
  available: boolean;
  reason: string | null;
  isDemo: boolean;
  timeBasis: "calendar";
  from: string;
  to: string;
  complete: boolean;
  elapsedMs: number;
  ownedMs: number;
  waitingMs: number;
  unassignedMs: number;
  unknownMs: number;
  stoppedMs: number;
  handoffs: number;
  coverage: { from: string; until: string } | null;
  people: OwnershipTotal[];
  teams: OwnershipTotal[];
  segments: OwnershipSegment[];
}
