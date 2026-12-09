import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const settingsFile=process.env.FIMS_STAGE_SETTINGS;
if(!settingsFile)throw Error('Set FIMS_STAGE_SETTINGS to the private local staging settings file.');
const settings=JSON.parse(fs.readFileSync(settingsFile,'utf8'));
const target=new URL(settings.databaseUrl),app=new URL(settings.appUrl);
if(target.hostname!=='127.0.0.1'||target.port!=='55432'||target.pathname!=='/fims_stage'||app.hostname!=='127.0.0.1')throw Error('Staging runner only permits the isolated loopback database and application.');
const root=process.cwd(),env={...process.env};
// Set every local .env key explicitly so Next cannot inherit production integrations.
for(const name of ['.env','.env.local']){
 const file=path.join(root,name);if(!fs.existsSync(file))continue;
 for(const match of fs.readFileSync(file,'utf8').matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm))env[match[1]]='';
}
Object.assign(env,{NODE_ENV:'development',DATABASE_URL:settings.databaseUrl,NEXTAUTH_SECRET:settings.appSecret,NEXTAUTH_URL:settings.appUrl,PORT:app.port,FIMS_DIST_DIR:'.next-staging',FIMS_STAGE_SETTINGS:settingsFile,FIMS_BULK_EXPORT_ALLOWLIST:settings.exportAllowlist||'stage-admin',UPSTASH_REDIS_REST_URL:'http://127.0.0.1:9',UPSTASH_REDIS_REST_TOKEN:'isolated-staging',TERMII_BASE_URL:'http://127.0.0.1:9',ZORA_INTEGRATION_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'});
const args=process.argv.slice(2);
if(args[0]==='--production-build'){args.shift();env.NODE_ENV='production';env.FIMS_DIST_DIR='.next-review-release';env.AWS_REGION='us-east-1';env.AWS_ACCESS_KEY_ID='isolated-staging-disabled';env.AWS_SECRET_ACCESS_KEY='isolated-staging-disabled';env.AWS_ENDPOINT_URL='http://127.0.0.1:9';env.AWS_EC2_METADATA_DISABLED='true';}
if(!args.length)throw Error('Pass a local Node entry point and arguments.');
const child=spawn(process.execPath,args,{cwd:root,env,stdio:'inherit',windowsHide:true});
child.on('exit',code=>{process.exitCode=code??1;});
