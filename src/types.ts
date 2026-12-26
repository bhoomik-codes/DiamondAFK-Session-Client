export type State = 'offline'|'authenticating'|'connecting'|'online'|'retry_wait'|'stopping'|'error';
export interface Server {id:string;label:string;host:string;port:number;version:string;authorization:string;allowReconnect:boolean;allowChat:boolean;allowInventory:boolean;allowPlayerInfo:boolean;allowViewer:boolean;testOnly?:boolean}
export interface DeviceCode {userCode:string;verificationUri:string;expiresAt:string}
export interface Account {id:string;label:string;serverId:string;username:string|null;profileId:string|null;state:State;server:string;version:string;uptimeMs:number;latencyMs:number|null;lastConnectedAt:string|null;disconnectReason:string|null;lastError:string|null;playerCount:number|null;deviceCode?:DeviceCode}
export type SessionEvent = {at:string;accountId:string;type:string;message:string}
export type Snapshot = {capturedAt:string;items:{slot:number;name:string;count:number;displayName:string}[]}
export type Players = {capturedAt:string;players:{username:string;ping:number|null}[]}
export type View = {capturedAt:string;position:{x:number;y:number;z:number};yaw:number;pitch:number;blocks:{x:number;y:number;z:number;name:string}[]}
export type WorkerMessage =
  | {type:'device';code:DeviceCode}
  | {type:'profile';username:string;profileId:string}
  | {type:'connecting'}
  | {type:'online';username:string;version:string}
  | {type:'error';message:string}
  | {type:'end';reason:string;retryable:boolean}
  | {type:'chat';text:string}
  | {type:'snapshot';latencyMs:number|null;inventory:Snapshot|null;players:Players|null;view:View|null;rssBytes:number;heapUsedBytes:number};
export type WorkerInit = {type:'init';account:Account;server:Server;dataDir:string;clientId:string;testUsername?:string};
