import {z} from 'zod';
import {AssessmentResult,Exercise,SaveAttempt,Settings} from '../packages/shared/schema';
import {atomic,root} from '../apps/server/store';
import path from 'node:path';
for(const [name,schema] of Object.entries({ 'assessment-result':AssessmentResult,exercise:Exercise,'save-attempt':SaveAttempt,settings:Settings })){
  atomic(path.join(root,'agents/schemas',`${name}.json`),z.toJSONSchema(schema,{unrepresentable:'any'}));
}
console.log('Schemas exported. Cross-field and context checks are additionally enforced by the backend.');
