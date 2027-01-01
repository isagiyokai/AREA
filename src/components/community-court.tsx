"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionRegistry } from "@/lib/use-area-action-state";

type CaseRow={
 id:string;target_user_id:string;reporter_id:string;reason:string;summary:string;severity:string;status:string;phase:"witnessing"|"judgment";vote_closes_at:string;penance_until:string|null;ac_penalty_requested:number;created_at:string;
 discussion_post_id:string|null;offended_user_id:string|null;apology_text:string|null;apology_submitted_at:string|null;apology_accepted_at:string|null;reinstated_at:string|null;
 target:{username:string;display_name:string;area_class:string|null;area_grade:string|null}|null;
 tally:{total_votes:number;uphold_votes:number;dismiss_votes:number};
 witness_tally:{total_votes:number;support_votes:number;oppose_votes:number;report_weight:number;report_count:number};
 my_vote:boolean|null;my_witness_vote:boolean|null;
};

export default function CommunityCourt({cases,currentUserId,returnFeeAc,acPerNgn}:{cases:CaseRow[];currentUserId:string;returnFeeAc:number;acPerNgn:number}){
 const router=useRouter();
 const actions=useAreaActionRegistry();const [apologies,setApologies]=useState<Record<string,string>>({});
 async function act(id:string,fn:string,args:Record<string,unknown>,success:string){
  if(!actions.begin(id,"Recording your community decision…"))return;
  try{const {error}=await createClient().rpc(fn,args);if(error)throw error;actions.succeed(id,success);router.refresh();}
  catch(e){actions.fail(id,e,"The community action could not be confirmed. Check this case before trying again.");}
 }
 const date=(value:string)=>new Date(value).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"});
 return <div className="wolves-list">
  <AreaActionFeedback state={actions.latest} />
  {!cases.length?<p className="notice">No conversations have been brought before the community. The yard is quiet.</p>:cases.map(item=>{
   const expired=new Date(item.vote_closes_at).getTime()<=Date.now();
   const witnessing=item.phase==="witnessing";
   const target=item.target;
   const isTarget=currentUserId===item.target_user_id;
   const isOffended=currentUserId===item.offended_user_id;
   const penanceActive=Boolean(item.penance_until&&new Date(item.penance_until).getTime()>Date.now());
   return <article className="wolves-case" id={"case-"+item.id} key={item.id}>
    <div className="wolves-case-top"><span className="mini-label">{item.severity.toUpperCase()} SEVERITY / {item.id.slice(0,8).toUpperCase()}</span><b className={"wolves-status "+item.status}>{witnessing?"WITNESS REVIEW":item.status.replaceAll("_"," ").toUpperCase()}</b></div>
    <h2>{target?.display_name||"AREA citizen"} <small>@{target?.username||"unknown"}</small></h2>
    <div className="wolves-citizen-standing">{target?.area_class?.toUpperCase()||"CLASS UNKNOWN"}{target?.area_grade?" · "+target.area_grade:""}</div>
    <div className="wolves-reason">REPORTED FOR: {item.reason.replaceAll("_"," ")}</div>
    <p>{item.summary}</p>
    {item.discussion_post_id&&<p><Link className="text-action" href={"/p/"+item.discussion_post_id}>Read the full conversation ↗</Link></p>}
    {witnessing?<div className="wolves-stage-panel">
      <strong>STAGE ONE / THE WITNESSES</strong>
      <p>This is a screening vote, not a verdict. It decides whether the case deserves a full hearing.</p>
      <div className="wolves-rule-grid"><div><b>2 independent reports</b><span>At least two different citizens must report the case.</span></div><div><b>3 report-weight points</b><span>Participant reports count 1; independent observers count 2.</span></div></div>
      <div className="wolves-progress-block"><div><span>Report threshold</span><b>{Math.min(item.witness_tally.report_count,2)}/2 reports · {Math.min(item.witness_tally.report_weight,3)}/3 weight</b></div><div className="wolves-progress-track"><span style={{width:Math.min(100,Math.min(item.witness_tally.report_count/2,item.witness_tally.report_weight/3)*100)+"%"}}/></div></div>
      <p className="wolves-eligibility"><b>Who can vote?</b> Citizens with accounts at least 24 hours old and a post or reply in the last 30 days. The target, anyone who participated in the conversation, and anyone who filed a report are excluded. A block between you and the target also disqualifies you.</p>
      <div className="wolves-tally"><span><b>{item.witness_tally.support_votes}</b> Proceed</span><span><b>{item.witness_tally.oppose_votes}</b> Close</span><span><b>{item.witness_tally.report_count}</b> Reports · {item.witness_tally.report_weight} weight</span></div>
      {item.witness_tally.report_count<2||item.witness_tally.report_weight<3?<p className="notice">Waiting for enough independent reports to open the vote.</p>:null}
      {!expired&&item.status==="voting"&&<div className="wolves-vote-actions">
       <button className="btn primary" disabled={actions.isBusy(item.id)||item.my_witness_vote===true||item.witness_tally.report_count<2||item.witness_tally.report_weight<3} onClick={()=>void act(item.id,"vote_community_witness_case",{p_case_id:item.id,p_supports_hearing:true},"Your witness vote has been recorded.")}>{item.my_witness_vote===true?"You voted proceed":"Vote to send to The Wolves"}</button>
       <button className="btn" disabled={actions.isBusy(item.id)||item.my_witness_vote===false||item.witness_tally.report_count<2||item.witness_tally.report_weight<3} onClick={()=>void act(item.id,"vote_community_witness_case",{p_case_id:item.id,p_supports_hearing:false},"Your witness vote has been recorded.")}>{item.my_witness_vote===false?"You voted close":"Vote to close"}</button>
      </div>}
      {expired&&item.status==="voting"&&<button className="btn primary" disabled={actions.isBusy(item.id)} onClick={()=>void act(item.id,"resolve_community_witness_case",{p_case_id:item.id},"The witness stage has been resolved.")}>Call the witnesses' result ↗</button>}{item.status==="voting"&&witnessing&&(currentUserId===item.reporter_id||currentUserId===item.offended_user_id)&&<button className="btn" disabled={actions.isBusy(item.id)} onClick={()=>void act(item.id,"withdraw_community_case",{p_case_id:item.id},"The matter has been closed. No Wolves hearing or penalty will follow.")}>Withdraw report · close the matter</button>}
     </div>:<div className="wolves-stage-panel">
      <strong>STAGE TWO / THE WOLVES</strong>
      <p>The witness review passed. This is the full community verdict. The case is upheld only when uphold votes outnumber dismiss votes. A tie is dismissed; fewer than three eligible votes means no penalty.</p>
      {item.status==="voting"&&(currentUserId===item.reporter_id||currentUserId===item.offended_user_id)&&<p className="notice" role="status">The witness review has passed. This case is now before the independent Wolves jury. It can no longer be withdrawn; the jury must decide. You can still follow the verdict here.</p>}
      <div className="wolves-rule-grid"><div><b>Minimum 3 votes</b><span>At least three eligible citizens must cast a verdict.</span></div><div><b>24-hour window</b><span>Voting closes at the deadline shown below.</span></div></div>
      <p className="wolves-consequence">If upheld: 24-hour penance and collection of up to {new Intl.NumberFormat("en-NG").format(item.ac_penalty_requested)} AC{acPerNgn>0?" (≈ ₦"+new Intl.NumberFormat("en-NG",{maximumFractionDigits:2}).format(item.ac_penalty_requested/acPerNgn)+")":""} from the citizen's available wallet. An early return is possible only if the directly affected citizen accepts an apology and the return fee is paid.</p>
      <p className="wolves-eligibility"><b>Who can vote?</b> Citizens with accounts at least 24 hours old and a post or reply in the last 30 days. The target, directly affected citizen, conversation participants and report filers are excluded. A block between you and the target also disqualifies you.</p>
      <div className="wolves-tally"><span><b>{item.tally.uphold_votes}</b> Uphold</span><span><b>{item.tally.dismiss_votes}</b> Dismiss</span><span><b>{item.tally.total_votes}</b> Votes</span></div>
      {!expired&&item.status==="voting"&&<div className="wolves-vote-actions">
       <button className="btn primary" disabled={actions.isBusy(item.id)||item.my_vote===true} onClick={()=>void act(item.id,"vote_community_case",{p_case_id:item.id,p_uphold:true},"Your Wolves verdict has been recorded.")}>{item.my_vote===true?"You voted uphold":"Uphold the case"}</button>
       <button className="btn" disabled={actions.isBusy(item.id)||item.my_vote===false} onClick={()=>void act(item.id,"vote_community_case",{p_case_id:item.id,p_uphold:false},"Your Wolves verdict has been recorded.")}>{item.my_vote===false?"You voted dismiss":"Dismiss the case"}</button>
      </div>}
      {expired&&item.status==="voting"&&<button className="btn primary" disabled={actions.isBusy(item.id)} onClick={()=>void act(item.id,"resolve_community_case",{p_case_id:item.id},"The Wolves verdict has been resolved.")}>Call the Wolves' verdict ↗</button>}
     </div>}
    {item.status==="upheld"&&!item.reinstated_at&&<div className="wolves-result"><strong>The community upheld the case.</strong><p>{penanceActive?`Penance ends ${date(item.penance_until!)}. A direct apology accepted by the affected citizen can create an earlier path back.`:"The 24-hour penance has ended. The citizen has earned their return."}</p></div>}
    {item.status==="upheld"&&item.apology_text&&<div className="wolves-apology"><strong>APOLOGY FROM THE CITIZEN</strong><p>{item.apology_text}</p>{item.apology_submitted_at&&<small>Submitted {date(item.apology_submitted_at)}</small>}
      {isOffended&&penanceActive&&<button className="btn primary" disabled={actions.isBusy(item.id)} onClick={()=>void act(item.id,"accept_community_apology",{p_case_id:item.id},"The apology was accepted and the citizen reinstated.")}>Accept apology · pay {new Intl.NumberFormat("en-NG").format(returnFeeAc)} AC{acPerNgn>0?" (≈ ₦"+new Intl.NumberFormat("en-NG",{maximumFractionDigits:2}).format(returnFeeAc/acPerNgn)+")":""} to reinstate</button>}
     </div>}
    {item.status==="upheld"&&!item.reinstated_at&&penanceActive&&isTarget&&item.offended_user_id&&<ApologyComposer caseId={item.id} value={apologies[item.id]??""} onChange={value=>setApologies(v=>({...v,[item.id]:value}))} busy={actions.isBusy(item.id)} onSubmit={()=>void act(item.id,"request_community_apology",{p_case_id:item.id,p_apology:apologies[item.id]??""},"Your apology has been sent to the directly affected citizen.")}/>}
    {item.status==="upheld"&&!item.reinstated_at&&penanceActive&&isTarget&&!item.offended_user_id&&<p className="notice">No directly affected citizen was identified in this case, so the apology-and-forgiveness return route is unavailable.</p>}
    {item.reinstated_at&&<p className="wolves-result">Apology accepted. The citizen paid the return fee and has been reinstated. <small>{date(item.reinstated_at)}</small></p>}
    {item.status==="dismissed"&&<p className="wolves-result">The community did not uphold the case. No penance applies.</p>}
    {item.status==="insufficient_votes"&&<p className="wolves-result">Not enough eligible votes. No penalty applies.</p>}{item.status==="withdrawn"&&<p className="wolves-result">The reporting side withdrew the matter during witness review. The case is closed without a Wolves penalty.</p>}
    <footer>Opened {date(item.created_at)} · {expired?"Voting period ended":"Closes "+date(item.vote_closes_at)}</footer>
   </article>;
  })}
 </div>;
}

function ApologyComposer({caseId,value,onChange,busy,onSubmit}:{caseId:string;value:string;onChange:(value:string)=>void;busy:boolean;onSubmit:()=>void}){
 return <div className="wolves-apology-compose">
  <label htmlFor={"apology-"+caseId}>Your apology to the person affected</label>
  <textarea id={"apology-"+caseId} value={value} maxLength={1000} onChange={e=>onChange(e.target.value)} placeholder="Acknowledge what happened and apologise directly…" rows={3}/>
  <button className="btn" disabled={busy||value.trim().length<10} onClick={onSubmit}>Submit apology for their decision</button>
 </div>;
}
