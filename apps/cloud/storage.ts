import {S3Client,HeadObjectCommand,GetObjectCommand,DeleteObjectCommand,PutObjectCommand} from '@aws-sdk/client-s3';
import {createPresignedPost} from '@aws-sdk/s3-presigned-post';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {awsCredentialsProvider} from '@vercel/oidc-aws-credentials-provider';
import type {CloudConfig} from './config.js';
import {CloudError,hash} from './utils.js';
export interface Objects {
  upload(key:string,mime:string,bytes:number,checksum:string):Promise<unknown>;
  inspect(key:string):Promise<{bytes:number;mime:string;checksum:string|null}>;
  read(key:string):Promise<Buffer>;url(key:string):Promise<string>;
  put(key:string,mime:string,data:Buffer):Promise<void>;delete(key:string):Promise<void>;
}
export class S3Objects implements Objects {
  client:S3Client;
  constructor(public config:CloudConfig){
    const credentials=config.AWS_ROLE_ARN&&!config.S3_ENDPOINT
      ?awsCredentialsProvider({roleArn:config.AWS_ROLE_ARN})
      :config.S3_ACCESS_KEY_ID&&config.S3_SECRET_ACCESS_KEY
        ?{accessKeyId:config.S3_ACCESS_KEY_ID,secretAccessKey:config.S3_SECRET_ACCESS_KEY}:undefined;
    this.client=new S3Client({region:config.AWS_REGION,endpoint:config.S3_ENDPOINT,forcePathStyle:!!config.S3_ENDPOINT,credentials});
  }
  bucket(){if(!this.config.S3_BUCKET_NAME)throw new CloudError('Object storage не настроен',503);return this.config.S3_BUCKET_NAME;}
  async upload(key:string,mime:string,bytes:number,checksum:string){
    return createPresignedPost(this.client,{Bucket:this.bucket(),Key:key,Expires:120,Fields:{'Content-Type':mime,'x-amz-checksum-algorithm':'SHA256','x-amz-checksum-sha256':Buffer.from(checksum,'hex').toString('base64')},Conditions:[['content-length-range',bytes,bytes],['eq','$Content-Type',mime],['eq','$x-amz-checksum-sha256',Buffer.from(checksum,'hex').toString('base64')],['eq','$x-amz-checksum-algorithm','SHA256']]});
  }
  async inspect(key:string){const r=await this.client.send(new HeadObjectCommand({Bucket:this.bucket(),Key:key,ChecksumMode:'ENABLED'}));return {bytes:r.ContentLength??0,mime:r.ContentType??'',checksum:r.ChecksumSHA256?Buffer.from(r.ChecksumSHA256,'base64').toString('hex'):null};}
  async read(key:string){const r=await this.client.send(new GetObjectCommand({Bucket:this.bucket(),Key:key}));return Buffer.from(await r.Body!.transformToByteArray());}
  async url(key:string){return getSignedUrl(this.client,new GetObjectCommand({Bucket:this.bucket(),Key:key}),{expiresIn:60});}
  async put(key:string,mime:string,data:Buffer){await this.client.send(new PutObjectCommand({Bucket:this.bucket(),Key:key,Body:data,ContentType:mime,ChecksumSHA256:Buffer.from(hash(data),'hex').toString('base64')}));}
  async delete(key:string){await this.client.send(new DeleteObjectCommand({Bucket:this.bucket(),Key:key}));}
}
