import { z } from 'zod';

export const Skill = z.enum(['reading', 'writing', 'listening', 'speaking']);
export type Skill = z.infer<typeof Skill>;
export const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/);
export const Question = z.object({
  id: Id, type: z.enum(['tfng', 'choice', 'completion', 'matching']),
  prompt: z.string().min(5), options: z.array(z.string().min(1)).optional(),
  answers: z.array(z.string().min(1)).min(1), explanation: z.string().min(20),
  evidence: z.string().min(5), category: z.string().min(1), maxWords: z.number().int().positive().optional(),
});
export const Exercise = z.object({
  id: Id, version: z.literal(1), skill: Skill, title: z.string().min(3),
  sourceId: Id, difficulty: z.enum(['B1', 'B1–B2', 'B2']), minutes: z.number().positive(),
  kind: z.literal('practice'), instructions: z.string().min(10),
  passage: z.string().optional(), questions: z.array(Question).default([]),
  chart: z.array(z.object({ name: z.string(), earlier: z.number(), later: z.number() })).optional(),
  chartLabel: z.string().optional(), modelAnswer: z.string().optional(),
  chartData: z.object({chartType:z.string(),unit:z.string(),categories:z.array(z.string()),series:z.array(z.object({name:z.string(),values:z.array(z.number())}))}).optional(),
  reviewOnly: z.literal(true).optional(),
  audioPath: z.string().optional(), transcript: z.string().optional(),
  preparationSeconds: z.number().int().nonnegative().default(0),
});
export type Exercise = z.infer<typeof Exercise>;
export const AnswerMap = z.record(z.string(), z.string().max(50000));
export const SaveAttempt = z.object({
  revision: z.number().int().nonnegative(), answers: AnswerMap,
  transcript: z.string().max(50000).default(''),
  transcriptSource: z.enum(['manual', 'agent', 'browser', 'none']).default('none'),
});
export const Criterion = z.object({
  name: z.enum(['content', 'coherence', 'lexical_range', 'grammar', 'fluency', 'pronunciation', 'accuracy']),
  status: z.enum(['assessed', 'not_assessed']), score: z.number().min(0).max(10).nullable(),
  feedback: z.string().min(1).max(10000),
}).strict().refine(c => c.status === 'assessed' ? c.score !== null : c.score === null, 'Score/status mismatch');
export const AssessmentResult = z.object({
  schemaVersion: z.literal('1.0'), jobId: Id, submissionId: Id,
  contextHash: z.string().regex(/^[a-f0-9]{64}$/), section: Skill,
  status: z.literal('completed'), audioAnalyzed: z.boolean(),
  assessment: z.object({
    overall: z.number().min(0).max(10).nullable(),
    criteria: z.array(Criterion).min(1).max(6),
    strengths: z.array(z.string().max(10000)).max(50),
    issues: z.array(z.string().max(10000)).max(100),
    recommendations: z.array(z.string().max(10000)).max(50),
    improvedExample: z.string().max(50000).nullable(), confidence: z.number().min(0).max(1).nullable(),
    limitations: z.array(z.string().max(10000)).min(1).max(50),
  }).strict(),
  reviewer: z.object({ type: z.enum(['agent', 'chatgpt', 'human']), model: z.string().max(100).nullable() }).strict(),
}).strict().superRefine((r, ctx) => {
  const names = r.assessment.criteria.map(c => c.name);
  if (new Set(names).size !== names.length) ctx.addIssue({ code: 'custom', message: 'Duplicate criteria' });
  if (r.section === 'speaking' && !names.includes('accuracy')) {
    for (const name of ['fluency', 'pronunciation']) {
      const c = r.assessment.criteria.find(c => c.name === name);
      if (!c || (!r.audioAnalyzed && c.status !== 'not_assessed')) ctx.addIssue({ code: 'custom', message: `${name}: audio required or not_assessed` });
    }
    if (!r.audioAnalyzed && r.assessment.overall !== null) ctx.addIssue({ code: 'custom', message: 'No speaking overall without audio analysis' });
  } else if (r.audioAnalyzed) ctx.addIssue({ code: 'custom', message: 'This report does not assess a spoken response' });
});
export type AssessmentResult = z.infer<typeof AssessmentResult>;
export const Settings = z.object({
  name: z.string().trim().min(1).max(80).default('Студент'),
  goal: z.number().int().min(1).max(10).default(7),
  dailyMinutes: z.number().int().min(120).max(180).default(150),
  startDate: z.iso.date(), theme: z.enum(['light', 'dark']).default('light'),
  aiEnabled: z.boolean().default(true),
});
export type Settings = z.infer<typeof Settings>;
