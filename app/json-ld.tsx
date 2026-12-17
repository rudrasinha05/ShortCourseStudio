// Search-engine structured data (schema.org). Content is public facts only; "<" is escaped so it can never close the script tag.
export function JsonLd({data}:{data:Record<string,unknown>}){
 return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(data).replace(/</g,"\\u003c")}}/>;
}
