import type { LabId } from '../engine/simulation/types';
const wave = Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${4 + i} ${32 - Math.sin((i / 60) * Math.PI * 4) * 12}`).join('');
/** Small line diagrams that identify each laboratory. */
export function LabGlyph({ id }: { id: LabId }) {
  return (
    <svg className="glyph" viewBox="0 0 68 64" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      {id === 'gravity' && <><ellipse cx="34" cy="32" rx="30" ry="14" transform="rotate(-18 34 32)" /><circle cx="26" cy="35" r="7" fill="currentColor" /><circle cx="60" cy="20" r="3" fill="currentColor" /></>}
      {id === 'mechanics' && <><path d="M4 56h60M8 54Q30-14 56 54" strokeDasharray="3 4" /><circle cx="31" cy="20" r="5" fill="currentColor" /><path d="M31 20l16-6m0 0-6-2m6 2-4 5" /></>}
      {id === 'waves' && <><path d={wave} /><path d="M4 52h60" strokeDasharray="1 5" /></>}
      {id === 'electricity' && <><circle cx="18" cy="32" r="6" /><circle cx="50" cy="32" r="6" /><path d="M15 32h6M18 29v6M47 32h6M23 28Q34 14 45 28M23 36Q34 50 45 36M24 32h20" /></>}
      {id === 'optics' && <><path d="M34 10 54 50H14z" /><path d="M2 40 25 30M43 30l23-6M44 33l22 2M45 36l21 11" /></>}
      {id === 'fluids' && <><path d="M12 10v44h44V10M12 24c8-5 14 5 22 0s14-5 22 0" /><rect x="25" y="30" width="18" height="16" rx="2" /></>}
    </svg>
  );
}
