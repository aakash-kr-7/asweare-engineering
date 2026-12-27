import type pg from 'pg';
import type {PrivateContentCipher} from './private-content.js';
import {privateSessionTransaction,PrivateSessionError,type PrivateSession} from './private-session.js';
import {AssistantMutationConflictError} from './assistant-receipts.js';
import {validProviderId,MAX_INPUT_TOKENS,MAX_OUTPUT_TOKENS} from './provider-registry.js';

export type InferencePurpose='extract'|'plan'|'converse'|'prose';
export type InferenceTier=string;
export interface BudgetRequest {
  operationId:string; purpose:InferencePurpose; tier:InferenceTier;
  /** Keyed fingerprint of the assembled request; never raw prompt or message content. */
  requestFingerprint:string;
  inputTokens:number;outputTokens:number;reasoningTokens:number;retryOf?:string;
  /** Provider requests this operation may make: 1, or the tool-loop maximum. Reconciled to actual rounds. */
  rounds?:number;
  /** Micro-USD per million tokens from provider configuration; prices the spend reservation. */
  inputPrice?:number;outputPrice?:number;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateBudgetRequest(value:BudgetRequest,registeredProviders:readonly string[]=['primary_free','backup_free']):BudgetRequest&{reservedTokens:number} {
  if(!value || !uuid.test(value.operationId) || !['extract','plan','converse','prose'].includes(value.purpose) ||
    !validProviderId(value.tier) || !registeredProviders.includes(value.tier) ||
    !/^pc1_[1-9][0-9]{0,9}_[0-9a-f]{64}$/.test(value.requestFingerprint) ||
    ![value.inputTokens,value.outputTokens,value.reasoningTokens].every(n=>Number.isSafeInteger(n)&&n>=0) ||
    value.inputTokens<1 || value.inputTokens>MAX_INPUT_TOKENS || value.outputTokens<1 ||
    value.outputTokens+value.reasoningTokens>MAX_OUTPUT_TOKENS || (value.retryOf!==undefined&&!uuid.test(value.retryOf)) ||
    ![value.rounds??1].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=8) ||
    ![value.inputPrice??0,value.outputPrice??0].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1_000_000_000))
    throw new Error('VALIDATION_FAILED');
  return {...value,rounds:value.rounds??1,inputPrice:value.inputPrice??0,outputPrice:value.outputPrice??0,
    reservedTokens:value.inputTokens+value.outputTokens+value.reasoningTokens};
}
/** Why admission stopped: the person's allowances, the global spend fuse, or one provider's quota. */
export type BudgetDenial='user_daily'|'user_minute'|'global_fuse'|'provider';
export type BudgetAdmission={admitted:true;operationId:string;replay:boolean;state:string}|
  {admitted:false;code:'AI_UNAVAILABLE';replay:boolean;reason?:BudgetDenial;resetAt?:string|null};
export interface BudgetStatus {dailyLimit:number;remaining:number;resetsAt:string;minuteLimit:number;minuteRemaining:number;
  minuteResetsAt:string|null;paused:boolean;pausedUntil:string|null}

/** Durable admission only. Future provider workers must consume a committed reference job,
 * recheck current eligibility, then reconcile once; this class never contacts a provider. */
export class AssistantBudgetController {
  constructor(private readonly pool:pg.Pool,private readonly cipher:PrivateContentCipher,
    private readonly registeredProviders:readonly string[]=['primary_free','backup_free']){}
  async remaining(session:PrivateSession):Promise<number>{
    return privateSessionTransaction(this.pool,session,false,async db=>
      Number((await db.query('SELECT control.assistant_budget_remaining() AS remaining')).rows[0].remaining));
  }
  /** Remaining allowance and reset times for the person and V; never creates or rolls a window. */
  async status(session:PrivateSession):Promise<BudgetStatus>{
    return privateSessionTransaction(this.pool,session,false,async db=>
      (await db.query('SELECT control.assistant_budget_status() AS status')).rows[0].status as BudgetStatus);
  }
  /** Counts one routine request answered without the model. It moves the person's own allowance only: no provider
   * round, token or spend. False when that allowance is used up. Once per response operation. */
  async chargeFastPath(session:PrivateSession,operationId:string):Promise<boolean>{
    if(!uuid.test(operationId))throw new Error('VALIDATION_FAILED');
    return privateSessionTransaction(this.pool,session,true,async db=>
      ((await db.query('SELECT control.charge_assistant_fast_path($1) AS result',[operationId])).rows[0].result as {charged:boolean}).charged);
  }
  async admit(session:PrivateSession,command:BudgetRequest,failOnUnknownOutcome=false):Promise<BudgetAdmission>{
    const request=validateBudgetRequest(command,this.registeredProviders);
    try {return await privateSessionTransaction(this.pool,session,true,async db=>{
      // Use an existing receipt's key version so rotations preserve duplicate recognition.
      const receipt=(await db.query(`SELECT payload_hash FROM public.mutation_receipt
        WHERE actor_id=$1 AND operation_id=$2`,[session.actorId,request.operationId])).rows[0];
      const version=receipt?/^pc1_([1-9][0-9]{0,9})_/.exec(receipt.payload_hash)?.[1]:undefined;
      const binding=JSON.stringify([1,request.purpose,request.tier,request.requestFingerprint,
        request.inputTokens,request.outputTokens,request.reasoningTokens,request.retryOf??null,
        ...(request.rounds!==1||request.inputPrice||request.outputPrice?[request.rounds,request.inputPrice,request.outputPrice]:[])]);
      const fingerprint=this.cipher.fingerprintCommand(session.actorId,binding,version?Number(version):undefined);
      try {
        const row=(await db.query(`SELECT control.admit_assistant_budget($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS result`,
          [request.operationId,fingerprint,request.purpose,request.tier,request.inputTokens,
            request.outputTokens,request.reasoningTokens,request.retryOf??null,request.rounds,request.inputPrice,request.outputPrice])).rows[0];
        return row.result as BudgetAdmission;
      }catch(error){
        if((error as {code?:string}).code==='23505')throw new AssistantMutationConflictError();
        throw error;
      }
    });}catch(error){
      if(error instanceof PrivateSessionError || error instanceof AssistantMutationConflictError)throw error;
      // Admission can be committed even when the response connection fails. The same
      // operation key must be replayed, never silently replaced or refunded.
      if(failOnUnknownOutcome)throw new Error('AI_UNAVAILABLE');
      return {admitted:false,code:'AI_UNAVAILABLE',replay:false};
    }
  }
}
