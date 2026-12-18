import assert from "node:assert/strict";
globalThis.WebSocketPair = class { constructor(){ return [{},{}]; } };
const OrigResponse = globalThis.Response;
globalThis.Response = class extends OrigResponse { constructor(b,o={}){ const st=o.status; super(b,{...o,status: st===101?200:st}); this.webSocket=o.webSocket; } };
const { Room } = await import("../src/worker.js");
const store = new Map(); let alarm = null; const sockets = [];
const ctx = { storage:{ get:async k=>store.get(k), put:async(k,v)=>store.set(k,structuredClone(v)), setAlarm:async t=>alarm=t, deleteAlarm:async()=>alarm=null },
  blockConcurrencyWhile: f=>f(), getWebSockets:()=>sockets, acceptWebSocket:()=>{} };
const room = new Room(ctx, {}); await new Promise(r=>setTimeout(r,5));
assert.equal((await room.fetch(new Request("https://room/crear?code=ABCD",{method:"POST"}))).status, 200);
const mk = (name) => { const ws = { name, inbox:[], att:null, send(m){ this.inbox.push(JSON.parse(m)); }, serializeAttachment(a){this.att=a;}, deserializeAttachment(){return this.att;} }; sockets.push(ws); return ws; };
const last = ws => ws.inbox.filter(m=>m.t==="estado").at(-1).s;
const [a,b,c] = ["Paco","Mari","Antonio"].map(mk);
for (const ws of [a,b,c]) await room.webSocketMessage(ws, JSON.stringify({t:"hola",id:ws.name,name:ws.name}));
assert.equal(last(a).players.length, 3); assert.equal(last(a).hostId, "Paco");
await room.webSocketMessage(b, JSON.stringify({t:"empezar"})); assert.equal(b.inbox.at(-1).msg, "Solo el que creó la partida puede empezar");
await room.webSocketMessage(a, JSON.stringify({t:"empezar"}));
let s = last(c); assert.equal(s.phase,"question"); assert.ok(alarm); console.log("Vista pregunta:", Object.keys(s).join(","));
for (let q=0;q<10;q++){
  await room.webSocketMessage(a, JSON.stringify({t:"votar",target:"Mari"}));
  await room.webSocketMessage(b, JSON.stringify({t:"votar",target:"Paco"}));
  await room.webSocketMessage(c, JSON.stringify({t:"votar",target:"Mari"}));
  assert.equal(last(a).phase,"reveal", "revela sola al votar todos");
  room.s.deadline = Date.now()-1; await room.alarm();  // simula los 9 s
}
s = last(b); assert.equal(s.phase,"final"); assert.ok(!("votes" in s));
console.log("Cuñao:", s.premios.cunaos.map(x=>x.name), "Rayo:", s.premios.rayo?.name, "Tortuga:", s.premios.tortuga?.name);
// reconexión con mismo id
const a2 = mk("Paco"); await room.webSocketMessage(a2, JSON.stringify({t:"hola",id:"Paco",name:"Paco"})); assert.equal(last(a2).phase,"final");
await room.webSocketMessage(a, JSON.stringify({t:"otra"})); assert.equal(last(c).phase,"lobby");
// límite de 30 s por alarma
await room.webSocketMessage(a, JSON.stringify({t:"empezar"})); room.s.deadline=Date.now()-1; await room.alarm(); assert.equal(last(a).phase,"reveal");
console.log("SALA OK");
