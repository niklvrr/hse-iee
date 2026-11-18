import {z} from 'zod';
import data from '../../content/practice.json' with {type:'json'};
import {Exercise} from './schema.js';
export const exercises=z.array(Exercise).parse(data);
export {plan,lessons} from '../../content/study.js';
export const contentStatus={completeExams:7,requiredExams:30,localAudio:0,streamedAudio:21,status:'PARTIALLY COMPLETE'};
