import {Miniflare} from 'miniflare';
const mf=new Miniflare({workers:[{modules:true,scriptPath:'src/index.js',compatibilityDate:'2026-12-01',durableObjects:{RELAY:{className:'TestRelay',useSQLite:true}},bindings:{AGENT_TOKEN:'a'.repeat(64),TEST_TOKEN:'b'.repeat(64)}}],host:'127.0.0.1',port:8787});
console.log(String(await mf.ready));
process.on('SIGTERM',async()=>{await mf.dispose();process.exit()});
