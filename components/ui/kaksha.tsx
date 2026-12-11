import type {ReactNode} from "react";
// Reusable Kaksha UI primitives. Styled by the .k-* rules in app/globals.css (tokens only). Server-safe, no client JS, no next/link.
const cx=(...p:(string|false|undefined)[])=>p.filter(Boolean).join(" ");
export function RoleChip({children}:{children:ReactNode}){return <span className="k-role-chip">{children}</span>}
export function KButton({variant="primary",href,className,children,...rest}:{variant?:"primary"|"secondary"|"danger";href?:string;className?:string;children:ReactNode}&Record<string,unknown>){
 const c=cx("k-btn","k-btn-"+variant,className);
 return href?<a className={c} href={href} {...(rest as object)}>{children}</a>:<button className={c} type="button" {...(rest as object)}>{children}</button>;
}
export function KCard({children,className,as:Tag="div"}:{children:ReactNode;className?:string;as?:"div"|"section"|"article"}){return <Tag className={cx("k-card",className)}>{children}</Tag>}
export function Chip({tone,children}:{tone?:"ok"|"warn"|"bad";children:ReactNode}){return <span className={cx("k-chip",tone&&"k-chip-"+tone)}>{children}</span>}
export function KField({label,hint,error,id,children}:{label:string;hint?:string;error?:string;id?:string;children:ReactNode}){
 return <label className="k-field" htmlFor={id}><span>{label}</span>{children}{hint&&<small>{hint}</small>}{error&&<small className="k-field-error" role="alert">{error}</small>}</label>;
}
export function KTable({caption,head,children}:{caption?:string;head:string[];children:ReactNode}){
 return <div className="k-table-wrap" tabIndex={0} role="region" aria-label={caption||"Table"}><table className="k-table">{caption&&<caption className="sr-only">{caption}</caption>}<thead><tr>{head.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
export function Banner({tone,children}:{tone?:"warn"|"danger";children:ReactNode}){return <div className={cx("k-banner",tone&&"k-banner-"+tone)} role={tone==="danger"?"alert":"status"}>{children}</div>}
export function Timeline({items}:{items:{label:ReactNode;state?:"done"|"current"|"todo"}[]}){
 return <ol className="k-timeline">{items.map((it,i)=><li key={i} data-state={it.state||"todo"} aria-current={it.state==="current"?"step":undefined}>{it.label}</li>)}</ol>;
}
export function StatTile({value,label}:{value:ReactNode;label:string}){return <div className="k-stat"><strong>{value}</strong><span>{label}</span></div>}
export function EmptyState({title,children}:{title:string;children?:ReactNode}){return <div className="k-empty"><h3>{title}</h3>{children&&<p>{children}</p>}</div>}
