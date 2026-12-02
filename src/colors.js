import * as THREE from 'three';
const G = new THREE.Color('#22e07a'), A = new THREE.Color('#ffb020'), R = new THREE.Color('#ff2d55');
export function riskColor(r, out) {
  if (r < 0.5) return out.copy(G).lerp(A, r / 0.5);
  return out.copy(A).lerp(R, Math.min(1, (r - 0.5) / 0.35));
}
export const riskCss = (r) => (r >= 0.75 ? '#ff2d55' : r >= 0.5 ? '#ff7a1a' : r >= 0.3 ? '#ffb020' : '#22e07a');
export const statusOf = (r) => (r >= 0.75 ? 'Compromised' : r >= 0.5 ? 'Under attack' : r >= 0.3 ? 'Suspicious' : 'Healthy');
export const SEV = { low: '#64748b', med: '#ffb020', high: '#ff7a1a', crit: '#ff2d55' };
