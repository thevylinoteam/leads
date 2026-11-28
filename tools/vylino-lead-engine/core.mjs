// VYLINO lead engine V1: pure review and mapping, no network writes.
function reviewLead(raw, now) {
  const str=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
  const url=str(raw.sourceUrl,2048).replace(/#.*$/,"");
  const validUrl=/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::443)?(?:[/?][^\s]*)?$/i.test(url);
  const sourceId=str(raw.sourceId,250);
  const source=str(raw.source,80);
  const requirement=str(raw.requirement,2000);
  const evidence=str(raw.evidence,1000);
  const service=str(raw.service,100);
  const observed=str(raw.postedAt,40);
  const d=Date.parse(observed), current=Date.parse(now);
  const days=(current-d)/86400000;
  const email=str(raw.email,254).toLowerCase();
  const validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const reasons=[];
  if(!validUrl || !source || !sourceId) reasons.push("missing traceable source");
  if(!requirement || !evidence) reasons.push("missing requirement evidence");
  if(!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(observed)||!Number.isFinite(days)||days<0||days>30) reasons.push("stale or unknown posting date");
  if(raw.open!==true) reasons.push("open status not verified");
  if(raw.explicitNeed!==true) reasons.push("no confirmed buying intent");
  if(raw.serviceFit!==true || !service) reasons.push("service fit unverified");
  if(raw.suppressed===true) reasons.push("suppressed");
  if(raw.channelAllowed!==true) reasons.push("contact/application route unverified");
  if(email&&!validEmail) reasons.push("invalid email format");
  const score=(raw.explicitNeed===true?30:0)+(raw.serviceFit===true&&service?20:0)+(validUrl&&sourceId&&source&&evidence?20:0)+(Number.isFinite(days)&&days>=0&&days<=7?15:0)+(raw.open===true?10:0)+(raw.channelAllowed===true?5:0);
  const priority=reasons.length?"hold":score>=85?"high":"review";
  const key=validUrl&&source&&sourceId?source.toLowerCase()+":"+sourceId:"";
  return {key,priority,score,reasons,source,sourceUrl:url,sourceId,requirement,evidence,service,postedAt:observed,budget:str(raw.budget,120)||"Unknown",country:str(raw.country,100)||"Unknown",email:validEmail?email:"",business:str(raw.business,150),salesQualified:false,contactAllowed:raw.channelAllowed===true&&raw.suppressed!==true&&reasons.length===0};
}

function uniqueReview(items, now, knownKeys=[]) {
  const seen=new Set(knownKeys); const urls=new Set(); const accepted=[]; const held=[]; const duplicates=[];
  for(const raw of items) {
    if(!raw||typeof raw!=="object"){held.push({reasons:["invalid input"]});continue;}
    const v=reviewLead(raw,now);
    if(v.priority==="hold"){held.push(v);continue;}
    if(seen.has(v.key)||urls.has(v.sourceUrl)){duplicates.push(v);continue;}
    seen.add(v.key); urls.add(v.sourceUrl); accepted.push(v);
  }
  return {accepted,held,duplicates};
}

function crmPayload(v, approved=false) {
  if(approved!==true||v.priority==="hold"||!v.key||!v.contactAllowed) throw new Error("Lead requires review and approval");
  return {lastName:"Project enquiry",accountName:v.business||"",source:"Other",status:"New",addressCountry:v.country==="Unknown"?"":v.country,description:["Lead Engine V1", "Key: "+v.key,"Source: "+v.sourceUrl,"Posted: "+v.postedAt,"Service: "+v.service,"Budget: "+v.budget,"Requirement: "+v.requirement,"Evidence: "+v.evidence,"Score: "+v.score,"Not sales-qualified; review required."].join("\n"),...(v.email?{emailAddress:v.email}:{})};
}

function selfTest(){
 const now="2026-11-28T12:00:00Z";
 const good={source:"Project portal",sourceId:"123",sourceUrl:"https://example.com/project/123",requirement:"Need WordPress booking website",evidence:"Explicit project request",service:"WordPress",postedAt:"2026-11-27",open:true,explicitNeed:true,serviceFit:true,channelAllowed:true,business:"Example business"};
 const tests=[
 ["valid lead",()=>reviewLead(good,now).priority==="high"],
 ["unknown budget",()=>reviewLead(good,now).budget==="Unknown"],
 ["not sales qualified",()=>reviewLead(good,now).salesQualified===false],
 ["closed",()=>reviewLead({...good,open:false},now).priority==="hold"],
 ["future",()=>reviewLead({...good,postedAt:"2026-12-01"},now).priority==="hold"],
 ["stale",()=>reviewLead({...good,postedAt:"2026-10-01"},now).priority==="hold"],
 ["bad source URL",()=>reviewLead({...good,sourceUrl:"javascript:alert(1)"},now).priority==="hold"],
 ["missing evidence",()=>reviewLead({...good,evidence:""},now).priority==="hold"],
 ["speculative prospect",()=>reviewLead({...good,explicitNeed:false},now).priority==="hold"],
 ["suppression",()=>reviewLead({...good,suppressed:true},now).priority==="hold"],
 ["restricted channel",()=>reviewLead({...good,channelAllowed:false},now).priority==="hold"],
 ["invalid email",()=>reviewLead({...good,email:"bad@"},now).priority==="hold"],
 ["duplicate source",()=>uniqueReview([good,good],now).duplicates.length===1],
 ["duplicate URL",()=>uniqueReview([good,{...good,sourceId:"456"}],now).duplicates.length===1],
 ["known key",()=>uniqueReview([good],now,["project portal:123"]).duplicates.length===1],
 ["bad input",()=>uniqueReview([null],now).held.length===1],
 ["approval required",()=>{try{crmPayload(reviewLead(good,now));return false;}catch{return true;}}],
 ["payload fields",()=>{const p=crmPayload(reviewLead(good,now),true);return p.status==="New"&&p.source==="Other"&&p.description.includes("Budget: Unknown")&&!p.emailAddress;}]
 ];
 return tests.map(([name,fn])=>({name,pass:fn()}));
}

export {reviewLead,uniqueReview,crmPayload,selfTest};
