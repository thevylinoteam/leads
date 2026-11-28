// API credentials must come from private server configuration. No production writes to known live host.
function espoClient({base,key,allowWrite=false,fetcher=globalThis.fetch,signalFactory=()=>AbortSignal.timeout(12000)}) {
 const m=typeof base==="string"&&base.match(/^https:\/\/([a-z0-9]+(?:[.-][a-z0-9]+)*\.[a-z]{2,})\/?$/i);
 if(!m)throw Error("Require HTTPS CRM origin");
 const host=m[1].toLowerCase(), origin="https://"+host;
 if(typeof key!=="string"||!key.trim()||/[\r\n]/.test(key))throw Error("API key missing or invalid");
 if(allowWrite&&host==="leads.vylino.com")throw Error("Production writes disabled in V1");
 async function req(method,path,body){
  const r=await fetcher(origin+"/api/v1/"+path,{method,redirect:"error",headers:{"X-Api-Key":key,"Accept":"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:signalFactory()});
  let data;try{data=await r.json()}catch{data=null}
  return {status:r.status,data};
 }
 return {
  async health(){const r=await req("GET","Lead?maxSize=1&select=id");return r.status===200&&Array.isArray(r.data?.list);},
  async send(payload){if(!allowWrite)throw Error("Writes disabled");const r=await req("POST","Lead",payload);return {status:r.status,id:r.data?.id};},
  async verify(id,payload){if(typeof id!=="string"||!/^[a-z0-9_-]{1,100}$/i.test(id))return false;const r=await req("GET","Lead/"+encodeURIComponent(id));return r.status===200&&r.data?.id===id&&r.data?.description===payload.description&&r.data?.status===payload.status&&(!payload.emailAddress||r.data?.emailAddress===payload.emailAddress);}
 };
}
export {espoClient};
