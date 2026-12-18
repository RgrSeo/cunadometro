import * as g from "../src/game.js";
import assert from "node:assert/strict";
let t = 1000; const s = g.nuevaPartida("ABCD", t);
assert.equal(g.unir(s,"a","Paco",t), null);
assert.equal(g.unir(s,"b","Mari",t), null);
assert.equal(g.empezar(s,"a",t), "Hacen falta al menos 3 jugadores");
assert.equal(g.unir(s,"c","Antonio",t), null);
assert.match(g.unir(s,"d","paco",t), /cogío/);
assert.equal(g.empezar(s,"b",t), "Solo el que creó la partida puede empezar");
assert.equal(g.empezar(s,"a",t,()=>0.3), null);
assert.equal(s.phase,"question"); assert.equal(s.order.length,10);
assert.match(g.unir(s,"z","Nuevo",t), /empezao/);
for (let q=0;q<10;q++){
  assert.equal(g.votar(s,"a","a",t+100), "A ti mismo no, listillo");
  g.votar(s,"a","b",t+1000); g.votar(s,"b","a",t+2000);
  assert.equal(g.todosVotaron(s), false);
  if (q%2) g.votar(s,"c","b",t+29000); // a veces c no vota
  g.revelar(s,t+30000);
  assert.equal(s.phase,"reveal");
  const v = g.vista(s); assert.ok(!("votes" in v)); assert.ok(v.resultado);
  g.siguiente(s,t+40000); t+=40000;
}
assert.equal(s.phase,"final");
const p = g.premios(s);
console.log(JSON.stringify({ranking:p.ranking.map(r=>[r.name,r.puntos,Math.round(r.media)]), cunaos:p.cunaos.map(c=>c.name), rayo:p.rayo.name, tortuga:p.tortuga.name, esp:p.especialidad}, null, 0));
assert.equal(p.cunaos[0].name,"Mari"); assert.equal(p.rayo.name,"Paco"); assert.equal(p.tortuga.name,"Antonio");
console.log("OK");
