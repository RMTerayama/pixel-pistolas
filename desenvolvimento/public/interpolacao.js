// ---------- interpolação ----------
function lerpAngle(a, b, t) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }
function interpView(G,snaps,clockOffset,delay) {
  if (!snaps.length) return { players: [], bullets: [] };
  const rt = performance.now() + clockOffset - delay;
  let s0 = snaps[0], s1 = snaps[snaps.length - 1];
  for (let i = snaps.length - 1; i > 0; i--) {
    if (snaps[i - 1].ts <= rt) { s0 = snaps[i - 1]; s1 = snaps[i]; break; }
  }
  const t = s1.ts > s0.ts ? Math.max(0, Math.min(1, (rt - s0.ts) / (s1.ts - s0.ts))) : 1;
  const players = [];
  for (const p1 of s1.p.values()) {
    const p0 = s0.p.get(p1.id);
    if (!p0 || !p0.al || !p1.al) { players.push({ ...p1, jz: G.jumpHeight(p1.j), mv: false }); continue; }
    const x = p0.x + (p1.x - p0.x) * t, y = p0.y + (p1.y - p0.y) * t;
    players.push({ ...p1, x, y, a: lerpAngle(p0.a, p1.a, t), jz: G.jumpHeight(p0.j + (p1.j - p0.j) * t),
      mv: Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y) > 0.2 });
  }
  const bullets = [];
  for (const b1 of s1.b.values()) {
    const b0 = s0.b.get(b1[0]);
    if (b0) bullets.push([b0[1] + (b1[1] - b0[1]) * t, b0[2] + (b1[2] - b0[2]) * t, b1[5], b1[0]]);
    else if (t > 0.5) bullets.push([b1[1], b1[2], b1[5], b1[0]]);
  }
  return { players, bullets };
}
