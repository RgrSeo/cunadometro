import { nuevaPartida, unir, quitar, empezar, siguiente, votar, todosVotaron, revelar, vista } from "./game.js";

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sin I ni O para no confundir
const codigo = () => Array.from({ length: 4 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/crear" && req.method === "POST") {
      // Busca un código libre
      for (let i = 0; i < 8; i++) {
        const code = codigo();
        const stub = env.ROOM.get(env.ROOM.idFromName(code));
        const r = await stub.fetch(`https://room/crear?code=${code}`, { method: "POST" });
        if (r.ok) return Response.json({ code });
      }
      return Response.json({ error: "No se pudo crear la partida" }, { status: 500 });
    }
    const m = url.pathname.match(/^\/ws\/([A-Z]{4})$/);
    if (m) {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Se esperaba websocket", { status: 426 });
      const stub = env.ROOM.get(env.ROOM.idFromName(m[1]));
      return stub.fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.s = null;
    ctx.blockConcurrencyWhile(async () => { this.s = (await ctx.storage.get("s")) || null; });
  }

  async guardar() {
    await this.ctx.storage.put("s", this.s);
    const s = this.s;
    if ((s.phase === "question" || s.phase === "reveal") && s.deadline) await this.ctx.storage.setAlarm(s.deadline);
    else await this.ctx.storage.deleteAlarm();
  }

  emitir() {
    const msg = JSON.stringify({ t: "estado", s: vista(this.s), now: Date.now() });
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch (e) {} }
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/crear") {
      if (this.s && Date.now() - this.s.updatedAt < 6 * 3600e3) return new Response("ocupado", { status: 409 });
      this.s = nuevaPartida(url.searchParams.get("code"), Date.now());
      await this.guardar();
      return new Response("ok");
    }
    if (!this.s) return new Response("No existe esa partida", { status: 404 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!this.s) { ws.send(JSON.stringify({ t: "error", msg: "La partida ya no existe" })); return; }
    const now = Date.now(); const s = this.s; let err = null;
    if (m.t === "hola") {
      ws.serializeAttachment({ id: m.id });
      if (s.players.some(p => p.id === m.id)) err = null; // reconexión
      else if (m.name) err = unir(s, m.id, m.name, now);
      ws.send(JSON.stringify({ t: "estado", s: vista(s), now }));
      if (err) { ws.send(JSON.stringify({ t: "error", msg: err })); return; }
    } else {
      const id = ws.deserializeAttachment()?.id;
      if (!id) return;
      if (m.t === "unir") err = unir(s, id, m.name, now);
      else if (m.t === "salir") quitar(s, id, now);
      else if (m.t === "empezar") err = empezar(s, id, now);
      else if (m.t === "votar") { err = votar(s, id, m.target, now); if (!err && todosVotaron(s)) revelar(s, now); }
      else if (m.t === "siguiente") {
        if (id !== s.hostId) err = "Solo el anfitrión puede pasar";
        else if (s.phase === "question") revelar(s, now);
        else if (s.phase === "reveal") siguiente(s, now);
      }
      else if (m.t === "otra") {
        if (id !== s.hostId) err = "Solo el anfitrión";
        else { s.phase = "lobby"; s.qi = -1; s.results = []; s.votes = {}; s.deadline = 0; for (const p of s.players) { s.scores[p.id] = 0; s.times[p.id] = []; } }
      }
      if (err) { ws.send(JSON.stringify({ t: "error", msg: err })); return; }
    }
    await this.guardar();
    this.emitir();
  }

  async alarm() {
    if (!this.s) return;
    const now = Date.now();
    if (this.s.phase === "question" && now >= this.s.deadline - 50) revelar(this.s, now);
    else if (this.s.phase === "reveal" && now >= this.s.deadline - 50) siguiente(this.s, now);
    else { await this.guardar(); return; }
    await this.guardar();
    this.emitir();
  }

  async webSocketClose(ws) { try { ws.close(); } catch (e) {} }
  async webSocketError(ws) { try { ws.close(); } catch (e) {} }
}
