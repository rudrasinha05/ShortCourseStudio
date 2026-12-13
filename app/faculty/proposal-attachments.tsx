import {proposalAttachmentNames,proposalAttachmentUrl} from "@/lib/portals";

export async function ProposalAttachments({id}:{id:string}){
 const files=await proposalAttachmentNames(id);
 if(!files.length)return null;
 const labels={form:"Completed submission form PDF",assignments:"Assignment list PDF",details:"Online form details"};
 return <ul>{files.map(kind=><li key={kind}><a className="textlink" href={proposalAttachmentUrl(id,kind)}>{labels[kind]}</a></li>)}</ul>;
}
