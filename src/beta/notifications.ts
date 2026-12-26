import { useCallback,useEffect,useRef,useState } from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { BetaClient } from "./client";
import type { User } from "./model";

const key=(user:string)=>"rewaroutes.beta.push."+user;
export function useBetaNotifications(client:BetaClient,user:User|undefined,online:boolean,onUpdate:(month?:string)=>void){
  const [enabledFor,setEnabledFor]=useState<string|null>(null),[working,setWorking]=useState(false),[message,setMessage]=useState("");
  const account=useRef(user?.id);account.current=user?.id;
  const update=useRef(onUpdate);update.current=onUpdate;
  const userId=user?.id,enabled=!!userId&&enabledFor===userId;
  const enable=useCallback(async(requestPermission:boolean)=>{
    if(!userId||Platform.OS!=="android"||!online)return;
    setWorking(true);setMessage("");
    try{
      // Load the native module only when Beta is in use; no permission prompt
      // unless the user explicitly selects Enable notifications.
      const n=await import("expo-notifications");
      await n.setNotificationChannelAsync("rewa-beta",{name:"Water deliveries",importance:n.AndroidImportance.DEFAULT});
      let permissions=await n.getPermissionsAsync();
      if(permissions.status!=="granted"&&requestPermission)permissions=await n.requestPermissionsAsync();
      if(permissions.status!=="granted"){
        await client.request("/devices/deactivate","POST",{}).catch(()=>{});
        await SecureStore.deleteItemAsync(key(userId));setEnabledFor(null);
        setMessage("Notifications are off. You can still use the app.");return;
      }
      const token=await n.getDevicePushTokenAsync();
      if(token.type!=="android"||typeof token.data!=="string")throw new Error("Android token unavailable");
      if(account.current!==userId||client.session?.user.id!==userId)return;
      await client.request("/devices/register","POST",{token:token.data});
      if(account.current!==userId)return;
      await SecureStore.setItemAsync(key(userId),"yes");setEnabledFor(userId);
      if(requestPermission)setMessage("Notifications enabled.");
    }catch{if(account.current===userId)setMessage("Notifications are not ready on this device. Core features still work.");}
    finally{if(account.current===userId)setWorking(false);}
  },[client,userId,online]);
  const disable=useCallback(async()=>{
    if(!userId||!online)return;
    setWorking(true);setMessage("");
    try{await client.request("/devices/deactivate","POST",{});await SecureStore.deleteItemAsync(key(userId));setEnabledFor(null);setMessage("Notifications turned off.");}
    catch{setMessage("Could not turn off notifications. Connect and try again.");}finally{setWorking(false);}
  },[client,userId,online]);
  useEffect(()=>{
    let live=true;setEnabledFor(null);setMessage("");
    if(!userId)return;
    void SecureStore.getItemAsync(key(userId)).then(v=>{if(live&&v==="yes"){setEnabledFor(userId);if(online)void enable(false);}});
    return ()=>{live=false;};
  },[userId,online,enable]);
  useEffect(()=>{
    if(!enabled||!userId||Platform.OS!=="android"||!online)return;
    let live=true;const subscriptions:{remove():void}[]=[];
    void import("expo-notifications").then(n=>{
      if(!live)return;
      n.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:false,shouldSetBadge:false})});
      subscriptions.push(n.addPushTokenListener(token=>{
        if(live&&account.current===userId&&token.type==="android"&&typeof token.data==="string")void client.request("/devices/register","POST",{token:token.data}).catch(()=>setMessage("Could not refresh notifications."));
      }));
      const open=(response:import("expo-notifications").NotificationResponse)=>{
        if(!live||account.current!==userId)return;
        const data=response.notification.request.content.data;
        const month=data?.type==="bill.monthly"&&typeof data.period==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(data.period)?data.period:undefined;
        update.current(month);
      };
      subscriptions.push(n.addNotificationReceivedListener(()=>update.current()),n.addNotificationResponseReceivedListener(open));
      void n.getLastNotificationResponseAsync().then(value=>{if(live&&value){open(value);void n.clearLastNotificationResponseAsync();}}).catch(()=>{});
    }).catch(()=>{});
    return ()=>{live=false;for(const subscription of subscriptions)subscription.remove();};
  },[enabled,userId,online,client]);
  return {enabled,working,message,enable:()=>enable(true),disable};
}
