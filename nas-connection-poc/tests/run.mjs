import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['tests/serve-local.mjs'],{stdio:['ignore','pipe','inherit']});
try {
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Local server startup timed out')),10000);server.stdout.on('data',b=>{if(b.toString().includes('127.0.0.1')){clearTimeout(t);resolve()}});server.once('exit',()=>{clearTimeout(t);reject(Error('Local server exited'))})});
 for(const file of ['tests/integration.mjs','tests/python-agent.mjs','tests/file-agent.mjs','tests/large-agent.mjs']){const code=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,['--test',file],{stdio:'inherit',env:process.env});p.once('exit',resolve);p.once('error',reject)});if(code!==0)throw Error('Test failed: '+file)}
} finally {server.kill();}
