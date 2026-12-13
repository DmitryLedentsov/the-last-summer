// Framework is a private repository. Copy its actual SDK at build time; do not
// publish that repository's source in this game's Git history.
import {copyFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),fw=resolve(process.env.MF_SOURCE_DIR||resolve(root,'../multiplayer-framework'));
const source=resolve(fw,'framework/mf-js-sdk/index.js');
if(!existsSync(source))throw Error('Set MF_SOURCE_DIR to a checkout of multiplayer-framework');
mkdirSync(resolve(root,'vendor'),{recursive:true});
copyFileSync(source,resolve(root,'vendor/mf-client.js'));
copyFileSync(resolve(root,'node_modules/@stomp/stompjs/esm6/index.js'),resolve(root,'vendor/stomp-entry.js'));
// STOMP's ES module has relative imports. Preserve the complete directory.
import {cpSync} from 'node:fs';
cpSync(resolve(root,'node_modules/@stomp/stompjs/esm6'),resolve(root,'vendor/stomp'),{recursive:true});
