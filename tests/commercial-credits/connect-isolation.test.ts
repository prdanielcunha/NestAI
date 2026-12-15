import { describe, expect, it } from "vitest";
import { isLegacyNestLocalCreditFlow, recordProviderCost, type CommercialDatabase } from "../../packages/commercial-credits/src/index.js";

const fields=["organization_hash","app_id","task_id","provider_id","model_id","tokens_in","tokens_out","audio_seconds","image_units","estimate_micro_usd","actual_micro_usd","price_snapshot"];
function fixtureDb(){
  const rows=new Map<string,Record<string,unknown>>();
  const db={
    prepare(sql:string){
      let args:unknown[]=[];
      return {
        bind(...values:unknown[]){args=values;return this;},
        async run(){
          if(!sql.startsWith("INSERT INTO ai_provider_cost"))throw new Error("unexpected write");
          const key=String(args[0]);
          if(rows.has(key))return {meta:{changes:0}};
          rows.set(key,Object.fromEntries(fields.map((name,i)=>[name,args[i+1]])));
          return {meta:{changes:1}};
        },
        async first(){return rows.get(String(args[0]))??null;},
      };
    },
  } as unknown as CommercialDatabase;
  return {db,rows};
}
const evidence={organizationId:"org-a",appId:"connect",taskId:"connect.reply.suggest",requestRef:"request-a",providerId:"cloudflare",modelId:"synthetic-model",tokensIn:100,tokensOut:30,actualMicroUsd:null,estimateMicroUsd:null};
describe("Connect technical accounting isolation",()=>{
  it("never uses NestLocal commercial credits for Connect or other apps",()=>{
    for(const app of ["connect","nestfinance","nestbalance","musicscale","nestjourney","lumevia","hub"])expect(isLegacyNestLocalCreditFlow("true",app)).toBe(false);
    expect(isLegacyNestLocalCreditFlow("true","nestlocal")).toBe(true);
    for(const flag of [undefined,false,true,"false","TRUE"])expect(isLegacyNestLocalCreditFlow(flag,"nestlocal")).toBe(false);
  });
  it("preserves unknown cost and identical receipt replay",async()=>{
    const {db,rows}=fixtureDb();
    await recordProviderCost(db,evidence);
    await recordProviderCost(db,evidence);
    expect(rows.size).toBe(1);
    expect(rows.get("request-a")).toMatchObject({actual_micro_usd:null,estimate_micro_usd:null,tokens_in:100,app_id:"connect"});
  });
  it("rejects conflicting tenant, app, task or cost without replacing receipt",async()=>{
    const {db,rows}=fixtureDb();
    await recordProviderCost(db,evidence);
    const previous=JSON.stringify([...rows]);
    for(const change of [{organizationId:"org-b"},{appId:"nestlocal"},{taskId:"connect.message.classify"},{actualMicroUsd:0},{tokensOut:31},{providerId:"groq"}]){
      await expect(recordProviderCost(db,{...evidence,...change})).rejects.toThrow("AI_PROVIDER_COST_RECEIPT_CONFLICT");
      expect(JSON.stringify([...rows])).toBe(previous);
    }
  });
});
