import {redirect} from "next/navigation";
import {wishlistStudentPath} from "@/lib/wishlist-path";

export const dynamic="force-dynamic";
export const metadata={title:"Wishlist",robots:{index:false,follow:false}};
export default function Wishlist(){
 redirect(wishlistStudentPath());
}
