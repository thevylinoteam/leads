import {readFileSync} from 'node:fs';
import {openStore} from './store.mjs';
import {reviewLead,crmPayload} from './core.mjs';
import {enqueue,approve,prepare,settle,deliver,recover} from './queue.mjs';
import {espoClient} from './espo.mjs';

const [action,arg]=process.argv.slice(2), now=new Date().toISOString();
const db=openStore(process.env.VYLINO_QUEUE_DB);
const row=(state,id)=>{const r=state.items.find(x=>x.id===id);if(!r)throw Error('Unknown queue ID');return r;};
const output=x=>console.log(JSON.stringify(x,null,2));
try{
 if(action==='ingest'){
  const raw=JSON.parse(readFileSync(arg,'utf8'));
  if(!Array.isArray(raw)||raw.length>1000)throw Error('Expected up to 1000 review records');
  const results=db.transaction(s=>raw.map(x=>enqueue(s,x,now,reviewLead)));
  output(results);
 }else if(action==='status'){
  const counts={};for(const r of db.read().items)counts[r.status]=(counts[r.status]||0)+1;
  output(counts);
 }else if(action==='approve'){
  if(!process.env.VYLINO_REVIEWER)throw Error('Authenticated local operator must set reviewer');
  output(db.transaction(s=>{const r=approve(row(s,arg),now,reviewLead,process.env.VYLINO_REVIEWER);return {id:r.id,status:r.status};}));
 }else if(action==='health'){
  const c=espoClient({base:process.env.VYLINO_ESPO_BASE,key:process.env.VYLINO_ESPO_KEY});
  const ok=await c.health();output({healthy:ok});if(!ok)process.exitCode=1;
 }else if(action==='send-staging'){
  if(process.env.VYLINO_STAGING_APPROVED!=='YES'||!process.env.VYLINO_STAGING_HOST||process.env.VYLINO_ESPO_BASE!=='https://'+process.env.VYLINO_STAGING_HOST)throw Error('Explicit staging host and approval required');
  const c=espoClient({base:process.env.VYLINO_ESPO_BASE,key:process.env.VYLINO_ESPO_KEY,allowWrite:true});
  if(!await c.health())throw Error('CRM health check failed');
  const payload=db.transaction(s=>prepare(row(s,arg),now,reviewLead,crmPayload));
  const outcome=await deliver(payload,c.send,c.verify);
  output(db.transaction(s=>({id:arg,status:settle(row(s,arg),outcome)})));
 }else if(action==='recover-offline'){
  if(process.env.VYLINO_ALL_WORKERS_STOPPED!=='YES')throw Error('Stop all workers before recovery');
  db.transaction(recover);output({recovered:true});
 }else throw Error('Commands: ingest, status, approve, health, send-staging, recover-offline');
}catch(e){console.error('Operation failed; inspect private logs and queue state.');process.exitCode=1;}finally{db.close();}
