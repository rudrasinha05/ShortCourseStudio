import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:true}};
// Old address kept so bookmarks and earlier links still reach the fee policy.
export default function OldFeePolicyAddress(){redirect("/fee-policy");}
