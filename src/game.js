// Lógica pura del Cuñadómetro (sin red), para poder probarla aparte.

export const PREGUNTAS = [
  "¿Quién se duerme en el sofá antes del turrón?",
  "¿Quién no se está enterando de qué va este juego?",
  "¿Quién se pone más «contento» con la bebida?",
  "¿Quién regala siempre lo mismo (calcetines, colonia…)?",
  "¿Quién se queda con el último langostino sin preguntar?",
  "¿Quién dice «a mí ponme poquito» y se llena el plato hasta arriba?",
  "¿Quién sigue con el gorro de Papá Noel a las tres de la mañana?",
  "¿Quién manda felicitaciones por WhatsApp con gifs llenos de purpurina?",
  "¿Quién pasa más tiempo mirando el móvil?",
  "¿Quién se está riendo más contestando estas preguntas?",
  "¿Quién felicita siempre el primero los cumpleaños por WhatsApp?",
  "¿Quién acaba siempre tocando la pandereta (o lo que pille)?",
  "¿Quién llega siempre el último a la cena?",
  "¿Quién tiene el móvil pegao al careto porque no ve ni tres en un burro?",
  "¿Quién va el último contestando?",
];

export const N_PREGUNTAS = 10;
export const T_PREGUNTA = 30000; // ms para votar
export const T_REVELAR = 9000;   // ms mostrando el resultado antes de pasar sola
export const MAX_JUGADORES = 20;

export function nuevaPartida(code, now) {
  return {
    code, phase: "lobby", hostId: null, players: [], order: [], qi: -1,
    votes: {}, voteTimes: {}, qStart: 0, deadline: 0,
    times: {}, scores: {}, results: [], createdAt: now, updatedAt: now,
  };
}

export function unir(s, id, name, now) {
  name = String(name || "").trim().slice(0, 18);
  if (!id || !name) return "Falta el nombre";
  const ya = s.players.find(p => p.id === id);
  if (ya) { ya.name = name; s.updatedAt = now; return null; }
  if (s.phase !== "lobby") return "La partida ya ha empezao. Espera a la siguiente.";
  if (s.players.length >= MAX_JUGADORES) return "La mesa está llena";
  if (s.players.some(p => p.name.toLowerCase() === name.toLowerCase())) return "Ese nombre ya está cogío. Ponte otro (o un mote).";
  s.players.push({ id, name });
  if (!s.hostId) s.hostId = id;
  s.scores[id] = 0; s.times[id] = [];
  s.updatedAt = now;
  return null;
}

export function quitar(s, id, now) {
  if (s.phase !== "lobby") return;
  s.players = s.players.filter(p => p.id !== id);
  delete s.scores[id]; delete s.times[id];
  if (s.hostId === id) s.hostId = s.players[0]?.id || null;
  s.updatedAt = now;
}

function barajar(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function empezar(s, id, now, rnd = Math.random) {
  if (id !== s.hostId) return "Solo el que creó la partida puede empezar";
  if (s.players.length < 3) return "Hacen falta al menos 3 jugadores";
  s.order = barajar(PREGUNTAS.map((_, i) => i), rnd).slice(0, N_PREGUNTAS);
  s.results = [];
  for (const p of s.players) { s.scores[p.id] = 0; s.times[p.id] = []; }
  s.qi = -1;
  siguiente(s, now);
  return null;
}

export function siguiente(s, now) {
  s.qi++;
  s.votes = {}; s.voteTimes = {};
  if (s.qi >= s.order.length) { s.phase = "final"; s.deadline = 0; s.updatedAt = now; return; }
  s.phase = "question";
  s.qStart = now;
  s.deadline = now + T_PREGUNTA;
  s.updatedAt = now;
}

export function votar(s, id, target, now) {
  if (s.phase !== "question") return "Ahora no se vota";
  if (!s.players.some(p => p.id === id)) return "No estás en la partida";
  if (id === target) return "A ti mismo no, listillo";
  if (!s.players.some(p => p.id === target)) return "Ese no está en la mesa";
  if (s.votes[id]) return "Ya has votado";
  s.votes[id] = target;
  s.voteTimes[id] = Math.min(now - s.qStart, T_PREGUNTA);
  s.updatedAt = now;
  return null;
}

export function todosVotaron(s) {
  return s.players.every(p => s.votes[p.id]);
}

export function revelar(s, now) {
  if (s.phase !== "question") return;
  const counts = {};
  for (const t of Object.values(s.votes)) counts[t] = (counts[t] || 0) + 1;
  const max = Math.max(0, ...Object.values(counts));
  const winners = max > 0 ? Object.keys(counts).filter(k => counts[k] === max) : [];
  for (const [t, n] of Object.entries(counts)) s.scores[t] = (s.scores[t] || 0) + n;
  for (const p of s.players) s.times[p.id].push(s.voteTimes[p.id] ?? T_PREGUNTA);
  const dormidos = s.players.filter(p => !s.votes[p.id]).map(p => p.id);
  s.results.push({ q: s.order[s.qi], winners, max, counts, dormidos });
  s.phase = "reveal";
  s.deadline = now + T_REVELAR;
  s.updatedAt = now;
}

export function premios(s) {
  const media = id => { const t = s.times[id] || []; return t.length ? t.reduce((a, b) => a + b, 0) / t.length : Infinity; };
  const ranking = s.players.map(p => ({ id: p.id, name: p.name, puntos: s.scores[p.id] || 0, media: media(p.id) }))
    .sort((a, b) => b.puntos - a.puntos || a.name.localeCompare(b.name));
  const top = ranking[0]?.puntos || 0;
  const cunaos = ranking.filter(r => r.puntos === top && top > 0);
  const porTiempo = ranking.filter(r => isFinite(r.media)).slice().sort((a, b) => a.media - b.media);
  const rayo = porTiempo[0] || null;
  const tortuga = porTiempo.length > 1 ? porTiempo[porTiempo.length - 1] : null;
  // Especialidad: la pregunta en la que el cuñao sacó más votos
  const especialidad = {};
  for (const c of cunaos) {
    let mejor = null;
    for (const r of s.results) { const n = r.counts[c.id] || 0; if (n > 0 && (!mejor || n > mejor.n)) mejor = { q: r.q, n }; }
    especialidad[c.id] = mejor ? PREGUNTAS[mejor.q] : null;
  }
  return { ranking, cunaos, rayo, tortuga, especialidad };
}

// Vista que se manda a los móviles: nunca incluye quién ha votado a quién.
export function vista(s) {
  const base = {
    code: s.code, phase: s.phase, hostId: s.hostId,
    players: s.players.map(p => ({ id: p.id, name: p.name })),
    qi: s.qi, total: s.order.length, deadline: s.deadline,
    votados: Object.keys(s.votes),
  };
  if (s.phase === "question") base.pregunta = PREGUNTAS[s.order[s.qi]];
  if (s.phase === "reveal") {
    const r = s.results[s.results.length - 1];
    base.pregunta = PREGUNTAS[r.q];
    base.resultado = { winners: r.winners, max: r.max, counts: r.counts, dormidos: r.dormidos || [] };
    base.scores = s.scores;
  }
  if (s.phase === "final") base.premios = premios(s);
  return base;
}
