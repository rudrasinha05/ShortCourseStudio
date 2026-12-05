import type {ReactNode} from "react";

/** A titled group of related form fields. */
export const Group=({title,note,children}:{title:string;note?:string;children:ReactNode})=><fieldset className="admin-group"><legend>{title}</legend>{note&&<p className="admin-group-note">{note}</p>}{children}</fieldset>;

/** A small status tile. tone="warn" highlights something that needs attention. */
export const StatusTile=({label,value,tone,note}:{label:string;value:string;tone?:"warn"|"ok";note?:string})=><div className={"admin-stat"+(tone==="warn"?" warn":tone==="ok"?" ok":"")}><strong>{value}</strong><span>{label}</span>{note&&<small>{note}</small>}</div>;
