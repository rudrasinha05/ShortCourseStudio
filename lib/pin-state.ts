// First two digits of an Indian PIN code → possible states. Used to auto-select and cross-check the state.
const UP="Uttar Pradesh",UK="Uttarakhand";
const MAP:Record<string,string[]>={
 "11":["Delhi"],"12":["Haryana"],"13":["Haryana"],"14":["Punjab"],"15":["Punjab"],"16":["Punjab","Chandigarh"],"17":["Himachal Pradesh"],
 "18":["Jammu and Kashmir","Ladakh"],"19":["Jammu and Kashmir","Ladakh"],
 "20":[UP],"21":[UP],"22":[UP],"23":[UP],"24":[UP,UK],"25":[UP],"26":[UP,UK],"27":[UP],"28":[UP],
 "30":["Rajasthan"],"31":["Rajasthan"],"32":["Rajasthan"],"33":["Rajasthan"],"34":["Rajasthan"],
 "36":["Gujarat"],"37":["Gujarat"],"38":["Gujarat"],"39":["Gujarat","Dadra and Nagar Haveli and Daman and Diu"],
 "40":["Maharashtra","Goa"],"41":["Maharashtra"],"42":["Maharashtra"],"43":["Maharashtra"],"44":["Maharashtra"],
 "45":["Madhya Pradesh"],"46":["Madhya Pradesh"],"47":["Madhya Pradesh"],"48":["Madhya Pradesh"],"49":["Chhattisgarh"],
 "50":["Telangana"],"51":["Andhra Pradesh","Telangana"],"52":["Andhra Pradesh","Telangana"],"53":["Andhra Pradesh"],
 "56":["Karnataka"],"57":["Karnataka"],"58":["Karnataka"],"59":["Karnataka"],
 "60":["Tamil Nadu","Puducherry"],"61":["Tamil Nadu"],"62":["Tamil Nadu"],"63":["Tamil Nadu"],"64":["Tamil Nadu"],
 "67":["Kerala"],"68":["Kerala","Lakshadweep"],"69":["Kerala"],
 "70":["West Bengal"],"71":["West Bengal"],"72":["West Bengal"],"73":["West Bengal","Sikkim"],"74":["West Bengal","Andaman and Nicobar Islands"],
 "75":["Odisha"],"76":["Odisha"],"77":["Odisha"],"78":["Assam"],
 "79":["Arunachal Pradesh","Manipur","Meghalaya","Mizoram","Nagaland","Tripura"],
 "80":["Bihar"],"81":["Bihar","Jharkhand"],"82":["Bihar","Jharkhand"],"83":["Jharkhand","Bihar"],"84":["Bihar"],"85":["Bihar","Jharkhand"],
};
export const statesForPin=(pin:string)=>pin.length>=2?MAP[pin.slice(0,2)]??[]:[];
export const pinMatchesState=(pin:string,state:string)=>{const s=statesForPin(pin);return !s.length||!state||s.includes(state);};
