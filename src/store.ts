import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import type {Account,SessionEvent} from './types';
export type StoredAccount=Pick<Account,'id'|'label'|'serverId'|'username'|'profileId'|'state'|'lastConnectedAt'|'disconnectReason'|'lastError'>;
export class Store{
  readonly db:DatabaseSync;
  constructor(root:string){mkdirSync(root,{recursive:true,mode:0o700});this.db=new DatabaseSync(join(root,'runtime.db'));this.db.exec(`
    PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,label TEXT NOT NULL,serverId TEXT NOT NULL,username TEXT,profileId TEXT UNIQUE,state TEXT NOT NULL,lastConnectedAt TEXT,disconnectReason TEXT,lastError TEXT);
    CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,at TEXT NOT NULL,accountId TEXT NOT NULL REFERENCES accounts(id),type TEXT NOT NULL,message TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS events_account ON events(accountId,seq);
  `);}
  accounts(){return this.db.prepare('SELECT * FROM accounts ORDER BY label,id').all() as unknown as StoredAccount[]}
  put(a:StoredAccount){this.db.prepare('INSERT INTO accounts VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET label=excluded.label,serverId=excluded.serverId,username=excluded.username,profileId=excluded.profileId,state=excluded.state,lastConnectedAt=excluded.lastConnectedAt,disconnectReason=excluded.disconnectReason,lastError=excluded.lastError').run(a.id,a.label,a.serverId,a.username,a.profileId,a.state,a.lastConnectedAt,a.disconnectReason,a.lastError);}
  record(e:SessionEvent){this.db.prepare('INSERT INTO events(at,accountId,type,message) VALUES (?,?,?,?)').run(e.at,e.accountId,e.type,e.message);
    this.db.prepare('DELETE FROM events WHERE seq IN (SELECT seq FROM events WHERE accountId=? ORDER BY seq DESC LIMIT -1 OFFSET 1000)').run(e.accountId);}
  events(id?:string):SessionEvent[]{return (id?this.db.prepare('SELECT at,accountId,type,message FROM events WHERE accountId=? ORDER BY seq DESC LIMIT 200').all(id):this.db.prepare('SELECT at,accountId,type,message FROM events ORDER BY seq DESC LIMIT 200').all()) as unknown as SessionEvent[]}
  close(){this.db.close()}
}
