import MailPage from "@/app/admin/mail/mail-page";
export const dynamic="force-dynamic";
export const metadata={title:"Mail students",robots:{index:false,follow:false},referrer:"same-origin" as const};
export default function Page(props:{searchParams:Promise<Record<string,string|undefined>>}){return <MailPage searchParams={props.searchParams} base="/staff/mail"/>;}
