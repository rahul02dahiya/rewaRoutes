import type { Session,User } from "./model";
export class ApiError extends Error {
  constructor(public status:number,public code:string,message:string){super(message);}
}
export type Me={user:User;business:{name:string;upi:string}};

export class BetaClient {
  private current:Session|null=null;
  private generation=0;
  private refreshing:Promise<Session>|null=null;
  private persistQueue:Promise<void>=Promise.resolve();
  private write(value:Session|null,generation:number){
    const work=this.persistQueue.catch(()=>{}).then(async()=>{if(generation===this.generation)await this.persist(value);});
    this.persistQueue=work;return work;
  }
  constructor(private base:string,private persist:(session:Session|null)=>Promise<void>){}
  get session(){return this.current;}
  restore(session:Session|null){this.generation++;this.current=session;this.refreshing=null;}
  async setSession(session:Session){
    const generation=++this.generation;this.current=session;this.refreshing=null;await this.write(session,generation);
  }
  async clear(){
    const generation=++this.generation;this.current=null;this.refreshing=null;await this.write(null,generation);
  }
  private async raw<T>(path:string,method:string,body?:unknown,token?:string):Promise<T>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20_000);
    try{
      const r=await fetch(this.base.replace(/\/$/,"")+path,{method,signal:controller.signal,headers:{
        "Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})
      },...(body===undefined?{}:{body:JSON.stringify(body)})});
      const result=await r.json().catch(()=>null);
      if(!r.ok)throw new ApiError(r.status,result?.code??"temporary_error",result?.message??"Could not connect. Try again.");
      return result as T;
    }finally{clearTimeout(timer);}
  }
  publicRequest<T>(path:string,body:unknown){return this.raw<T>(path,"POST",body);}
  private renew(){
    if(this.refreshing)return this.refreshing;
    const session=this.current,generation=this.generation;
    if(!session)throw new ApiError(401,"session_expired","Please sign in again.");
    const work=(async()=>{
      const next=await this.raw<Session>("/auth/refresh","POST",{refreshToken:session.refreshToken});
      if(generation!==this.generation||next.user.id!==session.user.id)throw new ApiError(401,"session_expired","Please sign in again.");
      this.current=next;await this.write(next,generation);
      if(generation!==this.generation)throw new ApiError(401,"session_expired","Please sign in again.");
      return next;
    })();
    this.refreshing=work;
    void work.then(()=>{if(this.refreshing===work)this.refreshing=null;},()=>{if(this.refreshing===work)this.refreshing=null;});
    return work;
  }
  async request<T>(path:string,method="GET",body?:unknown){
    const session=this.current,generation=this.generation;
    if(!session)throw new ApiError(401,"session_expired","Please sign in again.");
    try{return await this.raw<T>(path,method,body,session.accessToken);}
    catch(e){
      if(!(e instanceof ApiError)||e.status!==401)throw e;
      if(generation!==this.generation||!this.current)throw e;
      // Another request may already have refreshed; do not replay the old refresh token.
      const next=this.current.accessToken!==session.accessToken?this.current:await this.renew();
      return this.raw<T>(path,method,body,next.accessToken);
    }
  }
  async updateUser(user:User){
    if(!this.current||this.current.user.id!==user.id)return;
    const next={...this.current,user};
    const generation=this.generation;this.current=next;await this.write(next,generation);
  }
  async revoke(session:Session){
    await this.raw("/auth/logout","POST",{},session.accessToken);
  }
}
