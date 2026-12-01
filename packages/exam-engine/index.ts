import type { Exercise, Skill } from '../shared/schema.js';
export const skills: Skill[] = ['reading', 'writing', 'listening', 'speaking'];
export const normalize = (s: string) => s.normalize('NFKC').trim().toLocaleLowerCase('en').replace(/\s+/g, ' ');
export function isCorrectAnswer(question:Pick<Exercise['questions'][number],'answers'|'maxWords'>,answer=''){
  const normalized=normalize(answer);
  return (!question.maxWords||normalized.split(' ').length<=question.maxWords)&&question.answers.some(key=>normalize(key)===normalized);
}
export function grade(exercise: Exercise, answers: Record<string, string>) {
  const details = exercise.questions.map(q => ({
    questionId: q.id, category: q.category,
    correct: isCorrectAnswer(q,answers[q.id]),
    expected: q.answers, explanation: q.explanation, evidence: q.evidence,
  }));
  const correct = details.filter(d => d.correct).length;
  return { correct, total: details.length, percent: details.length ? Math.round(correct / details.length * 100) : null, details };
}
export function nextReview(streak: number, success: boolean, now: string, examDate: string) {
  const nextStreak = success ? streak + 1 : 0;
  const days = success ? [1, 3, 7][Math.min(nextStreak - 1, 2)] : 1;
  const date = new Date(now); date.setUTCDate(date.getUTCDate() + days);
  return { streak: nextStreak, due: new Date(Math.max(Date.parse(now), Math.min(date.getTime(), Date.parse(examDate)))).toISOString(), mastered: nextStreak >= 3 };
}
export function recommend(exercises: Exercise[], attempts: { skill: Skill; percent: number | null }[]) {
  return skills.map(skill => {
    const scores = attempts.filter(a => a.skill === skill && a.percent !== null).map(a => a.percent!);
    const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    const target = average === null || average < 60 ? 'B1' : average < 80 ? 'B1–B2' : 'B2';
    const choices = exercises.filter(e => e.skill === skill);
    return { skill, average, reason: average === null ? 'Нет проверенных результатов: начните с диагностики.' : `Средняя точность ${Math.round(average)}%; целевая сложность ${target}.`, exerciseId: (choices.find(e => e.difficulty === target) ?? choices[0])?.id ?? null };
  });
}
export function currentDay(startDate: string, now = Date.now()) {
  return Math.max(1, Math.min(14, Math.floor((now - Date.parse(startDate)) / 86400000) + 1));
}
