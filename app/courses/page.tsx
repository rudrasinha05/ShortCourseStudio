import {redirect} from "next/navigation";

// The catalogue is a section of the homepage; /courses on its own should land there instead of a 404.
export default function Courses(){redirect("/#courses");}
