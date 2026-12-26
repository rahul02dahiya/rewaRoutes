import { useCallback,useEffect,useMemo,useRef,useState } from "react";
import { ActivityIndicator,Alert,AppState,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,Text,TextInput,View,type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import NetInfo from "@react-native-community/netinfo";
import * as Crypto from "expo-crypto";
import { Button,colors,s } from "../register/ui";
import { ApiError,BetaClient,type Me } from "./client";
import * as local from "./storage";
import { useBetaNotifications } from "./notifications";
import { billRange,billSummary,blank,canCancel,canDeliver,entityPending,money,optimisticOrder,shiftDay,statusLabel,todayIndia,type Command,type History,type Order,type Profile,type QueueItem,type Session,type Snapshot } from "./model";

type Page="orders"|"pending"|"customers"|"schedule"|"history"|"settings";
type Edit={type:"deliver";order:Order}|{type:"rate"|"payment"|"return"|"schedule";customer:Profile}|{type:"extra";customer:Profile};

function Field({label,...props}:TextInputProps&{label:string}){
  return <View style={{gap:4}}><Text style={s.bold}>{label}</Text><TextInput {...props} accessibilityLabel={label} style={[s.input,props.multiline&&{minHeight:80,textAlignVertical:"top"}]} placeholderTextColor={colors.gray}/></View>;
}
function Message({text,danger=false}:{text:string;danger?:boolean}){
  return <Text style={{color:danger?colors.danger:colors.gray,lineHeight:20,fontSize:14}}>{text}</Text>;
}
function Card({children}:{children:React.ReactNode}){return <View style={s.card}>{children}</View>;}
function Heading({text}:{text:string}){return <Text style={s.head}>{text}</Text>;}
function confirm(title:string,detail:string,action:()=>void){
  Alert.alert(title,detail,[{text:"Back",style:"cancel"},{text:"Confirm",onPress:action}]);
}
function message(error:unknown){
  return error instanceof ApiError?error.message:"Could not connect. Check the internet and try again.";
}
function make(data:Omit<Command,"opId">|{kind:Command["kind"];payload:Command["payload"]}):Command{
  return {...data,opId:Crypto.randomUUID()} as Command;
}
function AuthForm({client,busy,onSignIn,error,setError}:{client:BetaClient;busy:boolean;onSignIn:(data:Session)=>Promise<void>;error:string;setError:(v:string)=>void}){
  const [register,setRegister]=useState(false),[name,setName]=useState(""),[mobile,setMobile]=useState(""),[address,setAddress]=useState(""),[password,setPassword]=useState("");
  const [sending,setSending]=useState(false),[notice,setNotice]=useState("");
  const submit=async()=>{
    if(sending)return;
    if(!mobile.trim()||!password||(register&&(!name.trim()||!address.trim()||password.length<12))){
      setError(register?"Fill in all four fields. Use a password of at least 12 characters.":"Enter your mobile number and password.");return;
    }
    setError("");setNotice("");setSending(true);
    try{
      if(register){
        await client.publicRequest("/auth/register",{name,mobile,address,password});
        setNotice("Request received. Sign in to check approval.");setRegister(false);setPassword("");
      }else{
        const session=await client.publicRequest<Session>("/auth/login",{mobile,password,device:await local.deviceId()});
        await onSignIn(session);setPassword("");
      }
    }catch(e){setError(message(e));}finally{setSending(false);}
  };
  return <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={s.flex}>
    <ScrollView contentContainerStyle={[s.page,{flexGrow:1,justifyContent:"center",padding:22}]} keyboardShouldPersistTaps="handled">
      <View style={{gap:8,marginBottom:12}}><Text style={{color:colors.blue,fontWeight:"800",fontSize:34}}>Rewa Routes</Text><Heading text={register?"Request a new account":"Welcome back"}/><Message text={register?"For customers. The owner will approve your request.":"Sign in to manage your water deliveries."}/></View>
      <Card>
        {register&&<Field label="Name" value={name} onChangeText={setName} autoCapitalize="words"/>}
        <Field label="Mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" autoComplete="tel"/>
        {register&&<Field label="Address" value={address} onChangeText={setAddress} multiline/>}
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete={register?"new-password":"password"}/>
        {register&&<Message text="Use at least 12 characters."/>}
        {!!error&&<Message text={error} danger/>}{!!notice&&<Message text={notice}/>}
        <Button label={sending?"Please wait…":register?"Request account":"Sign in"} disabled={busy||sending} onPress={()=>void submit()}/>
        <Button tone="link" label={register?"Back to sign in":"New customer? Request an account"} onPress={()=>{setRegister(!register);setError("");setNotice("");}}/>
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}
function DateBar({day,onDay}:{day:string;onDay:(day:string)=>void}){
  return <Card><View style={s.between}><Button tone="outline" label="‹" accessibilityLabel="Previous day" onPress={()=>onDay(shiftDay(day,-1))}/><Text style={s.bold}>{day===todayIndia()?"Today · ":""}{day}</Text><Button tone="outline" label="›" accessibilityLabel="Next day" onPress={()=>onDay(shiftDay(day,1))}/></View>
  {day!==todayIndia()&&<Button tone="link" label="Go to today" onPress={()=>onDay(todayIndia())}/>}</Card>;
}
function EditModal({edit,day,close,send}:{edit:Edit;day:string;close:()=>void;send:(command:Command)=>Promise<boolean>}){
  const p="customer" in edit?edit.customer:null;
  const [value,setValue]=useState(edit.type==="rate"?String((p?.rate_paise??0)/100):edit.type==="schedule"?String(p?.default_qty??1):edit.type==="extra"?"1":edit.type==="deliver"?"0":"");
  const [date,setDate]=useState(edit.type==="schedule"?p?.start_day??day:day);
  const [frequency,setFrequency]=useState<Profile["frequency"]>(p?.frequency??"daily"),[weekdays,setWeekdays]=useState(p?.weekdays??0),[mode,setMode]=useState<"cash"|"upi">("cash");
  const [error,setError]=useState(""),[saving,setSaving]=useState(false);
  const title={deliver:"Mark delivered",rate:"Change rate",payment:"Record payment",return:"Record return",schedule:"Delivery schedule",extra:"Request extra delivery"}[edit.type];
  const label=edit.type==="deliver"||edit.type==="return"?"Campers returned":edit.type==="payment"?"Amount received (₹)":edit.type==="rate"?"Price per camper (₹)":"Campers";
  const submit=async()=>{
    if(saving)return;setError("");
    if(!value.trim()){setError("Enter an amount.");return;}
    const n=Number(value),paise=Math.round(n*100);
    if(!Number.isFinite(n)||n<0||((edit.type!=="rate"&&edit.type!=="payment")&&!Number.isInteger(n))||((edit.type==="payment"||edit.type==="return"||edit.type==="extra"||edit.type==="schedule")&&n<=0)){
      setError("Enter a valid amount.");return;
    }
    if(["schedule","extra","payment","return"].includes(edit.type)&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)){
      setError("Enter a valid date as YYYY-MM-DD.");return;
    }
    if(edit.type==="schedule"&&frequency==="custom"&&!weekdays){setError("Select at least one day.");return;}
    let operation:Command;
    if(edit.type==="deliver")operation=make({kind:"order.deliver",payload:{id:edit.order.id,version:edit.order.version,returned:n}});
    else if(edit.type==="rate")operation=make({kind:"customer.rate",payload:{id:edit.customer.id,version:edit.customer.version,ratePaise:paise}});
    else if(edit.type==="schedule")operation=make({kind:"customer.schedule",payload:{id:edit.customer.id,version:edit.customer.version,qty:n,frequency,startDay:frequency==="none"?null:date,weekdays}});
    else if(edit.type==="payment")operation=make({kind:"entry.payment",payload:{customerId:edit.customer.id,day:date,amountPaise:paise,mode}});
    else if(edit.type==="return")operation=make({kind:"entry.return",payload:{customerId:edit.customer.id,day:date,returned:n}});
    else operation=make({kind:"order.extra",payload:{customerId:edit.customer.id,day:date,qty:n}});
    setSaving(true);try{if(await send(operation))close();else setError("Change not saved. See the message on your screen.");}finally{setSaving(false);}
  };
  return <Modal visible animationType="slide" transparent onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={s.overlay}><ScrollView contentContainerStyle={{backgroundColor:"white",padding:20,gap:12,borderTopLeftRadius:18,borderTopRightRadius:18}} keyboardShouldPersistTaps="handled">
    <View style={s.between}><Heading text={title}/><Button tone="link" label="Close" onPress={close}/></View>
    <Message text={edit.type==="deliver"?edit.order.customer_name:p?.name??""}/>
    {edit.type==="schedule"&&<><Text style={s.bold}>How often?</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
      {(["daily","alternate","weekly","custom","none"] as const).map(f=><Button key={f} label={({daily:"Every day",alternate:"Alternate days",weekly:"Weekly",custom:"Choose days",none:"Pause"})[f]} tone={f===frequency?"main":"outline"} onPress={()=>setFrequency(f)}/>)}</View>
      {frequency==="custom"&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:4}}>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((label,i)=><Button key={label} label={label} tone={(weekdays&(1<<i))!==0?"main":"outline"} onPress={()=>setWeekdays(weekdays^(1<<i))}/>)}</View>}
    </>}
    <Field label={label} value={value} onChangeText={setValue} keyboardType={edit.type==="payment"||edit.type==="rate"?"decimal-pad":"number-pad"}/>
    {["schedule","extra","payment","return"].includes(edit.type)&&<Field label={edit.type==="schedule"?"Start date (YYYY-MM-DD)":"Date (YYYY-MM-DD)"} value={date} onChangeText={setDate}/>}
    {edit.type==="payment"&&<View style={s.row}><Button grow label="Cash" tone={mode==="cash"?"main":"outline"} onPress={()=>setMode("cash")}/><Button grow label="UPI" tone={mode==="upi"?"main":"outline"} onPress={()=>setMode("upi")}/></View>}
    {!!error&&<Message text={error} danger/>}
    <Button label={saving?"Saving…":"Save"} disabled={saving} onPress={()=>void submit()}/>
  </ScrollView></KeyboardAvoidingView></Modal>;
}
function CorrectionModal({entry,close,send}:{entry:History["entries"][number];close:()=>void;send:(command:Command)=>Promise<boolean>}){
  const [reason,setReason]=useState(""),[qty,setQty]=useState(String(entry.qty)),[returned,setReturned]=useState(String(entry.returned)),[amount,setAmount]=useState(String(entry.amount_paise/100)),[mode,setMode]=useState<"cash"|"upi">(entry.payment_mode??"cash");
  const [voiding,setVoiding]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const submit=async()=>{
    if(busy)return;
    if(reason.trim().length<3){setError("Explain why this record needs changing.");return;}
    const base={id:entry.id,version:entry.version,reason};
    let operation:Command;
    if(voiding)operation=make({kind:"entry.void",payload:base});
    else if(entry.kind==="delivery"){
      if(!Number.isInteger(Number(qty))||Number(qty)<1||!Number.isInteger(Number(returned))||Number(returned)<0){setError("Enter valid camper counts.");return;}
      operation=make({kind:"entry.correct_delivery",payload:{...base,qty:Number(qty),returned:Number(returned)}});
    }else if(entry.kind==="return"){
      if(!Number.isInteger(Number(returned))||Number(returned)<1){setError("Enter a valid camper count.");return;}
      operation=make({kind:"entry.correct_return",payload:{...base,returned:Number(returned)}});
    }else{
      if(!Number.isFinite(Number(amount))||Number(amount)<=0){setError("Enter a valid amount.");return;}
      operation=make({kind:"entry.correct_payment",payload:{...base,amountPaise:Math.round(Number(amount)*100),mode}});
    }
    setBusy(true);try{if(await send(operation))close();else setError("Change not saved. Check the current record.");}finally{setBusy(false);}
  };
  return <Modal visible transparent animationType="slide" onRequestClose={close}><View style={s.overlay}>
    <ScrollView contentContainerStyle={{backgroundColor:"white",padding:20,gap:12,borderTopLeftRadius:18,borderTopRightRadius:18}} keyboardShouldPersistTaps="handled">
      <View style={s.between}><Heading text="Correct record"/><Button tone="link" label="Close" onPress={close}/></View>
      <Message text={entry.day+" · "+(entry.kind==="delivery"?"Delivery":entry.kind==="return"?"Return":"Payment")}/>
      <View style={s.row}><Button grow label="Correct" tone={!voiding?"main":"outline"} onPress={()=>setVoiding(false)}/><Button grow label="Void record" tone={voiding?"main":"outline"} onPress={()=>setVoiding(true)}/></View>
      {voiding?<Message danger text={entry.kind==="delivery"?"Voiding cancels the delivered order and removes its charge. Check that the delivery did not take place.":"Voiding removes this amount from the account, but preserves the old record for review."}/>:<>
        {entry.kind==="delivery"&&<Field label="Campers delivered" value={qty} onChangeText={setQty} keyboardType="number-pad"/>}
        {entry.kind!=="payment"&&<Field label="Campers returned" value={returned} onChangeText={setReturned} keyboardType="number-pad"/>}
        {entry.kind==="payment"&&<><Field label="Amount received (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad"/><View style={s.row}><Button grow label="Cash" tone={mode==="cash"?"main":"outline"} onPress={()=>setMode("cash")}/><Button grow label="UPI" tone={mode==="upi"?"main":"outline"} onPress={()=>setMode("upi")}/></View></>}
      </>}
      <Field label="Reason" value={reason} onChangeText={setReason} multiline/>
      {!!error&&<Message danger text={error}/>}
      <Button label={busy?"Saving…":"Save correction"} disabled={busy} onPress={()=>confirm("Confirm correction?","The original record will be retained for review.",()=>void submit())}/>
    </ScrollView></View></Modal>;
}

function HistoryPanel({client,userId,customer,online,previous,setPrevious,onCorrection,queue,revision,notificationPeriod}:{client:BetaClient;userId:string;customer:Profile;online:boolean;previous:boolean;setPrevious:(v:boolean)=>void;onCorrection?:(entry:History["entries"][number])=>void;queue:QueueItem[];revision?:number;notificationPeriod?:string}){
  const [history,setHistory]=useState<History|null>(null),[updated,setUpdated]=useState<number>(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const sequence=useRef(0);
  const [from,to]=billRange(todayIndia(),previous,notificationPeriod);
  const key="history:"+customer.id+":"+from+":"+to;
  const refresh=useCallback(async()=>{
    const run=++sequence.current;
    setBusy(true);setError("");setHistory(null);setUpdated(undefined);
    try{
      const old=await local.cache<History>(userId,key);
      if(run!==sequence.current)return;
      if(old){setHistory(old.value);setUpdated(old.updated);}
      if(!online)return;
      const first=await client.request<History>("/customers/"+encodeURIComponent(customer.id)+"/history?from="+from+"&to="+to);
      const entries=[...first.entries];let next=first.nextOffset,pages=1;
      while(next!==null&&pages<10){const data=await client.request<History>("/customers/"+encodeURIComponent(customer.id)+"/history?from="+from+"&to="+to+"&offset="+next);entries.push(...data.entries);next=data.nextOffset;pages++;}
      const value={...first,entries,nextOffset:next};const time=await local.saveCache(userId,key,value);if(run===sequence.current){setHistory(value);setUpdated(time);}
    }catch(e){if(run===sequence.current)setError(message(e));}finally{if(run===sequence.current)setBusy(false);}
  },[userId,key,online,client,customer.id,from,to,revision]);
  useEffect(()=>{void refresh();return ()=>{sequence.current++;};},[refresh]);
  return <><Card><Heading text={customer.name}/><View style={s.row}><Button grow label="This month" tone={previous||notificationPeriod?"outline":"main"} onPress={()=>setPrevious(false)}/><Button grow label="Last month" tone={previous&&!notificationPeriod?"main":"outline"} onPress={()=>setPrevious(true)}/></View><Message text={from+" to "+to}/><Button tone="outline" label={busy?"Loading…":"Refresh"} onPress={()=>void refresh()} disabled={busy||!online}/>{updated&&<Message text={"Last updated "+new Date(updated).toLocaleString("en-IN")}/>}</Card>
    {!!error&&<Message text={error} danger/>}
    {history?<><Card>
      <Message text={"Bill for "+from.slice(0,7)+(notificationPeriod?" · Opened from bill notification":"")}/>
      <Text style={s.bold}>Total bill for this month</Text><Text accessibilityLabel={"Total bill "+money(billSummary(history.totals).billTotal)} style={{fontSize:32,fontWeight:"800",color:colors.ink}}>{money(billSummary(history.totals).billTotal)}</Text>
      <Message text="Total delivery charges for the dates above."/>
      <View style={s.between}><Text style={s.bold}>Payments in this period</Text><Text style={s.body}>{money(billSummary(history.totals).payments)}</Text></View>
      <View style={s.between}><Text style={s.bold}>{billSummary(history.totals).periodBalance<0?"Credit in this period":"Balance for this period"}</Text><Text style={s.body}>{money(Math.abs(billSummary(history.totals).periodBalance))}</Text></View>
      <View style={s.between}><Text style={s.bold}>Current total due (all dates)</Text><Text style={s.head}>{money(history.customer.due_paise)}</Text></View><Message text={"Delivered: "+history.totals.delivered+" · Returned: "+history.totals.returned}/></Card>
      {history.entries.map(e=><Card key={e.id}><View style={s.between}><Text style={s.bold}>{e.kind==="payment"?"Payment received":e.kind==="delivery"?"Delivered":"Returned"}</Text><Text style={s.sub}>{e.day}</Text></View><Text style={s.body}>{e.kind==="payment"?money(e.amount_paise)+" · "+(e.payment_mode??"").toUpperCase():e.kind==="delivery"?e.qty+" delivered · "+e.returned+" returned · "+money(e.amount_paise):e.returned+" returned"}</Text>{e.corrects_id&&<Message text="Corrected record"/>}{onCorrection&&<Button tone="outline" label={entityPending(queue,e.id)?"Not synced yet":"Correct record"} disabled={entityPending(queue,e.id)} onPress={()=>onCorrection(e)}/>}</Card>)}
      {!history.entries.length&&<Message text="No records for these dates."/>}{history.nextOffset!==null&&<Message text="More records are available; totals include the whole period."/>}</>:<Message text={busy?"Loading records…":"No saved records for this period."}/>}
  </>;
}

export function BetaApp({base}:{base:string}){
  let valid=false;try{const url=new URL(base);valid=(url.protocol==="https:"||(__DEV__&&url.protocol==="http:"))&&!url.username&&!url.password&&!url.search&&!url.hash;}catch{}
  if(!valid)return <SafeAreaView style={s.flex}><View style={s.page}><Heading text="Rewa Routes"/><Message text="The server address is not ready. Contact the owner."/></View></SafeAreaView>;
  if(Platform.OS==="web")return <SafeAreaView style={s.flex}><View style={s.page}><Heading text="Rewa Routes"/><Message text="This preview is available in the Android app."/></View></SafeAreaView>;
  return <NativeBetaApp base={base}/>;
}
function NativeBetaApp({base}:{base:string}){
  const [session,setSession]=useState<Session|null>(null),[starting,setStarting]=useState(true),[needLogin,setNeedLogin]=useState(false),[online,setOnline]=useState(false);
  const persist=useCallback(async(value:Session|null)=>{await local.writeSession(value);setSession(value);},[]);
  const client=useMemo(()=>new BetaClient(base,persist),[base,persist]);
  const [page,setPage]=useState<Page>("orders"),[day,setDay]=useState(todayIndia),[snapshot,setSnapshot]=useState<Snapshot>(()=>blank(todayIndia())),[queue,setQueue]=useState<QueueItem[]>([]),[last,setLast]=useState<number>();
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[actionBusy,setActionBusy]=useState(false),[business,setBusiness]=useState<Me["business"]>({name:"Rewa Routes",upi:""});
  const [correction,setCorrection]=useState<History["entries"][number]>();
  const [edit,setEdit]=useState<Edit>(),[driverId,setDriverId]=useState(""),[selected,setSelected]=useState<string[]>([]),[historyCustomer,setHistoryCustomer]=useState<Profile>(),[previous,setPrevious]=useState(false),[search,setSearch]=useState("");
  const [notificationPeriod,setNotificationPeriod]=useState<string>();
  const locked=useRef(false),queuedRefresh=useRef<string|null>(null),writing=useRef(false),dayRef=useRef(day),onlineRef=useRef(false),lastRef=useRef(0);
  const syncRef=useRef<(d:string)=>Promise<void>>(async()=>{});
  useEffect(()=>{dayRef.current=day;lastRef.current=0;setSelected([]);setSnapshot(blank(day));setLast(undefined);},[day]);
  useEffect(()=>{
    let live=true;
    void local.readSession().then(value=>{if(live){client.restore(value);setSession(value);}}).catch(()=>{if(live)setError("Could not open the saved account.");}).finally(()=>{if(live)setStarting(false);});
    return ()=>{live=false;};
  },[client]);
  const sync=useCallback(async(targetDay:string)=>{
    if(locked.current){queuedRefresh.current=targetDay;return;}
    const beginning=client.session;if(!beginning||!onlineRef.current)return;
    locked.current=true;setBusy(true);setError("");
    try{
      const self=await client.request<Me>("/me");
      setBusiness(self.business);
      if(self.user.id!==beginning.user.id)throw new ApiError(401,"session_expired","Please sign in again.");
      if(self.user.state!==client.session?.user.state)await client.updateUser(self.user);
      if(self.user.state!=="active"){setSnapshot(blank(targetDay));return;}
      const uid=self.user.id;
      if(self.user.role!=="customer"){
        for(const item of await local.outbox(uid)){
          if(item.status==="conflict")continue;
          try{
            await client.request("/sync/push","POST",{commands:item.commands});
            await local.finish(uid,item.id);
          }catch(e){
            if(e instanceof ApiError&&[400,403,409].includes(e.status)){
              await local.conflict(uid,item.id,e.message);continue;
            }
            throw e;
          }
        }
      }
      let data:Snapshot;
      if(self.user.role==="customer"){
        const profiles=await client.request<{customers:Profile[]}>("/customers");
        const orders=await client.request<{day:string;orders:Order[]}>("/orders?day="+targetDay);
        data={...orders,customers:profiles.customers};
      }else data=await client.request<Snapshot>("/sync/bootstrap?day="+targetDay);
      if(client.session?.user.id!==uid)return;
      const updated=await local.saveCache(uid,"snapshot:"+targetDay,data);
      setQueue(await local.outbox(uid));
      if(dayRef.current===targetDay){lastRef.current=updated;setSnapshot(data);setLast(updated);}
    }catch(e){
      if(e instanceof ApiError&&e.status===401){
        setNeedLogin(true);setSnapshot(blank(targetDay));setError("Please sign in again. Unsynced work is still saved on this phone.");
      }else setError(message(e));
      if(beginning.user.role!=="customer")setQueue(await local.outbox(beginning.user.id).catch(()=>[]));
    }finally{
      locked.current=false;setBusy(false);
      const next=queuedRefresh.current;queuedRefresh.current=null;if(next&&onlineRef.current&&!needLogin)void syncRef.current(next);
    }
  },[client,needLogin]);
  syncRef.current=sync;
  const push=useBetaNotifications(client,needLogin?undefined:session?.user,online,(month)=>{
    // Only the authenticated active customer sees their bill. A push carries
    // a month identifier, not a trusted amount or customer ID.
    if(month&&client.session?.user.role==="customer"&&client.session.user.state==="active"){
      setNotificationPeriod(month);setPrevious(true);setPage("history");
    }
    void syncRef.current(dayRef.current);
  });
  useEffect(()=>{
    const unsubscribe=NetInfo.addEventListener(state=>{
      const connected=state.isConnected===true&&state.isInternetReachable!==false,was=onlineRef.current;
      onlineRef.current=connected;setOnline(connected);
      if(connected&&!was&&!needLogin)void syncRef.current(dayRef.current);
    });
    const sub=AppState.addEventListener("change",state=>{if(state==="active"&&onlineRef.current&&!needLogin)void syncRef.current(dayRef.current);});
    return ()=>{unsubscribe();sub.remove();};
  },[needLogin]);
  const uid=session?.user.id,state=session?.user.state;
  useEffect(()=>{
    if(!uid||state!=="active"||needLogin)return;
    let live=true;
    void Promise.all([local.cache<Snapshot>(uid,"snapshot:"+day),local.outbox(uid)]).then(([cached,pending])=>{
      if(!live)return;
      setQueue(pending);if(cached&&dayRef.current===day&&cached.updated>=lastRef.current){lastRef.current=cached.updated;setSnapshot(cached.value);setLast(cached.updated);}
    }).catch(()=>{if(live)setError("Could not read saved changes.");});
    if(onlineRef.current)void syncRef.current(day);
    return ()=>{live=false;};
  },[uid,state,day,needLogin]);
  useEffect(()=>{if(uid&&state==="pending"&&onlineRef.current&&!needLogin)void syncRef.current(dayRef.current);},[uid,state,needLogin]);
  const signIn=async(value:Session)=>{
    if(await local.blockedAccount(value.user.id)){
      await client.revoke(value).catch(()=>{});
      throw new ApiError(409,"pending_work","Another account has unsynced work on this phone. Sign in to that account first.");
    }
    const old=client.session?.user.id;
    if(old&&old!==value.user.id)await local.clearCache(old);
    await client.setSession(value);lastRef.current=0;setLast(undefined);setNeedLogin(false);setPage("orders");setHistoryCustomer(undefined);setNotificationPeriod(undefined);setEdit(undefined);setSnapshot(blank(dayRef.current));setQueue([]);
    void syncRef.current(dayRef.current);
  };
  async function signOut(){
    const current=client.session;if(!current||locked.current)return;
    const unsynced=await local.outbox(current.user.id);
    if(unsynced.length){Alert.alert("Work not synced","Sync or check the saved changes before signing out.");return;}
    if(!onlineRef.current){Alert.alert("You're offline","Connect to the internet to sign out safely.");return;}
    setActionBusy(true);
    try{
      await client.request("/auth/logout","POST",{});await local.clearCache(current.user.id);
      await client.clear();setSnapshot(blank(day));setQueue([]);setHistoryCustomer(undefined);setNotificationPeriod(undefined);setPage("orders");setNeedLogin(false);setError("");
    }catch(e){setError(message(e));}finally{setActionBusy(false);}
  }
  const perform=async(op:Command):Promise<boolean>=>{
    const current=client.session;if(!current||needLogin||writing.current||current.user.state!=="active")return false;
    writing.current=true;setActionBusy(true);setError("");
    try{
      const onlineOnly=current.user.role==="customer"||op.kind==="registration.approve"||op.kind==="registration.reject";
      if(onlineOnly){
        if(!onlineRef.current)throw new ApiError(400,"offline","Connect to the internet to make this change.");
        await client.request("/commands","POST",op);
        await syncRef.current(dayRef.current);
      }else{
        await local.enqueue(current.user.id,dayRef.current,[op]);setQueue(await local.outbox(current.user.id));
        if(onlineRef.current)void syncRef.current(dayRef.current);
      }
      return true;
    }catch(e){setError(message(e));return false;}finally{writing.current=false;setActionBusy(false);}
  };
  const handleDay=(value:string)=>{dayRef.current=value;setDay(value);};
  if(starting)return <SafeAreaView style={[s.flex,s.center]}><ActivityIndicator/><Text style={s.body}>Opening Rewa Routes…</Text></SafeAreaView>;
  if(!session||needLogin)return <SafeAreaView style={[s.flex,{backgroundColor:colors.bg}]}><AuthForm client={client} busy={actionBusy} onSignIn={signIn} error={error} setError={setError}/></SafeAreaView>;
  if(session.user.state!=="active")return <SafeAreaView style={[s.flex,{backgroundColor:colors.bg}]}><ScrollView contentContainerStyle={[s.page,{flexGrow:1,justifyContent:"center"}]}><Card><Heading text={session.user.state==="disabled"?"Contact the owner":"Waiting for approval"}/><Text style={s.body}>{session.user.state==="disabled"?"The owner needs to review your account. Contact them for help.":"Your request has been received. The owner needs to approve your account before you can order."}</Text>{!!error&&<Message text={error} danger/>}<Button label={busy?"Checking…":"Check approval"} onPress={()=>void syncRef.current(day)} disabled={!online||busy}/><Button label={push.enabled?"Turn off notifications":"Enable notifications"} tone="outline" disabled={!online||push.working} onPress={()=>void (push.enabled?push.disable():push.enable())}/>{!!push.message&&<Message text={push.message}/>}<Button label="Sign out" tone="link" disabled={busy||actionBusy} onPress={()=>void signOut()}/></Card></ScrollView></SafeAreaView>;
  const role=session.user.role,owner=role==="owner",customer=role==="customer",staff=!customer;
  const profile=snapshot.customers?.[0];
  const pendingCount=queue.filter(q=>q.status==="pending").length,conflicts=queue.filter(q=>q.status==="conflict").length;
  const eligible=snapshot.orders.filter(o=>canDeliver(o)&&!entityPending(queue,o.id));
  function assign(orders:Order[]){
    if(!driverId){setError("Choose a driver first.");return;}
    if(!orders.length){setError("Choose deliveries to assign.");return;}
    if(orders.length>200){setError("Choose up to 200 deliveries.");return;}
    const driver=snapshot.drivers?.find(d=>d.id===driverId);
    if(!driver){setError("Choose an active driver.");return;}
    confirm("Assign deliveries?",orders.length+" to "+driver.name+". Any previous driver will lose access to these assignments.",()=>{
      void perform(make({kind:"order.bulk_assign",payload:{day,driverId,targets:orders.map(o=>({id:o.id,version:o.version}))}})).then(saved=>{if(saved)setSelected([]);});
    });
  }
  function cancel(order:Order){confirm("Cancel delivery?","This delivery will be cancelled.",()=>void perform(make({kind:"order.cancel",payload:{id:order.id,version:order.version}})));}
  const pages:{key:Page;label:string}[]=owner?[{key:"orders",label:"Orders"},{key:"pending",label:"Requests"},{key:"customers",label:"Customers"},{key:"settings",label:"Settings"}]:customer?[{key:"orders",label:"Orders"},{key:"schedule",label:"Schedule"},{key:"history",label:"Bills"},{key:"settings",label:"Settings"}]:[{key:"orders",label:"Deliveries"},{key:"settings",label:"Settings"}];
  return <SafeAreaView style={[s.flex,{backgroundColor:colors.bg}]}>
    <View style={{backgroundColor:"white",padding:14,borderBottomWidth:1,borderColor:colors.line,gap:7}}>
      <View style={s.between}><View><Text style={{fontSize:22,fontWeight:"700",color:colors.ink}}>Rewa Routes</Text><Text style={s.sub}>{session.user.name} · {owner?"Owner":customer?"Customer":"Driver"}</Text></View><Button label={busy?"Syncing…":"Refresh"} tone="outline" disabled={busy||!online} onPress={()=>void syncRef.current(dayRef.current)}/></View>
      <Message text={!online?"Offline. "+(staff?"Changes can be saved on this phone.":"Connect to place or change an order."):busy?"Checking for changes…":last?"Updated "+new Date(last).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}):"Connected"}/>
      {staff&&(pendingCount>0||conflicts>0)&&<Text style={{color:conflicts?colors.danger:colors.blue,fontWeight:"600"}}>{pendingCount} not synced{conflicts?" · "+conflicts+" need review":""}</Text>}
      {!!error&&<Message text={error} danger/>}
    </View>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      {page==="orders"&&<>
        <DateBar day={day} onDay={handleDay}/>
        {customer&&profile&&<Card><View style={s.between}><Text style={s.bold}>Campers with you</Text><Text style={s.head}>{profile.held}</Text></View><View style={s.between}><Text style={s.bold}>Amount due</Text><Text style={s.head}>{money(profile.due_paise)}</Text></View><Text style={s.sub}>Rate: {money(profile.rate_paise)} per camper</Text><Button label="Request extra delivery" disabled={!online||actionBusy} onPress={()=>setEdit({type:"extra",customer:profile})}/></Card>}
        {owner&&<Card><Heading text="Assign to driver"/>
          {snapshot.drivers?.length?<View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{snapshot.drivers.map(d=><Button key={d.id} label={d.name} tone={driverId===d.id?"main":"outline"} onPress={()=>setDriverId(d.id)}/>)}</View>:<Message text="No active drivers yet."/>}
          <View style={s.row}><Button label={"Assign selected ("+selected.length+")"} grow tone="outline" disabled={!selected.length||actionBusy} onPress={()=>assign(eligible.filter(o=>selected.includes(o.id)))}/><Button label={"Assign all ("+eligible.length+")"} grow disabled={!eligible.length||actionBusy} onPress={()=>assign(eligible)}/></View></Card>}
        <Heading text={owner?"Orders":customer?"Your orders":"Assigned deliveries"}/>
        {snapshot.orders.map(order=>{
          const {view,pending,conflict}=optimisticOrder(order,queue),disabled=actionBusy||pending||conflict||(customer&&!online);
          return <Card key={order.id}><View style={s.between}><Text style={s.bold}>{customer?order.type==="recurring"?"Regular delivery":"Extra delivery":order.customer_name}</Text><Text style={{color:pending?colors.blue:colors.gray,fontWeight:"600"}}>{statusLabel[view.status]}</Text></View>
            {!customer&&<Message text={order.address+(order.mobile?" · "+order.mobile:"")}/>}
            <Text style={s.body}>{order.qty} camper{order.qty===1?"":"s"} · {order.type==="recurring"?"Regular":"Extra"}</Text>
            {pending&&<Message text="Saved on phone · Not synced yet"/>}{conflict&&<Message danger text="Needs review. Open Settings."/>}
            {owner&&order.status==="pending"&&<View style={s.row}><Button grow label="Approve" disabled={disabled} onPress={()=>void perform(make({kind:"order.accept",payload:{id:order.id,version:order.version}}))}/><Button grow label="Decline" tone="outline" disabled={disabled} onPress={()=>void perform(make({kind:"order.reject",payload:{id:order.id,version:order.version}}))}/></View>}
            {staff&&canDeliver(order)&&<View style={s.row}><Button grow label="Delivered" tone="green" disabled={disabled||day>todayIndia()} onPress={()=>setEdit({type:"deliver",order})}/>{owner&&<Button grow label={selected.includes(order.id)?"Selected":"Select"} tone={selected.includes(order.id)?"main":"outline"} disabled={disabled} onPress={()=>setSelected(current=>current.includes(order.id)?current.filter(id=>id!==order.id):[...current,order.id])}/>}</View>}
            {role==="driver"&&(order.status==="delivered"||order.status==="assigned")&&<Button tone="outline" label="Record return" disabled={disabled} onPress={()=>void (()=>{setEdit({type:"return",customer:{id:order.customer_id,name:order.customer_name,mobile:order.mobile,address:order.address,rate_paise:0,default_qty:1,opening_held:0,frequency:"none",start_day:null,weekdays:0,version:0,held:0,due_paise:0}});})()}/>}
            {(owner||customer)&&canCancel(order)&&<Button tone="link" label="Cancel delivery" disabled={disabled} onPress={()=>cancel(order)}/>}
          </Card>;
        })}
        {!snapshot.orders.length&&<Card><Message text={busy?"Loading…":!last&&!online?"No saved deliveries for this date.":customer?"No deliveries on this date.":"No deliveries to show."}/></Card>}
      </>}
      {page==="pending"&&owner&&<><Heading text="New customers"/>{snapshot.registrations?.map(r=><Card key={r.id}><Text style={s.bold}>{r.name}</Text><Message text={r.mobile+" · "+r.address}/><View style={s.row}><Button grow label="Approve" disabled={!online||actionBusy} onPress={()=>confirm("Approve customer?",r.name,()=>void perform(make({kind:"registration.approve",payload:{id:r.id,version:r.version}})))}/><Button grow tone="outline" label="Decline" disabled={!online||actionBusy} onPress={()=>confirm("Decline request?",r.name,()=>void perform(make({kind:"registration.reject",payload:{id:r.id,version:r.version}})))}/></View></Card>)}{!snapshot.registrations?.length&&<Message text="No new customer requests."/>}
      <Heading text="Extra orders"/>{snapshot.pendingOrders?.map(order=><Card key={order.id}><View style={s.between}><Text style={s.bold}>{order.customer_name}</Text><Text style={s.sub}>{order.day}</Text></View><Message text={order.qty+" camper(s) · "+order.address}/><View style={s.row}><Button grow label="Approve" disabled={actionBusy||entityPending(queue,order.id)} onPress={()=>void perform(make({kind:"order.accept",payload:{id:order.id,version:order.version}}))}/><Button grow label="Decline" tone="outline" disabled={actionBusy||entityPending(queue,order.id)} onPress={()=>void perform(make({kind:"order.reject",payload:{id:order.id,version:order.version}}))}/></View>{entityPending(queue,order.id)&&<Message text="Change saved on this phone."/>}</Card>)}{!snapshot.pendingOrders?.length&&<Message text="No extra delivery requests."/>}<Button tone="link" label="View all orders" onPress={()=>setPage("orders")}/></>}
      {page==="customers"&&owner&&<><Heading text="Customers"/><Field label="Search customers" value={search} onChangeText={setSearch}/>{snapshot.customers?.filter(c=>c.name.toLowerCase().includes(search.trim().toLowerCase())||c.mobile?.includes(search.trim())).map(p=><Card key={p.id}><View style={s.between}><Text style={s.bold}>{p.name}</Text><Text style={s.bold}>{money(p.due_paise)}</Text></View><Message text={p.address+" · "+p.held+" held · "+money(p.rate_paise)+" each"}/>
       {entityPending(queue,p.id)&&<Message text="A change for this customer is saved on this phone."/>}
       <View style={s.row}><Button grow label="Rate" tone="outline" disabled={actionBusy||entityPending(queue,p.id)} onPress={()=>setEdit({type:"rate",customer:p})}/><Button grow label="Schedule" tone="outline" disabled={actionBusy||entityPending(queue,p.id)} onPress={()=>setEdit({type:"schedule",customer:p})}/></View>
       <View style={s.row}><Button grow label="Payment" disabled={actionBusy} onPress={()=>setEdit({type:"payment",customer:p})}/><Button grow label="Return" tone="outline" disabled={actionBusy} onPress={()=>setEdit({type:"return",customer:p})}/><Button grow label="History" tone="outline" onPress={()=>{setHistoryCustomer(p);setPage("history");}}/></View><Button tone="outline" label="Extra delivery" disabled={actionBusy} onPress={()=>setEdit({type:"extra",customer:p})}/></Card>)}
       {!snapshot.customers?.length&&<Message text="No active customers yet. Approve customer requests to get started."/>}</>}
      {page==="schedule"&&customer&&<><Heading text="Your schedule"/>{profile?<Card><Text style={s.bold}>{({daily:"Every day",alternate:"Alternate days",weekly:"Weekly",custom:"Selected days",none:"Paused"})[profile.frequency]}</Text><Text style={s.body}>{profile.default_qty} camper(s)</Text><Message text={profile.start_day?"Starting "+profile.start_day:"No start date set"}/><Button label="Change schedule" disabled={!online||actionBusy} onPress={()=>setEdit({type:"schedule",customer:profile})}/><Message text="To skip one delivery, open Orders, choose the date and cancel that delivery."/></Card>:<Message text="Refresh to see your schedule."/>}</>}
      {page==="history"&&(customer?profile:historyCustomer)&&<>{owner&&<Button label="Back to customers" tone="link" onPress={()=>setPage("customers")}/>}<HistoryPanel key={(customer?profile:historyCustomer)!.id} client={client} userId={session.user.id} customer={(customer?profile:historyCustomer)!} online={online} previous={previous} setPrevious={value=>{setNotificationPeriod(undefined);setPrevious(value);}} notificationPeriod={customer?notificationPeriod:undefined} queue={queue} revision={last} onCorrection={owner?setCorrection:undefined}/>{customer&&!!business.upi&&<Card><Heading text="Pay directly"/><Text style={s.body}>{business.upi}</Text><Message text="Contact the owner to confirm a payment. This app does not process payments."/></Card>}</>}
      {page==="settings"&&<><Heading text="Settings"/><Card><Text style={s.bold}>{business.name}</Text><Text style={s.body}>{session.user.mobile}</Text><Message text={last?"Last synced "+new Date(last).toLocaleString("en-IN"):"No sync for this date yet."}/><Button label={busy?"Syncing…":"Sync now"} disabled={!online||busy} onPress={()=>void syncRef.current(dayRef.current)}/>
      {staff&&<Message text={pendingCount+" waiting · "+conflicts+" need review"}/>}</Card><Card><Heading text="Notifications"/><Button tone="outline" label={push.enabled?"Turn off notifications":"Enable notifications"} disabled={!online||push.working} onPress={()=>void (push.enabled?push.disable():push.enable())}/>{!!push.message&&<Message text={push.message}/>}</Card>
      {queue.map(item=><Card key={item.id}><Text style={s.bold}>{item.day+" · "+item.commands.length+" change(s)"}</Text><Message text={item.status==="pending"?"Saved on phone. Will sync when connected.":item.message??"This change needs review."} danger={item.status==="conflict"}/>
        {item.status==="conflict"&&<Button tone="red" label="Discard this change" disabled={busy} onPress={()=>confirm("Discard unsynced change?","Only this local change will be removed. Check the actual delivery or payment before trying again.",()=>void local.finish(session.user.id,item.id).then(()=>local.outbox(session.user.id)).then(setQueue))}/>}</Card>)}
      <Button tone="red" label="Sign out" disabled={busy||actionBusy} onPress={()=>void signOut()}/></>}
    </ScrollView>
    <View style={{flexDirection:"row",backgroundColor:"white",borderTopWidth:1,borderColor:colors.line}}>
      {pages.map(p=><Pressable key={p.key} accessibilityRole="tab" accessibilityState={{selected:page===p.key}} style={{flex:1,alignItems:"center",justifyContent:"center",minHeight:55,padding:4,borderTopWidth:3,borderColor:page===p.key?colors.blue:"transparent"}} onPress={()=>{setPage(p.key);setHistoryCustomer(undefined);setNotificationPeriod(undefined);setSearch("");}}><Text style={{fontSize:13,fontWeight:"600",color:page===p.key?colors.blue:colors.gray}}>{p.label}</Text></Pressable>)}
    </View>
    {correction&&<CorrectionModal key={correction.id} entry={correction} close={()=>setCorrection(undefined)} send={perform}/>}
    {edit&&<EditModal key={edit.type+("order" in edit?edit.order.id:edit.customer.id)} edit={edit} day={day} close={()=>setEdit(undefined)} send={perform}/>}
  </SafeAreaView>;
}
