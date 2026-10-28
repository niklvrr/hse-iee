import {createHash,createHmac,randomBytes} from 'node:crypto';
export class CloudError extends Error {constructor(message:string,public status=400,public code='request_error',public details?:unknown){super(message);}}
export const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export const secretHash=(value:string,secret:string)=>createHmac('sha256',secret).update(value).digest('hex');
export const random=()=>randomBytes(32).toString('base64url');
export function canonical(value:any):string{return JSON.stringify(sort(value));}
function sort(value:any):any{return Array.isArray(value)?value.map(sort):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,sort(value[k])])):value;}
export const digest=(value:unknown)=>hash(canonical(value));
