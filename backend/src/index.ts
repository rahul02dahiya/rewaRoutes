import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { active,authenticate,logout,me,register,rotate,signIn } from "./auth";
import { bulkAssign,runCommand,syncPush } from "./commands";
import { customers,drivers,history,orders,pending,snapshot } from "./queries";
import { deactivateDevice,notificationJob,registerDevice } from "./notifications";
import { ApiError,type AppEnv,type Env } from "./types";

export const app=new Hono<AppEnv>();
app.use("*",async(c,next)=>{await next();c.header("Cache-Control","no-store");c.header("X-Content-Type-Options","nosniff");});
app.use("*",bodyLimit({maxSize:64*1024,onError:c=>c.json({code:"invalid_details",message:"Request is too large."},413)}));
app.onError((error,c)=>{
  if(error instanceof ApiError)return c.json({code:error.code,message:error.message},error.status);
  // No passwords, token, customer or SQL details in client response or logs.
  console.error("Beta API request failed",error.name);
  return c.json({code:"temporary_error",message:"Something went wrong. Try again."},500);
});
app.notFound(c=>c.json({code:"not_found",message:"Not found."},404));
app.get("/health",c=>c.json({ok:true}));
app.post("/auth/register",register);
app.post("/auth/login",signIn);
app.post("/auth/refresh",rotate);
app.use("*",authenticate);
app.get("/me",me);
app.post("/auth/logout",logout);
app.post("/devices/register",registerDevice);
app.post("/devices/deactivate",deactivateDevice);
app.use("*",active);
app.get("/registrations",pending);
app.get("/drivers",drivers);
app.get("/customers",customers);
app.get("/customers/:id/history",history);
app.get("/orders",orders);
app.post("/commands",runCommand);
app.post("/orders/bulk-assign",bulkAssign);
app.get("/sync/bootstrap",snapshot);
app.get("/sync/changes",snapshot);
app.post("/sync/push",syncPush);
export default {fetch:app.fetch,scheduled(_controller:ScheduledController,env:Env,ctx:ExecutionContext){ctx.waitUntil(notificationJob(env));}};
