import type { Grade, Role } from "./catalog";
import type { AcademicSubject, Stream } from "./academic";

export const eventKinds = ["homework", "exam", "practical", "holiday", "event", "reminder"] as const;
export const reportReasons = ["bullying", "contact information", "inappropriate content", "other"] as const;
export const resourceCategories = ["worksheet", "notes", "study material"] as const;
export const channelKinds = ["school", "division", "stream", "subject"] as const;
export type EventKind = typeof eventKinds[number];
export type ChannelKind = typeof channelKinds[number];

export type CommunityGroup = { id: string; name: string; kind: ChannelKind; subject?: string; staffOnly: boolean; moderator: boolean; canPost: boolean; unread: number };
export type CommunityPost = { id: string; parentId?: string | null; author: string; body: string; kind: "question" | "reply" | "announcement";
  anonymous: boolean; pinned: boolean; hidden: boolean; createdAt: string; acknowledged?: boolean; acknowledgements?: number | null };
export type CommunityResource = { id: string; title: string; chapter: string; category: string; size: number };
export type CommunityReport = { id: string; postId: string; reason: string; body: string; author: string };
export type CommunityEvent = { id: string; title: string; kind: EventKind; date: string; channel: string };
export type CommunityFeed = { posts: CommunityPost[]; resources: CommunityResource[]; reports: CommunityReport[] };
export type CommunityAudit = { id: number; action: string; date: string; channel: string };
export type CommunityOffer = { grade: Grade; stream: Stream; year: string; subjects: AcademicSubject[] };

export const communityActions = ["create", "seen", "post", "ack", "report", "pin", "hide", "resolve", "restrict", "event", "resource", "remove-resource"] as const;
export type CommunityAction = typeof communityActions[number];
export type CommunityPayload = Record<string, string | number | boolean | null>;
export type CommunityAccount = { role: Role; name: string };
export const pdfLimit = 1_048_576;
export const maxCommunityRequest = 1_480_000;

const contact = /https?:\/\/|www\.|@[\p{L}\p{N}_.-]+|[\w.%+-]+\s*(?:@|\(at\)|\[at\])\s*[\w.-]+|(?:\+?(?:[0-9०-९][\s().-]*){8,})|\b(?:my address|home address|my phone|phone number|whatsapp number|contact me|street address|i live at)\b|मेरा पता|माझा पत्ता|मेरा नंबर|माझा नंबर|फोन नंबर|मोबाइल नंबर|तुझा नंबर|तेरा नंबर|तुम्हारा नंबर/iu;
const abusive = /\b(?:kill yourself|nobody likes you|you are worthless|send nudes|i will hurt you)\b|नालायक/iu;

export function checkCommunityText(value: string) {
  const normalized = value.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ");
  const withoutDates = normalized.replace(/\b20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g, " [date] ");
  if (contact.test(withoutDates)) return "Remove contact information and external links before posting.";
  if (abusive.test(normalized)) return "Remove harmful or abusive language before posting.";
}

export function isCommunityPdf(bytes: Uint8Array) {
  const decoder = new TextDecoder("latin1");
  return bytes.length >= 10 && bytes.length <= pdfLimit && decoder.decode(bytes.subarray(0, 8)).startsWith("%PDF-") &&
    decoder.decode(bytes.subarray(Math.max(0,bytes.length - 1024))).includes("%%EOF");
}

export function validCalendarDate(value: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export type SecretaryDraft = { title: string; kind: EventKind; date: string };
export function proposeClassroomEvents(text: string): SecretaryDraft[] {
  // Deterministic, on-device parsing. Ambiguous dates stay empty for review.
  return text.split(/\r?\n/).map(row => row.trim()).filter(Boolean).slice(0, 12).flatMap(row => {
    const date = row.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0] ?? "";
    const kind = /\b(exam|test|assessment)\b/i.test(row) ? "exam" :
      /\b(practical|lab)\b/i.test(row) ? "practical" :
      /\b(homework|assignment|worksheet|submit)\b/i.test(row) ? "homework" :
      /\b(holiday|closed)\b/i.test(row) ? "holiday" :
      /\b(reminder|remember)\b/i.test(row) ? "reminder" :
      /\b(event|assembly|meeting|fair)\b/i.test(row) ? "event" : undefined;
    if (!kind || checkCommunityText(row)) return [];
    const title = row.replace(/\b20\d{2}-\d{2}-\d{2}\b/g, "").replace(/\b(on|by|due)\s*[.:,–-]*$/i, "").trim().slice(0, 100).trim();
    return title ? [{ title, kind, date: validCalendarDate(date) ? date : "" }] : [];
  });
}
