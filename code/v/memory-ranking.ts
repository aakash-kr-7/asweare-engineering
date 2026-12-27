import type {MemoryFact} from './memory-rules.js';

/** BUILD-3: which few memories a message is about. Pure; the assembler reads the rows and counts the ones that helped. */
export interface RankedMemory {fact:MemoryFact;provenance:'explicit'|'confirmed_sensitive'|'inferred';sensitive:boolean;
  createdAt:Date;confirmedAt?:Date|null;uses?:number;lastUsedAt?:Date|null}
/** The most one turn carries. What the message is about and stable preferences may fill it; anything else only tops up to eight. */
export const MEMORY_LIMIT=20,MEMORY_FILL=8;
const DAY=86400000;
const STOP=new Set(['the','and','for','you','your','that','this','with','what','when','where','who','why','how','can','could','should','would','will','have','has','had','does','did','about','from','are','was','were','not','but','any','all','some','please','want','need','make','add','put','set','get','its','let','lets','now','today','tomorrow','remember','remind','tell','know','think','my','me','it','is','do','be','of','to','in','on','at','or','if','am','we','us','so','up']);
// Words that mean the same part of a life, so "what should I eat" reaches "vegetarian" and "book the train" a commute.
const NEAR:readonly (readonly string[])[]=[
  ['wake','waking','alarm','morning','woke','sleep','bed','bedtime','early'],['work','office','job','shift','working','meeting','standup'],
  ['commute','travel','drive','train','bus','metro','office','journey'],['focus','deep','concentrate','productive','study','studying','writing'],
  ['eat','food','diet','lunch','dinner','breakfast','meal','cook','restaurant','vegetarian','vegan','allergy','allergic','allergies'],
  ['gym','workout','exercise','run','running','fitness','yoga','swim'],['mum','mom','mother','dad','father','family','parents','sister','brother','kids'],
  ['long','duration','minutes','takes','take','estimate'],['birthday','anniversary','present','gift'],['goal','aim','target','dream']];
const stem=(word:string)=>word.length>4?word.replace(/(?:ies|s)$/u,match=>match==='ies'?'y':''):word;
export function memoryWords(text:string):string[]{
  return [...new Set((text.toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]{2,}/gu)??[]).filter(word=>!STOP.has(word)).map(stem))];
}
const factText=(fact:MemoryFact)=>fact.kind==='routine'?fact.theme:fact.kind==='duration'?`${fact.subject} minutes`:`${fact.subject} ${fact.value}`;
const KIND_CUES:readonly (readonly [RegExp,readonly MemoryFact['kind'][]])[]=[
  [/\b(?:when|what time|free|available|availability|busy|schedule|book|meeting|before|after)\b/iu,['availability']],[/\b(?:how long|minutes|takes?|estimate|fit)\b/iu,['duration']],
  [/\b(?:goals?|aim|working towards|target)\b/iu,['goal']],[/\b(?:like|love|prefer|favou?rite|hate|best|suggest|recommend|usual)\b/iu,['preference']],
  [/\b(?:this week|right now|at the moment|lately|currently|feeling)\b/iu,['temporary']],[/\b(?:routine|habits?|usually)\b/iu,['routine']]];
const MINE=/\b(?:remember|know) about me\b|\babout (?:me|myself)\b|\bmy (?:preferences|goals|facts|memories)\b/iu;
/** How much one memory has to do with a message. `matched`: the message's own words reached it. */
export function scoreMemory(memory:RankedMemory,request:string,now:Date):{score:number;matched:boolean;cued:boolean}{
  const wanted=memoryWords(request),there=new Set(memoryWords(factText(memory.fact)));
  const subject=new Set(memoryWords(memory.fact.kind==='routine'?memory.fact.theme:memory.fact.subject));
  let words=0,near=0;
  for(const word of wanted){
    if(subject.has(word))words+=1.5;else if(there.has(word))words+=1;
    else if(NEAR.some(group=>group.some(item=>stem(item)===word)&&group.some(item=>there.has(stem(item)))))near+=.6;
  }
  const cued=KIND_CUES.some(([pattern,kinds])=>kinds.includes(memory.fact.kind)&&pattern.test(request));
  const age=Math.max(0,now.getTime()-(memory.confirmedAt??memory.createdAt).getTime())/DAY;
  const used=Math.min(4,memory.uses??0)*(memory.lastUsedAt?2**(-Math.max(0,now.getTime()-memory.lastUsedAt.getTime())/DAY/60):1);
  const score=Math.min(6,words)*4+Math.min(3,near)*3+(cued?2:0)+(memory.provenance==='inferred'?-1.5:1)+used*.5+2**(-age/30)+
    (memory.fact.kind==='temporary'?.5:0)+(memory.fact.uncertain?-.5:0);
  return {score,matched:words>0||near>0||MINE.test(request),cued};
}
/** "What do you remember", and what it is about when they say. */
export function memoryQuestion(raw:string):{about:string|null}|null{
  const text=raw.replace(/[‘’ʼ]/gu,"'").replace(/\s+/gu,' ').trim().replace(/^(?:(?:hey v|v|ok(?:ay)?|so|and|hey|hi),?\s+)+/iu,'').replace(/[?.!\s]+$/u,'');
  const found=/^(?:what (?:do|have) you (?:remember(?:ed)?|know|save(?:d)?|learn(?:ed|t)?)|show (?:me )?what you (?:remember|know)|(?:list|show)(?: me)? (?:your|my|what you have in) memor(?:y|ies)|what's in your memory|what do you have saved)(?: (?:about|on) (.+))?(?: so far)?$/iu.exec(text);
  if(!found)return null;
  const about=found[1]?.trim()??null;
  return about&&!/^(?:me|myself)$/iu.test(about)?about.split(' ').length<=4?{about:about.replace(/^my /iu,'')}:null:{about:null};
}
const stable=(memory:RankedMemory)=>memory.fact.kind==='preference'&&memory.provenance==='explicit'&&!memory.sensitive&&!memory.fact.uncertain;
/** The best few, best first. A sensitive fact comes only when the message is about it; a stable preference always may. */
export function rankMemories<T extends {memory:RankedMemory}>(rows:readonly T[],request:string,now:Date,limit=MEMORY_LIMIT):(T&{matched:boolean})[]{
  return rows.map((row,index)=>({row,index,...scoreMemory(row.memory,request,now)})).filter(item=>item.matched||!item.row.memory.sensitive)
    .sort((a,b)=>b.score-a.score||a.index-b.index).filter((item,place)=>place<MEMORY_FILL||item.matched||item.cued||stable(item.row.memory)).slice(0,limit).map(item=>({...item.row,matched:item.matched}));
}
