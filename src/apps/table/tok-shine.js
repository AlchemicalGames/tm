// A token's shading (a radial gradient in the token's own units), made once per size instead of on every frame.
const SHINE = new Map();
export function shine(g, R) {
  let gr = SHINE.get(R);
  if (!gr) {
    gr = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    gr.addColorStop(0, 'rgba(255,255,255,.3)');
    gr.addColorStop(1, 'rgba(0,0,0,.28)');
    if (SHINE.size > 40) SHINE.clear();
    SHINE.set(R, gr);
  }
  return gr;
}
