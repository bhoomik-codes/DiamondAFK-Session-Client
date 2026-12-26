import {Authflow, type MinecraftJavaProfile, type MinecraftJavaCertificates, type CacheFactory} from 'prismarine-auth';
import type {DeviceCode} from './types';
import {Vault} from './vault';
export interface Identity {token:string;profile:MinecraftJavaProfile;certificates:MinecraftJavaCertificates}
export interface AuthProvider {authenticate(id:string,onCode:(code:DeviceCode)=>void):Promise<Identity>}
type DeviceResponse={userCode?:string;verificationUri?:string;expiresIn?:number;user_code?:string;verification_uri?:string;expires_in?:number};
type FlowFactory=(id:string,cache:CacheFactory,clientId:string,onCode:(result:DeviceResponse)=>void)=>Pick<Authflow,'getMinecraftJavaToken'>;
export function normalizeDeviceCode(code:DeviceResponse):DeviceCode{
  const uri=new URL(code.verificationUri??code.verification_uri??'');
  const userCode=code.userCode??code.user_code;
  const seconds=code.expiresIn??code.expires_in;
  if(uri.protocol!=='https:'||uri.username||uri.password||!['microsoft.com','www.microsoft.com','login.microsoftonline.com','login.live.com','aka.ms'].includes(uri.hostname))throw Error('Unexpected Microsoft verification URI');
  if(typeof userCode!=='string'||!/^[A-Z0-9-]{4,32}$/i.test(userCode)||typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<=0)throw Error('Invalid device-code response');
  return {userCode,verificationUri:uri.href,expiresAt:new Date(Date.now()+Math.min(1200,seconds)*1000).toISOString()};
}
const defaultFlow:FlowFactory=(id,cache,clientId,onCode)=>new Authflow(id,cache,{flow:'msal',msalConfig:{auth:{clientId,authority:'https://login.microsoftonline.com/consumers'}}},onCode);
export class MicrosoftDeviceAuth implements AuthProvider {
  constructor(private vault:Vault,private clientId:string,private flowFactory:FlowFactory=defaultFlow){}
  async authenticate(id:string,onCode:(code:DeviceCode)=>void):Promise<Identity>{
    if(!this.clientId)throw Error('Microsoft public-client application ID is not configured');
    // Registered public client; device-code OAuth only. Never accepts a password.
    const auth=this.flowFactory(id,this.vault.cache(id),this.clientId,code=>onCode(normalizeDeviceCode(code)));
    const {token,profile,certificates}=await auth.getMinecraftJavaToken({fetchProfile:true,fetchCertificates:true,fetchEntitlements:true});
    if(!token||!profile?.id||!/^[a-zA-Z0-9_]{1,16}$/.test(profile.name))throw Error('No valid Minecraft Java profile');
    return {token,profile,certificates};
  }
}
