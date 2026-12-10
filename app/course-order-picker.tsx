"use client";

import {useState} from "react";
import {Plus,X} from "lucide-react";

export function CourseOrderPicker({name,label,initial,limit,courses}:{name:string;label:string;initial:string[];limit:number;courses:{slug:string;title:string}[]}){
 const [values,setValues]=useState<string[]>(initial.length?initial:[""]);
 return <fieldset className="course-order-picker"><legend>{label}</legend>
  <p>Select course names in display order. Leave empty to use the default selection.</p>
  <input type="hidden" name={name} value={values.filter(Boolean).join("\n")}/>
  {values.map((value,index)=><div className="course-order-row" key={index}>
   <label><span>Position {index+1}</span><select aria-label={label+" position "+(index+1)} value={value} onChange={event=>setValues(items=>items.map((item,i)=>i===index?event.target.value:item))}><option value="">Use default / no selection</option>{courses.map(course=><option key={course.slug} value={course.slug} disabled={values.includes(course.slug)&&course.slug!==value}>{course.title}</option>)}</select></label>
   <button className="icon-button" type="button" data-settings-change aria-label={"Remove "+label.toLowerCase()+" position "+(index+1)} onClick={()=>setValues(items=>items.length===1?[""]:items.filter((_,i)=>i!==index))}><X size={16}/></button>
  </div>)}
  {values.length<limit&&<button type="button" className="btn secondary" data-settings-change onClick={()=>setValues(items=>[...items,""])}><Plus size={16} aria-hidden="true"/> Add a course</button>}
  <small>Up to {limit} courses. Existing internal course identifiers are preserved.</small>
 </fieldset>;
}
