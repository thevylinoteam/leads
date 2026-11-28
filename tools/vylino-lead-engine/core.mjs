// VYLINO lead engine V1: review queue and mapping only; caller must verify evidence and enforce authorization.
function canonicalSource(s) {
 if(typeof s!=="string"||s.length>2048||/[\s\\]/.test(s))return "";
 const m=s.match(/^https:\/\/([a-z0-9.-]+\.[a-z]{2,})(?::443)?(\/[^#]*)?(#.*)?$/i);
 if(!m)return "";
 const host=m[1].toLowerCase(),path=m[2]||"/";
 if(host==="mail.google.com"){
  if(!/^#(?:all|inbox|sent|label\/[^/]+)\/[a-z0-9]+$/i.test(m[3]||""))return "";
  return "https://"+host+path+(m[3]||"");
 }
 if(host==="clicks.hostinger.com")return ""; // tracking links are not stable client IDs
 return "https://"+host+path;
}

function reviewLead(raw, now) {
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return {priority:"hold",score:0,reasons:["invalid input"]};
 const str=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
 const sourceUrl=canonicalSource(raw.sourceUrl);
 const sourceId=str(raw.sourceId,250),source=str(raw.source,80),requirement=str(raw.requirement,2000),evidence=str(raw.evidence,1000),service=str(raw.service,100);
 const postedAt=str(raw.postedAt,40),date=Date.parse(postedAt),current=Date.parse(now),days=(current-date)/86400000;
 const dateValid=/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(postedAt)&&Number.isFinite(date)&&new Date(date).toISOString().slice(0,10)===postedAt.slice(0,10)&&Number.isFinite(days)&&days>=0&&days<=30;
 const email=str(raw.email,254).toLowerCase(),validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 const key=sourceUrl&&source&&sourceId?JSON.stringify([source.toLowerCase(),sourceId]):"";
 const reasons=[];
 if(!key)reasons.push("missing traceable source");
 if(!requirement||!evidence)reasons.push("missing requirement evidence");
 if(!dateValid)reasons.push("stale or unknown posting date");
 if(raw.open!==true)reasons.push("open status not verified");
 if(raw.explicitNeed!==true)reasons.push("no confirmed buying intent");
 if(raw.serviceFit!==true||!service)reasons.push("service fit unverified");
 if(raw.suppressed===true)reasons.push("suppressed");
 if(raw.channelAllowed!==true)reasons.push("contact/application route unverified");
 if(email&&!validEmail)reasons.push("invalid email format");
 const alertOnly=raw.alertOnly===true;
 if(alertOnly)reasons.push("notification only; verify original client brief");
 const score=(raw.explicitNeed===true?30:0)+(raw.serviceFit===true&&service?20:0)+(key&&evidence?20:0)+(dateValid&&days<=7?15:0)+(raw.open===true?10:0)+(raw.channelAllowed===true?5:0);
 const priority=alertOnly&&key&&dateValid&&raw.suppressed!==true?"pending-alert":reasons.length?"hold":score>=85?"high":"review";
 return {key,priority,score,reasons,source,sourceUrl,sourceId,requirement,evidence,service,postedAt,budget:str(raw.budget,120)||"Unknown",country:str(raw.country,100)||"Unknown",email:validEmail?email:"",business:str(raw.business,150),salesQualified:false,contactAllowed:reasons.length===0};
}

function uniqueReview(items,now,knownKeys=[],knownUrls=[]) {
 if(!Array.isArray(items)||!Array.isArray(knownKeys)||!Array.isArray(knownUrls))throw new Error("Invalid review batch");
 const seen=new Set(knownKeys),urls=new Set(knownUrls.map(canonicalSource).filter(Boolean)),accepted=[],held=[],duplicates=[],alerts=[];
 for(const raw of items){
  const v=reviewLead(raw,now);
  if(v.priority==="hold"){held.push(v);continue;}
  if(seen.has(v.key)||urls.has(v.sourceUrl)){duplicates.push(v);continue;}
  seen.add(v.key);urls.add(v.sourceUrl);
  (v.priority==="pending-alert"?alerts:accepted).push(v);
 }
 return {accepted,held,duplicates,alerts};
}

function crmPayload(v,approved=false) {
 if(approved!==true||!v||!["high","review"].includes(v.priority)||!v.key||v.contactAllowed!==true||!Array.isArray(v.reasons)||v.reasons.length||!canonicalSource(v.sourceUrl))throw new Error("Lead requires review and approval");
 return {lastName:"Project enquiry",accountName:v.business||"",source:"Other",status:"New",addressCountry:v.country==="Unknown"?"":v.country,description:["Lead Engine V1","Key: "+v.key,"Source: "+v.sourceUrl,"Posted: "+v.postedAt,"Service: "+v.service,"Budget: "+v.budget,"Requirement: "+v.requirement,"Evidence: "+v.evidence,"Score: "+v.score,"Not sales-qualified; review required."].join("\n"),...(v.email?{emailAddress:v.email}:{})};
}

function selfTest(){
 const now="2026-11-28T12:00:00Z";
 const good={source:"Project portal",sourceId:"123",sourceUrl:"https://example.com/project/123",requirement:"Need WordPress booking website",evidence:"Explicit project request",service:"WordPress",postedAt:"2026-11-27",open:true,explicitNeed:true,serviceFit:true,channelAllowed:true,business:"Example business"};
 const alert={source:"Hostinger notification",sourceId:"abc",sourceUrl:"https://mail.google.com/mail/u/0/#all/abc",postedAt:"2026-11-28",alertOnly:true};
 const blocked=(v)=>{try{crmPayload(v,true);return false;}catch{return true;}};
 const tests=[
 ["valid lead",()=>reviewLead(good,now).priority==="high"],
 ["unknown budget",()=>reviewLead(good,now).budget==="Unknown"],
 ["not sales qualified",()=>reviewLead(good,now).salesQualified===false],
 ["closed",()=>reviewLead({...good,open:false},now).priority==="hold"],
 ["future",()=>reviewLead({...good,postedAt:"2026-12-01"},now).priority==="hold"],
 ["stale",()=>reviewLead({...good,postedAt:"2026-10-01"},now).priority==="hold"],
 ["invalid calendar date",()=>reviewLead({...good,postedAt:"2026-11-31"},now).priority==="hold"],
 ["bad source URL",()=>reviewLead({...good,sourceUrl:"javascript:alert(1)"},now).priority==="hold"],
 ["missing evidence",()=>reviewLead({...good,evidence:""},now).priority==="hold"],
 ["speculative prospect",()=>reviewLead({...good,explicitNeed:false},now).priority==="hold"],
 ["suppression",()=>reviewLead({...good,suppressed:true},now).priority==="hold"],
 ["restricted channel",()=>reviewLead({...good,channelAllowed:false},now).priority==="hold"],
 ["invalid email",()=>reviewLead({...good,email:"bad@"},now).priority==="hold"],
 ["duplicate source",()=>uniqueReview([good,good],now).duplicates.length===1],
 ["duplicate URL",()=>uniqueReview([good,{...good,sourceId:"456"}],now).duplicates.length===1],
 ["known key",()=>uniqueReview([good],now,[reviewLead(good,now).key]).duplicates.length===1],
 ["known URL",()=>uniqueReview([good],now,[],[good.sourceUrl]).duplicates.length===1],
 ["bad input",()=>uniqueReview([null],now).held.length===1],
 ["approval required",()=>{try{crmPayload(reviewLead(good,now));return false;}catch{return true;}}],
 ["payload fields",()=>{const p=crmPayload(reviewLead(good,now),true);return p.status==="New"&&p.source==="Other"&&p.description.includes("Budget: Unknown")&&!p.emailAddress;}],
 ["notification pending",()=>uniqueReview([alert],now).alerts.length===1],
 ["distinct Gmail IDs retained",()=>uniqueReview([alert,{...alert,sourceId:"def",sourceUrl:"https://mail.google.com/mail/u/0/#all/def"}],now).alerts.length===2],
 ["notification replay",()=>uniqueReview([alert,alert],now).duplicates.length===1],
 ["tracking URL not stable",()=>canonicalSource("https://clicks.hostinger.com/f/a/tracking")===""],
 ["pending alert cannot map to CRM",()=>blocked(reviewLead(alert,now))],
 ["suppressed alert held",()=>reviewLead({...alert,suppressed:true},now).priority==="hold"],
 ["invalid input cannot map",()=>blocked(reviewLead(null,now))],
 ["source URL userinfo rejected",()=>canonicalSource("https://example.com@evil.com/x")===""],
 ["source URL ordinary fragment removed",()=>canonicalSource("https://example.com/project/123#x")==="https://example.com/project/123"]
 ];return tests.map(([name,fn])=>({name,pass:fn()}));
}

export {canonicalSource,reviewLead,uniqueReview,crmPayload,selfTest};
