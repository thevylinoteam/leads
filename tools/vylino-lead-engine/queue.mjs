// Development-only queue state machine; caller must persist each transition transactionally and authenticate reviewers.
function enqueue(state, raw, now, reviewLead) {
 const v=reviewLead(raw,now);
 if(!v.key||!v.sourceUrl||v.priority==="hold")return {result:"held",reasons:v.reasons};
 const match=state.items.find(x=>x.key===v.key||x.url===v.sourceUrl);
 if(match)return {result:"duplicate",id:match.id};
 const row={id:String(state.nextId++),key:v.key,url:v.sourceUrl,raw,priority:v.priority,status:v.priority==="pending-alert"?"pending-alert":"review",createdAt:now,attempts:0};
 state.items.push(row);return {result:"queued",id:row.id};
}

function approve(row,now,reviewLead,actor){
 if(!row||row.status!=="review"||typeof actor!=="string"||!actor.trim())throw Error("Approval not allowed");
 const v=reviewLead(row.raw,now);
 if(!["high","review"].includes(v.priority)||v.contactAllowed!==true||v.reasons.length)throw Error("Revalidation failed");
 row.status="approved";row.approvedBy=actor;row.approvedAt=now;return row;
}

function prepare(row,now,reviewLead,crmPayload){
 if(!row||row.status!=="approved"||!row.approvedBy)throw Error("Not approved");
 const v=reviewLead(row.raw,now);
 if(v.key!==row.key||v.sourceUrl!==row.url)throw Error("Identity changed");
 const payload=crmPayload(v,true);
 row.status="sending";row.attempts++;row.lastAttempt=now;return payload;
}

function settle(row,outcome){
 if(row.status!=="sending")throw Error("Not sending");
 if(outcome.kind==="confirmed"&&typeof outcome.id==="string"&&outcome.id){row.status="delivered";row.crmId=outcome.id;}
 else if(outcome.kind==="definite-rejection")row.status="blocked";
 else row.status="reconcile";
 return row.status;
}

function recover(state){for(const row of state.items)if(row.status==="sending")row.status="reconcile";return state;}

function reconcile(row,matchIds,verified){
 if(row.status!=="reconcile"||verified!==true||!Array.isArray(matchIds))throw Error("Reconciliation requires evidence");
 if(matchIds.length===1&&typeof matchIds[0]==="string"&&matchIds[0]){row.crmId=matchIds[0];row.status="delivered";}
 else if(matchIds.length>1)row.status="conflict";
 // zero matches is not proof an ambiguous write failed; keep held for manual resolution
 return row.status;
}

async function deliver(payload,send,verify){
 try{
 const r=await send(payload);
 if(!r||typeof r.status!=="number")return {kind:"ambiguous"};
 if(r.status===401||r.status===403||r.status===422||r.status===400)return {kind:"definite-rejection"};
 if(r.status<200||r.status>=300||typeof r.id!=="string"||!r.id)return {kind:"ambiguous"};
 const checked=await verify(r.id,payload);
 return checked===true?{kind:"confirmed",id:r.id}:{kind:"ambiguous"};
 }catch{return {kind:"ambiguous"};}
}

export {enqueue,approve,prepare,settle,recover,reconcile,deliver};
