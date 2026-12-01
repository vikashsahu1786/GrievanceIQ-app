import 'dotenv/config';
import express, { Express, NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

export const DEPARTMENTS = [
  'Water & Sanitation',
  'Power & Streetlights',
  'Roads & Infrastructure',
  'Public Transit & Mobility',
  'Healthcare & Clinics',
  'Billing & Municipal Tax',
] as const;

const VALID_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
const VALID_SENTIMENTS = ['Calm', 'Concerned', 'Frustrated', 'Urgent'] as const;
const VALID_CLUSTER_SEVERITIES = ['Medium', 'High', 'Critical'] as const;

const DEMO_AI_DISCLAIMER =
  'AI-Generated Demo Analysis — Advisory output produced by Gemini for human review; verify against field operations records before enforcement.';
const REAL_AI_DISCLAIMER =
  'AI Advisory Analysis (Real Complaint Data) — Advisory output produced by Gemini from PII-redacted text; original location, ward, and department are preserved for human review.';

export interface GeminiLikeClient {
  models: {
    generateContent: (params: Record<string, unknown>) => Promise<{ text?: string }>;
  };
}

export interface CreateAppOptions {
  geminiClientFactory?: () => GeminiLikeClient;
  disableRateLimit?: boolean;
  rateLimitMaxPerMinute?: number;
}

function getDefaultGeminiClient(): GeminiLikeClient {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  }) as unknown as GeminiLikeClient;
}

export function redactSensitiveText(input: string): string {
  if (!input) return '';
  return input
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ACCOUNT]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]')
    .replace(
      /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b|\b\d{5}[\s.-]\d{5}\b|\b[6-9]\d{9}\b|\b\d{10}\b)/g,
      '[REDACTED_PHONE]'
    );
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const message = err instanceof Error ? err.message : '';
      const nonRetryableConfig =
        message.includes('GEMINI_API_KEY') ||
        message.includes('API_KEY_INVALID') ||
        status === 400 ||
        status === 401 ||
        status === 403 ||
        status === 404;
      const retryable = !nonRetryableConfig && (status === 429 || status >= 500 || status === 0);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

export function formatApiError(err: unknown): { status: number; error: string; code: string } {
  const message = err instanceof Error ? err.message : 'Unexpected AI service error.';
  if (message.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      error: 'AI analysis service is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.',
      code: 'API_KEY_MISSING',
    };
  }
  if (message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      error: 'Gemini API authentication failed. Please verify the API key in Settings > Secrets.',
      code: 'API_KEY_INVALID',
    };
  }
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'AI analysis quota temporarily reached. Please wait a moment and retry.',
      code: 'QUOTA_EXHAUSTED',
    };
  }
  if (err instanceof SyntaxError) {
    return {
      status: 502,
      error: 'AI service returned malformed JSON output. Please retry.',
      code: 'AI_INVALID_JSON',
    };
  }
  return {
    status: 502,
    error: `AI analysis request failed: ${message}`,
    code: 'AI_UPSTREAM_ERROR',
  };
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const getGeminiClient = options.geminiClientFactory ?? getDefaultGeminiClient;
  const maxPerMinute = options.rateLimitMaxPerMinute ?? 30;
  const rateBuckets = new Map<string, number[]>();

  app.disable('x-powered-by');

  // Baseline security headers (iframe-compatible; omits X-Frame-Options)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Clean JSON syntax error handling
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request payload.', code: 'INVALID_JSON' });
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload exceeds 1 MB limit.', code: 'PAYLOAD_TOO_LARGE' });
      return;
    }
    next(err);
  });

  // Lightweight sliding-window rate limiter for AI routes
  const aiRateLimit = (req: Request, res: Response, next: NextFunction) => {
    if (options.disableRateLimit) {
      next();
      return;
    }
    const key = req.ip || 'local';
    const now = Date.now();
    const windowStart = now - 60_000;
    const recent = (rateBuckets.get(key) ?? []).filter((ts) => ts > windowStart);
    if (recent.length >= maxPerMinute) {
      res.status(429).json({
        error: 'Too many AI analysis requests. Please wait a minute and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'GrievanceIQ API',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      model: MODEL_NAME,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ai/analyze-complaint', aiRateLimit, async (req: Request, res: Response) => {
    try {
      const { title, description, location, incidentDate, userDepartment, existingComplaints, dataSource } =
        req.body ?? {};

      if (typeof title !== 'string' || title.trim().length < 5) {
        res.status(400).json({ error: 'Complaint title must be at least 5 characters.', code: 'VALIDATION_ERROR' });
        return;
      }
      if (typeof description !== 'string' || description.trim().length < 15) {
        res.status(400).json({ error: 'Complaint description must be at least 15 characters.', code: 'VALIDATION_ERROR' });
        return;
      }
      if (typeof location !== 'string' || location.trim().length < 2) {
        res.status(400).json({ error: 'Location / ward is required.', code: 'VALIDATION_ERROR' });
        return;
      }

      const resolvedSource = dataSource === 'real' ? 'real' : 'demo';
      const safeTitle = redactSensitiveText(title.trim().slice(0, 200));
      const safeDescription = redactSensitiveText(description.trim().slice(0, 2500));
      const safeLocation = redactSensitiveText(location.trim().slice(0, 160));
      const safeDate = typeof incidentDate === 'string' ? incidentDate.slice(0, 32) : '';

      const referenceRecords = Array.isArray(existingComplaints)
        ? existingComplaints.slice(0, 35).map((item: Record<string, unknown>) => ({
            id: String(item?.id ?? '').slice(0, 32),
            title: redactSensitiveText(String(item?.title ?? '').slice(0, 140)),
            description: redactSensitiveText(String(item?.description ?? '').slice(0, 280)),
            department: String(item?.department ?? '').slice(0, 60),
            location: redactSensitiveText(String(item?.location ?? '').slice(0, 100)),
            status: String(item?.status ?? '').slice(0, 24),
            createdAt: String(item?.createdAt ?? '').slice(0, 32),
          }))
        : [];

      const validReferenceIds = new Set(referenceRecords.map((r) => r.id).filter(Boolean));
      const ai = getGeminiClient();

      const prompt = `Analyze the following anonymized public-service complaint for GrievanceIQ.

NEW COMPLAINT (PII REDACTED):
- Title: ${safeTitle}
- Exact User Location: ${safeLocation}
- Incident Date: ${safeDate || 'Not specified'}
- Reporter Suggested Department: ${typeof userDepartment === 'string' && userDepartment ? userDepartment : 'Auto-detect'}
- Description: ${safeDescription}

EXISTING RECENT COMPLAINTS OF THE SAME DATA TIER FOR DUPLICATE & PATTERN COMPARISON (JSON):
${JSON.stringify(referenceRecords)}

INSTRUCTIONS:
1. Categorize into EXACTLY one of these departments: ${DEPARTMENTS.join(', ')}. If the reporter explicitly suggested a valid department, respect it unless clearly unrelated.
2. NEVER guess, rename, or remap the user's location or ward to any other city, ward, or sector (for example, never map an unverified address into a demo sector). If the ward is Unverified or Unknown, refer only to the exact user-provided location.
3. Identify a crisp sub-category, priority (Low, Medium, High, Critical), sentiment (Calm, Concerned, Frustrated, Urgent), and realistic SLA target in hours (e.g. 12, 24, 48, 72, 120).
4. Compare ONLY against EXISTING RECENT COMPLAINTS provided above (if the array is empty, return an empty similarComplaints array). Only include genuinely related records (similarityPercent >= 45).
5. Identify the most probable systemic root cause and provide 2 to 4 concrete supporting evidence points referencing the complaint details and any matching complaint IDs.
6. Generate 2 to 3 actionable preventive solutions designed to eliminate recurring complaints (specify timeframe, actionType such as Engineering, Process, Policy, or Monitoring, clear description, and measurable expectedImpact).
Keep all prose concise, objective, and practical for municipal operations managers.`;

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are GrievanceIQ, a civic and enterprise service-delivery root-cause analyst. Never invent personal data. Always return strictly valid JSON conforming to the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                department: {
                  type: Type.STRING,
                  description: `Must be one of: ${DEPARTMENTS.join(', ')}`,
                },
                subCategory: { type: Type.STRING },
                priority: { type: Type.STRING, description: 'Low, Medium, High, or Critical' },
                sentiment: { type: Type.STRING, description: 'Calm, Concerned, Frustrated, or Urgent' },
                slaHours: { type: Type.INTEGER },
                summary: { type: Type.STRING },
                keywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                similarComplaints: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      similarityPercent: { type: Type.INTEGER },
                      reason: { type: Type.STRING },
                      isLikelyDuplicate: { type: Type.BOOLEAN },
                    },
                    required: ['id', 'similarityPercent', 'reason', 'isLikelyDuplicate'],
                  },
                },
                rootCause: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    confidenceNote: { type: Type.STRING },
                    supportingEvidence: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['title', 'explanation', 'confidenceNote', 'supportingEvidence'],
                },
                preventiveSolutions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      timeframe: { type: Type.STRING },
                      actionType: { type: Type.STRING },
                      description: { type: Type.STRING },
                      expectedImpact: { type: Type.STRING },
                    },
                    required: ['title', 'timeframe', 'actionType', 'description', 'expectedImpact'],
                  },
                },
              },
              required: [
                'department',
                'subCategory',
                'priority',
                'sentiment',
                'slaHours',
                'summary',
                'keywords',
                'similarComplaints',
                'rootCause',
                'preventiveSolutions',
              ],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Model returned an empty response.');
      }

      const parsed = JSON.parse(rawText);
      const validDept = (DEPARTMENTS as readonly string[]).includes(parsed.department)
        ? parsed.department
        : DEPARTMENTS[0];
      const validPriority = (VALID_PRIORITIES as readonly string[]).includes(parsed.priority)
        ? parsed.priority
        : 'Medium';
      const validSentiment = (VALID_SENTIMENTS as readonly string[]).includes(parsed.sentiment)
        ? parsed.sentiment
        : 'Concerned';
      const parsedSla = Number(parsed.slaHours);
      const validSlaHours =
        Number.isFinite(parsedSla) && parsedSla > 0 ? Math.max(4, Math.min(720, Math.round(parsedSla))) : 48;

      const validatedSimilar = Array.isArray(parsed.similarComplaints)
        ? parsed.similarComplaints
            .filter((item: Record<string, unknown>) => item && validReferenceIds.has(String(item.id ?? '')))
            .map((item: Record<string, unknown>) => ({
              id: String(item.id),
              similarityPercent: Math.max(0, Math.min(100, Math.round(Number(item.similarityPercent) || 0))),
              reason: String(item.reason ?? 'Related issue characteristics'),
              isLikelyDuplicate: Boolean(item.isLikelyDuplicate),
            }))
        : [];

      const rawRootCause =
        parsed.rootCause && typeof parsed.rootCause === 'object' ? parsed.rootCause : {};
      const validatedRootCause = {
        title: String(rawRootCause.title ?? 'Systemic Service Issue Requiring Field Verification'),
        explanation: String(rawRootCause.explanation ?? ''),
        confidenceNote: String(rawRootCause.confidenceNote ?? 'Advisory hypothesis — verify via field inspection.'),
        supportingEvidence: Array.isArray(rawRootCause.supportingEvidence)
          ? rawRootCause.supportingEvidence.map(String).filter(Boolean)
          : [],
      };

      const validatedSolutions = Array.isArray(parsed.preventiveSolutions)
        ? parsed.preventiveSolutions.map((sol: Record<string, unknown>) => ({
            title: String(sol?.title ?? 'Preventive Maintenance Step'),
            timeframe: String(sol?.timeframe ?? '30 days'),
            actionType: String(sol?.actionType ?? 'Process'),
            description: String(sol?.description ?? ''),
            expectedImpact: String(sol?.expectedImpact ?? 'Reduced repeat grievances'),
          }))
        : [];

      res.json({
        department: validDept,
        subCategory: String(parsed.subCategory ?? 'General Service Issue'),
        priority: validPriority,
        sentiment: validSentiment,
        slaHours: validSlaHours,
        summary: String(parsed.summary ?? ''),
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 10) : [],
        similarComplaints: validatedSimilar,
        rootCause: validatedRootCause,
        preventiveSolutions: validatedSolutions,
        isDemoAnalysis: resolvedSource === 'demo',
        modelUsed: MODEL_NAME,
        analyzedAt: new Date().toISOString(),
        aiDisclaimer: resolvedSource === 'real' ? REAL_AI_DISCLAIMER : DEMO_AI_DISCLAIMER,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.error, code: formatted.code });
    }
  });

  app.post('/api/ai/root-cause-synthesis', aiRateLimit, async (req: Request, res: Response) => {
    try {
      const { department, complaints, dataSource } = req.body ?? {};
      if (!Array.isArray(complaints) || complaints.length === 0) {
        res.status(400).json({ error: 'At least one complaint is required for pattern synthesis.', code: 'VALIDATION_ERROR' });
        return;
      }

      const resolvedSource = dataSource === 'real' ? 'real' : 'demo';

      const safeList = complaints.slice(0, 45).map((item: Record<string, unknown>) => ({
        id: String(item?.id ?? '').slice(0, 32),
        title: redactSensitiveText(String(item?.title ?? '').slice(0, 140)),
        description: redactSensitiveText(String(item?.description ?? '').slice(0, 320)),
        department: String(item?.department ?? '').slice(0, 60),
        subCategory: String(item?.subCategory ?? '').slice(0, 80),
        location: redactSensitiveText(String(item?.location ?? '').slice(0, 100)),
        status: String(item?.status ?? '').slice(0, 24),
        priority: String(item?.priority ?? '').slice(0, 24),
        createdAt: String(item?.createdAt ?? '').slice(0, 32),
      }));

      const validComplaintIds = new Set(safeList.map((c) => c.id).filter(Boolean));
      const scopeLabel = typeof department === 'string' && department && department !== 'All' ? department : 'All Departments';
      const ai = getGeminiClient();

      const prompt = `Perform systemic recurring-pattern and root-cause synthesis across the following anonymized service complaints for scope: "${scopeLabel}".

COMPLAINTS DATASET (JSON):
${JSON.stringify(safeList)}

INSTRUCTIONS:
1. Group recurring or related complaints into 2 to 4 high-impact systemic clusters (only reference actual complaint IDs from the dataset above).
2. For each cluster, clearly identify:
   - title (specific operational issue name)
   - department (one of: ${DEPARTMENTS.join(', ')})
   - affectedLocation (exact location/corridor from input complaints; never invent demo wards)
   - complaintIds (array of real IDs from the dataset)
   - recurrencePattern (frequency & trigger pattern)
   - severity (Medium, High, or Critical)
   - rootCause (specific systemic operational/infrastructure cause)
   - supportingEvidence (2 to 4 concrete evidence citations referencing actual complaint IDs and observed facts)
   - preventivePlan (2 to 3 actionable prevention steps with category, owner, timeline, and expectedReduction)
3. Provide a 2-sentence executiveSummary highlighting the biggest opportunity to stop repeat complaints.`;

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a senior public-sector operations reliability engineer specializing in root-cause analysis (5 Whys, Ishikawa) and complaint recurrence prevention. Reference only real complaint IDs provided in the prompt.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                executiveSummary: { type: Type.STRING },
                clusters: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      department: { type: Type.STRING },
                      affectedLocation: { type: Type.STRING },
                      complaintIds: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      recurrencePattern: { type: Type.STRING },
                      severity: { type: Type.STRING },
                      rootCause: { type: Type.STRING },
                      supportingEvidence: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            complaintId: { type: Type.STRING },
                            observation: { type: Type.STRING },
                          },
                          required: ['complaintId', 'observation'],
                        },
                      },
                      preventivePlan: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            step: { type: Type.STRING },
                            category: { type: Type.STRING },
                            owner: { type: Type.STRING },
                            timeline: { type: Type.STRING },
                            expectedReduction: { type: Type.STRING },
                          },
                          required: ['step', 'category', 'owner', 'timeline', 'expectedReduction'],
                        },
                      },
                    },
                    required: [
                      'title',
                      'department',
                      'affectedLocation',
                      'complaintIds',
                      'recurrencePattern',
                      'severity',
                      'rootCause',
                      'supportingEvidence',
                      'preventivePlan',
                    ],
                  },
                },
              },
              required: ['executiveSummary', 'clusters'],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Model returned an empty synthesis response.');
      }
      const parsed = JSON.parse(rawText);

      const validatedClusters = Array.isArray(parsed.clusters)
        ? parsed.clusters.map((cluster: Record<string, unknown>) => {
            const dept = (DEPARTMENTS as readonly string[]).includes(String(cluster?.department))
              ? String(cluster.department)
              : DEPARTMENTS[0];
            const severity = (VALID_CLUSTER_SEVERITIES as readonly string[]).includes(
              String(cluster?.severity)
            )
              ? String(cluster.severity)
              : 'High';
            const ids = Array.isArray(cluster?.complaintIds)
              ? cluster.complaintIds.map(String).filter((id) => validComplaintIds.has(id))
              : [];
            const evidence = Array.isArray(cluster?.supportingEvidence)
              ? cluster.supportingEvidence
                  .filter(
                    (ev: Record<string, unknown>) =>
                      ev && (validComplaintIds.has(String(ev.complaintId ?? '')) || validComplaintIds.size === 0)
                  )
                  .map((ev: Record<string, unknown>) => ({
                    complaintId: String(ev.complaintId ?? ''),
                    observation: String(ev.observation ?? ''),
                  }))
              : [];

            return {
              title: String(cluster?.title ?? 'Identified Recurring Pattern'),
              department: dept,
              affectedLocation: String(cluster?.affectedLocation ?? 'Unverified Ward'),
              complaintIds: ids,
              recurrencePattern: String(cluster?.recurrencePattern ?? 'Recurring incident pattern'),
              severity,
              rootCause: String(cluster?.rootCause ?? ''),
              supportingEvidence: evidence,
              preventivePlan: Array.isArray(cluster?.preventivePlan)
                ? cluster.preventivePlan.map((step: Record<string, unknown>) => ({
                    step: String(step?.step ?? ''),
                    category: String(step?.category ?? 'Process'),
                    owner: String(step?.owner ?? dept),
                    timeline: String(step?.timeline ?? '30 days'),
                    expectedReduction: String(step?.expectedReduction ?? 'Estimated 40-60% fewer repeats'),
                  }))
                : [],
            };
          })
        : [];

      res.json({
        executiveSummary: String(parsed.executiveSummary ?? ''),
        clusters: validatedClusters,
        scope: scopeLabel,
        dataSource: resolvedSource,
        isDemoAnalysis: resolvedSource === 'demo',
        modelUsed: MODEL_NAME,
        generatedAt: new Date().toISOString(),
        aiDisclaimer: resolvedSource === 'real' ? REAL_AI_DISCLAIMER : DEMO_AI_DISCLAIMER,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.error, code: formatted.code });
    }
  });

  // Catch-all for unknown /api/* routes so callers receive JSON 404 instead of HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GrievanceIQ server running on http://0.0.0.0:${PORT}`);
  });
}

const isEntryPoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === __filename;

if (isEntryPoint) {
  startServer().catch((err) => {
    console.error('Failed to start GrievanceIQ server:', err);
    process.exit(1);
  });
}
