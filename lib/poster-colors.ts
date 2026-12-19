export type PosterColor=readonly [number,number,number];
const neutral:PosterColor=[83,98,122];

// Pre-sampled colors from the actual bundled artwork (instant, stable server render).
const localColors:Readonly<Record<string,PosterColor>>={
 "/course-art/programming-pastel.webp":[173,101,69],
 "/course-art/aws-pastel.webp":[206,154,75],
 "/course-art/sql-pastel.webp":[155,94,110],
 "/course-art/networks-pastel.webp":[108,126,55],
 "/course-art/networks.webp":[5,58,119],
 "/course-art/aws-v2.webp":[4,50,114],
 "/course-art/programming-v2.webp":[5,67,102],
 "/course-art/aws.webp":[4,53,114],
 "/course-art/networks-v2.webp":[6,42,93],
 "/course-art/sql.webp":[5,50,111],
 "/course-art/sql-v2.webp":[4,47,108],
 "/course-art/programming.webp":[5,46,107],
 "/logo-shield.svg":[37,67,114],
};
export function knownPosterColor(artwork:string):PosterColor|undefined{return localColors[artwork];}

// Pick the strongest coherent hue rather than averaging several unrelated hues
// into grey. Ignore transparent pixels and nearly white/black pixels.
export function sampledPosterColor(pixels:Uint8ClampedArray):PosterColor{
 const buckets=Array.from({length:12},()=>({weight:0,r:0,g:0,b:0}));
 let gray=0,grayWeight=0;
 for(let i=0;i+3<pixels.length;i+=4){
  const [r,g,b,a]=[pixels[i],pixels[i+1],pixels[i+2],pixels[i+3]];
  if(a<128)continue;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
  if(max<30||max>250)continue;
  const saturation=delta/max;
  gray+=(r+g+b)/3;grayWeight++;
  if(saturation<.12)continue;
  const h=(max===r?(g-b)/delta:max===g?(b-r)/delta+2:(r-g)/delta+4);
  const bucket=buckets[Math.floor(((h+6)%6)*2)];
  const weight=(a/255)*saturation*saturation*(.5+max/510);
  bucket.weight+=weight;bucket.r+=r*weight;bucket.g+=g*weight;bucket.b+=b*weight;
 }
 const strongest=buckets.reduce((a,b)=>b.weight>a.weight?b:a);
 if(strongest.weight<.5){
  const value=grayWeight?Math.round(gray/grayWeight):null;
  return value===null?neutral:[value,value,value];
 }
 return [Math.round(strongest.r/strongest.weight),Math.round(strongest.g/strongest.weight),Math.round(strongest.b/strongest.weight)];
}
export function posterColors(color:PosterColor=neutral){
 // Keep the scrim dark enough for white text, but preserve the artwork hue.
 const max=Math.max(...color,1),strength=Math.min(.48,58/max);
 const dark=color.map(c=>Math.round(14+c*strength)).join(" ");
 const mid=color.map(c=>Math.round(23+c*Math.min(.61,87/max))).join(" ");
 const light=color.map(c=>Math.round(205+c*.19)).join(" ");
 return {dark,mid,light,accent:color.join(" ")};
}
