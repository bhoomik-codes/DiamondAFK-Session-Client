import type {Manager} from './manager';
// The existing website RUNTIME_API.md has not been supplied. These are
// internal typed operations, NOT claims about the existing website API.
export interface RuntimeOperations{
  start(id:string):ReturnType<Manager['start']>;
  stop(id:string):ReturnType<Manager['stop']>;
  status():ReturnType<Manager['status']>;
  history(id:string):ReturnType<Manager['history']>;
}
export function localOperations(manager:Manager):RuntimeOperations{
  return {start:id=>manager.start(id),stop:id=>manager.stop(id),status:()=>manager.status(),history:id=>manager.history(id)};
}
export const websiteAdapterStatus={enabled:false,reason:'RUNTIME_API.md and actual backend contract required; no production endpoints configured'} as const;
