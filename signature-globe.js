'use strict';
(() => {
  const hero = document.querySelector('.hero');
  const sphere = document.querySelector('.hero-globe');
  const canvas = sphere && sphere.querySelector('canvas');
  if (!hero || !sphere || !canvas) return;
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) return;
  const texture = new Image();
  texture.decoding = 'async';
  texture.src = '/assets/globe-earth-texture.webp';
  const size = 260;
  canvas.width = canvas.height = size;
  const out = context.createImageData(size, size);
  const rays = [];
  const radius = (size - 3) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - size / 2) / radius, ny = (y - size / 2) / radius;
      const rr = nx * nx + ny * ny;
      if (rr >= 1) continue;
      const nz = Math.sqrt(1 - rr);
      rays.push([4 * (y * size + x), Math.atan2(nx, nz), Math.asin(-ny), nz, nx]);
    }
  }
  function place() {
    const w = hero.clientWidth, h = hero.clientHeight;
    const mobile = window.matchMedia('(max-width:760px)').matches;
    const scale = mobile ? w / 1672 : Math.max(w / 1672, h / 941);
    const dx = mobile ? 0 : w - 1672 * scale;
    const dy = mobile ? 0 : (h - 941 * scale) / 2;
    const diameter = 508 * scale;
    sphere.style.width = diameter + 'px';
    sphere.style.height = diameter + 'px';
    sphere.style.left = (dx + 1440 * scale - diameter / 2) + 'px';
    sphere.style.top = (dy + 367 * scale - diameter / 2) + 'px';
  }
  window.addEventListener('resize', place, { passive: true });
  place();
  texture.onload = () => {
    const map = document.createElement('canvas');
    map.width = texture.naturalWidth;
    map.height = texture.naturalHeight;
    const mc = map.getContext('2d', { willReadFrequently: true });
    if (!mc) return;
    mc.drawImage(texture, 0, 0);
    const pixels = mc.getImageData(0, 0, map.width, map.height).data;
    const W = map.width, H = map.height;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let last = -Infinity;
    function draw(time) {
      // A real spherical projection: longitude advances while landmasses curve at the limb.
      const theta = -Math.PI / 2 + (reduced.matches ? 0 : time * 0.000035);
      const data = out.data;
      data.fill(0);
      for (let k = 0; k < rays.length; k++) {
        const [i, angle, latitude, nz, nx] = rays[k];
        let u = (theta + angle) / (Math.PI * 2) + 0.5;
        u -= Math.floor(u);
        const v = 0.5 - latitude / Math.PI;
        const ix = Math.min(W - 1, (u * W) | 0), iy = Math.min(H - 1, Math.max(0, (v * H) | 0));
        const j = 4 * (iy * W + ix);
        const sun = Math.max(0.30, Math.min(1.05, 0.48 + 0.45 * nz + 0.15 * nx));
        const rim = Math.pow(1 - nz, 3) * 100;
        data[i] = Math.min(255, pixels[j] * sun + rim * 0.09);
        data[i + 1] = Math.min(255, pixels[j + 1] * sun + rim * 0.73);
        data[i + 2] = Math.min(255, pixels[j + 2] * sun + rim);
        data[i + 3] = 255;
      }
      context.putImageData(out, 0, 0);
      sphere.dataset.rendered = 'true';
    }
    function frame(time) {
      if (reduced.matches) { draw(0); return; }
      if (time - last >= 65) { draw(time); last = time; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    reduced.addEventListener('change', () => { if (reduced.matches) draw(0); else requestAnimationFrame(frame); });
  };
  texture.onerror = () => { sphere.style.display = 'none'; }; // Original approved still image remains intact.
})();
