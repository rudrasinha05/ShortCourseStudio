import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {Frame} from "@/app/ui";
import {WebPushPreferences} from "./web-push";

export const metadata = {title:"Notification preferences",robots:{index:false,follow:false}};

export default function NotificationPreferences() {
  return <Frame><section className="wrap s3-page-wrap prose info-page">
    <div className="s3-page-head"><div>
      <h1>Notification preferences</h1>
      <p>Manage the updates you receive from Short Course Studio.</p>
    </div></div>
    <WebPushPreferences/>
    <p><a className="textlink" href="/help">Help &amp; support</a></p>
  </section></Frame>;
}
