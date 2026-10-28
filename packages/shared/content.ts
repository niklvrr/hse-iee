import {z} from 'zod';
import data from '../../content/practice.json';
import {Exercise} from './schema';
export const exercises=z.array(Exercise).parse(data);
export {plan,lessons} from '../../content/study';
export const contentStatus={completeExams:0,requiredExams:30,localAudio:0,status:'PARTIALLY COMPLETE'};
