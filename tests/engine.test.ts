import {describe,it,expect} from 'vitest';
import {grade,nextReview,recommend,currentDay} from '../packages/exam-engine';
import {AssessmentResult} from '../packages/shared/schema';
import {exercises} from '../apps/server/store';
import {validateContent} from '../scripts/validate-content';
import {plan,lessons} from '../content/study';

describe('assessment engine',()=>{
  it('grades by full key, normalizes case and spaces, not spelling',()=>{
    const e=exercises[0];const answers=Object.fromEntries(e.questions.map(q=>[q.id,`  ${q.answers[0].toUpperCase()}  `]));
    expect(grade(e,answers).percent).toBe(100);answers.r6='unpaid overtim';expect(grade(e,answers).correct).toBe(e.questions.length-1);
  });
  it('counts unanswered questions as incorrect',()=>{expect(grade(exercises[0],{}).correct).toBe(0);});
  it('does not invent objective grades for writing',()=>{expect(grade(exercises.find(e=>e.skill==='writing')!,{}).percent).toBeNull();});
});
describe('learning algorithms',()=>{
  it('caps days within plan',()=>{expect(currentDay('2026-10-28',Date.parse('2026-10-27'))).toBe(1);expect(currentDay('2026-10-28',Date.parse('2027-01-01'))).toBe(14);});
  it('schedules 1,3,7 and resets after failure',()=>{
    const now='2026-10-28T00:00:00.000Z',end='2026-11-10T00:00:00.000Z';
    expect(nextReview(0,true,now,end).due).toBe('2026-10-29T00:00:00.000Z');
    expect(nextReview(1,true,now,end).due).toBe('2026-10-31T00:00:00.000Z');
    expect(nextReview(2,true,now,end).mastered).toBe(true);
    expect(nextReview(2,false,now,end).streak).toBe(0);
  });
  it('never schedules past exam or into the past after exam',()=>{
    expect(nextReview(2,true,'2026-11-09T00:00:00Z','2026-11-10T00:00:00Z').due).toBe('2026-11-10T00:00:00.000Z');
    expect(nextReview(2,true,'2026-11-12T00:00:00Z','2026-11-10T00:00:00Z').due).toBe('2026-11-12T00:00:00.000Z');
  });
  it('recommends all four skills with explicit no-audio gap',()=>{
    const r=recommend(exercises,[{skill:'reading',percent:90}]);expect(r).toHaveLength(4);expect(r[0].exerciseId).toBe('reading-replication');expect(r[2].exerciseId).toBeNull();
  });
  it('provides every skill daily with plausible time budget',()=>{
    expect(plan).toHaveLength(14);for(const p of plan){expect(new Set(p.tasks.map(t=>t.skill)).size).toBe(4);expect(p.tasks.reduce((s,t)=>s+t.minutes,0)).toBeLessThanOrEqual(p.minutes);}expect(lessons).toHaveLength(8);
  });
});
describe('content quality gate',()=>{
  it('validates current practice pack',()=>{expect(validateContent(false)).toMatchObject({ok:true,practiceExercises:7});});
  it('accepts 30 complete exams with 15 reusable Listening sections',()=>{expect(validateContent(true)).toMatchObject({ok:true,readingDraftSections:30,listeningDraftSections:15,writingSpeakingDraftPairs:30,completeExams:30});});
});
describe('review schema',()=>{
  it('rejects unknown root fields and incomplete structures',()=>{expect(AssessmentResult.safeParse({schemaVersion:'1.0',secret:'x'}).success).toBe(false);});
});
