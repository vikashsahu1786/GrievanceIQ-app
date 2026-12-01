import { Complaint } from '../types/grievance';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'been', 'were',
  'they', 'their', 'about', 'after', 'before', 'into', 'over', 'under', 'near',
  'when', 'what', 'where', 'which', 'there', 'here', 'still', 'again', 'very',
  'more', 'some', 'many', 'also', 'since', 'every', 'last', 'past', 'days',
  'week', 'morning', 'evening', 'night', 'please', 'issue', 'problem', 'complaint',
  'service', 'area', 'street', 'road', 'around', 'not', 'are', 'was',
]);

export interface SimilarityCandidate {
  complaint: Complaint;
  similarityPercent: number;
  sharedKeywords: string[];
  sameWard: boolean;
  sameDepartment: boolean;
  isLikelyDuplicate: boolean;
}

export interface DuplicatePair {
  pairId: string;
  primary: Complaint;
  secondary: Complaint;
  similarityPercent: number;
  sharedKeywords: string[];
  sameWard: boolean;
  isLikelyDuplicate: boolean;
}

function normalizeToken(token: string): string {
  if (token.length > 5 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.length > 4 && token.endsWith('es') && /(shes|ches|xes|zes|ses)$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.length > 4 && token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function normalizeLocation(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token))
    .map(normalizeToken);
}

function buildFrequencyMap(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const token of tokens) {
    map.set(token, (map.get(token) ?? 0) + 1);
  }
  return map;
}

function cosineSimilarity(tokensA: string[], tokensB: string[]): { score: number; shared: string[] } {
  if (tokensA.length === 0 || tokensB.length === 0) {
    return { score: 0, shared: [] };
  }
  const mapA = buildFrequencyMap(tokensA);
  const mapB = buildFrequencyMap(tokensB);

  let dot = 0;
  let magA = 0;
  let magB = 0;
  const shared: string[] = [];

  for (const [token, countA] of mapA.entries()) {
    magA += countA * countA;
    const countB = mapB.get(token);
    if (countB) {
      dot += countA * countB;
      shared.push(token);
    }
  }
  for (const countB of mapB.values()) {
    magB += countB * countB;
  }

  if (magA === 0 || magB === 0) return { score: 0, shared: [] };
  return {
    score: dot / (Math.sqrt(magA) * Math.sqrt(magB)),
    shared: shared.slice(0, 6),
  };
}

function isWardKnown(ward?: string): boolean {
  const cleaned = (ward ?? '').trim().toLowerCase();
  return cleaned.length > 2 && cleaned !== 'unverified' && cleaned !== 'unknown';
}

export function computePairSimilarity(
  input: { title: string; description: string; location: string; department?: string },
  existing: Complaint
): { similarityPercent: number; sharedKeywords: string[]; sameWard: boolean; sameDepartment: boolean } {
  const inputTokens = tokenizeText(`${input.title} ${input.title} ${input.description} ${input.location}`);
  const existingWardForTokens = isWardKnown(existing.ward) ? existing.ward : '';
  const existingTokens = tokenizeText(
    `${existing.title} ${existing.title} ${existing.description} ${existing.location} ${existingWardForTokens} ${existing.subCategory}`
  );

  const { score, shared } = cosineSimilarity(inputTokens, existingTokens);

  const locA = normalizeLocation(input.location);
  const existingLoc = normalizeLocation(existing.location);
  const knownWard = isWardKnown(existing.ward);
  const normalizedWard = knownWard ? normalizeLocation(existing.ward) : '';
  const wardTokens = knownWard ? tokenizeText(existing.ward) : [];
  const sameWard =
    locA.length > 3 &&
    ((existingLoc.length > 3 && (locA.includes(existingLoc) || existingLoc.includes(locA))) ||
      (knownWard &&
        (locA.includes(normalizedWard) ||
          wardTokens.some((wt) => wt.length >= 4 && locA.includes(wt)))));

  const sameDepartment = Boolean(input.department && input.department === existing.department);

  // Weighted composite score capped at 99%
  let combined = score * 0.78 + (sameWard ? 0.16 : 0) + (sameDepartment ? 0.08 : 0);
  if (shared.length >= 4 && sameWard) {
    combined = Math.max(combined, 0.74);
  }
  const similarityPercent = Math.min(99, Math.round(combined * 100));

  return {
    similarityPercent,
    sharedKeywords: shared,
    sameWard,
    sameDepartment,
  };
}

export function findSimilarComplaints(
  input: {
    title: string;
    description: string;
    location: string;
    department?: string;
    excludeId?: string;
    dataSource?: 'demo' | 'real';
  },
  complaints: Complaint[],
  minThreshold = 32
): SimilarityCandidate[] {
  if (`${input.title} ${input.description}`.trim().length < 10) return [];

  const results: SimilarityCandidate[] = [];
  for (const complaint of complaints) {
    if (input.excludeId && complaint.id === input.excludeId) continue;
    // Never cross-match real complaints against demo records
    if (input.dataSource && complaint.dataSource !== input.dataSource) continue;
    const { similarityPercent, sharedKeywords, sameWard, sameDepartment } = computePairSimilarity(input, complaint);
    if (similarityPercent >= minThreshold) {
      results.push({
        complaint,
        similarityPercent,
        sharedKeywords,
        sameWard,
        sameDepartment,
        isLikelyDuplicate: similarityPercent >= 62 || (similarityPercent >= 50 && sameWard),
      });
    }
  }

  return results.sort((a, b) => b.similarityPercent - a.similarityPercent).slice(0, 6);
}

export function findAllDuplicatePairs(complaints: Complaint[], minThreshold = 48): DuplicatePair[] {
  const pairs: DuplicatePair[] = [];
  for (let i = 0; i < complaints.length; i++) {
    for (let j = i + 1; j < complaints.length; j++) {
      const a = complaints[i];
      const b = complaints[j];
      // Strictly compare real-with-real and demo-with-demo only
      if (a.dataSource !== b.dataSource) continue;
      const wardPart = isWardKnown(a.ward) ? ` ${a.ward}` : '';
      const { similarityPercent, sharedKeywords, sameWard } = computePairSimilarity(
        {
          title: a.title,
          description: a.description,
          location: `${a.location}${wardPart}`,
          department: a.department,
        },
        b
      );
      if (similarityPercent >= minThreshold) {
        pairs.push({
          pairId: `${a.id}__${b.id}`,
          primary: a,
          secondary: b,
          similarityPercent,
          sharedKeywords,
          sameWard,
          isLikelyDuplicate: similarityPercent >= 62 || (similarityPercent >= 52 && sameWard),
        });
      }
    }
  }
  return pairs.sort((x, y) => y.similarityPercent - x.similarityPercent);
}
