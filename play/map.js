// Draws a track as a small map, for the menus and the corner of the screen.

export function drawMap(cv, T, w, plain) {
  const g = cv.getContext('2d'),
    W = cv.width,
    H = cv.height,
    t = T.table;
  g.clearRect(0, 0, W, H);
  const hx = t.hx + t.r,
    hz = t.hz + t.r,
    k = (Math.min(W / hx, H / hz) / 2) * 0.94;
  const X = x => W / 2 + (x - t.x) * k,
    Y = z => H / 2 + (z - t.z) * k;
  if (!plain) {
    g.fillStyle = w.ui;
    g.fillRect(0, 0, W, H);
    if (w.rooms) {
      const q = W / 80;
      for (let x = 0; x < 80; x++)
        for (let y = 0; y * q < H; y++) {
          const wx = t.x + ((x + 0.5) * q - W / 2) / k,
            wz = t.z + ((y + 0.5) * q - H / 2) / k;
          if (Math.abs(wx - t.x) < hx && Math.abs(wz - t.z) < hz) {
            g.fillStyle = T.zoneAt(wx, wz).ui;
            g.fillRect(x * q, y * q, q + 1, q + 1);
          }
        }
    }
  }
  const path = () => {
    g.beginPath();
    for (let i = 0; i < T.n; i++) g.lineTo(X(T.x[i]), Y(T.z[i]));
    g.closePath();
  };
  g.lineJoin = 'round';
  path();
  g.strokeStyle = '#1d1420';
  g.lineWidth = T.W * k * (plain ? 1 : 1.1) + 5;
  g.stroke();
  path();
  g.strokeStyle = '#fff';
  g.lineWidth = Math.max(4, T.W * k * 0.8);
  g.stroke();
  if (!plain) {
    g.save();
    g.fillStyle = '#7fd4e8';
    g.globalAlpha = 0.75;
    for (const p of T.waters)
      g.fillRect(X(p.x - p.hx - p.r), Y(p.z - p.hz - p.r), (p.hx + p.r) * 2 * k, (p.hz + p.r) * 2 * k);
    g.restore();
  }
  if (!plain)
    for (const p of T.pits) {
      g.fillStyle = '#1d1420';
      g.save();
      g.translate(X(p.x), Y(p.z));
      g.rotate(p.a);
      g.fillRect(-(p.hx + p.r) * k, -(p.hz + p.r) * k, (p.hx + p.r) * 2 * k, (p.hz + p.r) * 2 * k);
      g.restore();
    }
  g.save();
  g.translate(X(T.x[0]), Y(T.z[0]));
  g.rotate(T.a[0]);
  g.fillStyle = '#d9281e';
  g.fillRect(-3, -T.W * k * 0.6, 6, T.W * k * 1.2);
  g.restore();
  return { X, Y };
}
