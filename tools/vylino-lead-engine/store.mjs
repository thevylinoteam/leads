import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,statSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

// Private, external directory only; never use the public repository or a web root.
export function openStore(filename) {
 if (!filename || !filename.startsWith('/') || filename.endsWith('/')) throw Error('Absolute private DB path required');
 const dir=dirname(resolve(filename));
 mkdirSync(dir,{recursive:true,mode:0o700});
 if ((statSync(dir).mode & 0o077)!==0) throw Error('Database directory must be private (0700)');
 const db=new DatabaseSync(filename);
 db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);');
 db.prepare('INSERT OR IGNORE INTO state VALUES (1,?)').run(JSON.stringify({nextId:1,items:[]}));
 const read=()=>JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body);
 return {
  read,
  transaction(fn) {
   db.exec('BEGIN IMMEDIATE');
   try {
    const state=read(), result=fn(state);
    if(result && typeof result.then==='function')throw Error('Transaction callback must be synchronous');
    db.prepare('UPDATE state SET body=? WHERE id=1').run(JSON.stringify(state));
    db.exec('COMMIT');return result;
   } catch(e){db.exec('ROLLBACK');throw e;}
  },
  close(){db.close();}
 };
}
