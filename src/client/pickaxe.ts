/** The pickaxe that replaces the cursor over the dig: press to raise, release to strike. */
const pick = document.getElementById('pick')!;
const head = pick.querySelector('svg')!;
const spark = pick.querySelector('i')!;

const REST = 16;
const RAISED = 68;
/** Time from the start of a swing until the tip lands. */
export const CONTACT_MS = 60;
const SWING_MS = 330;

let raised: Animation | null = null;
let swinging: Animation | null = null;
let hideTimer = 0;

export function movePick(x: number, y: number, visible: boolean) {
  clearTimeout(hideTimer);
  pick.hidden = !visible;
  if (visible) pick.style.transform = `translate(${x}px, ${y}px)`;
}

export function raisePick(calm: boolean) {
  if (calm) return;
  swinging?.cancel();
  raised = head.animate([{ transform: `rotate(${REST}deg)` }, { transform: `rotate(${RAISED}deg)` }],
    { duration: 90, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
}
export function lowerPick() { raised?.cancel(); raised = null; }

/**
 * Swings at a point and calls `land` when the tip gets there.
 * `brief` is for touch and keyboard, where the pickaxe only appears for the swing itself.
 */
export function swing(o: { x: number; y: number; brief: boolean; calm: boolean; sparks: boolean; land: () => void }) {
  if (o.calm) { o.land(); return; }
  movePick(o.x, o.y, true);
  lowerPick();
  swinging?.cancel();
  swinging = head.animate([
    { offset: 0, transform: `rotate(${RAISED}deg)`, easing: 'cubic-bezier(.6,0,1,.7)' },
    { offset: CONTACT_MS / SWING_MS, transform: 'rotate(-5deg) scale(1.1, .94)', easing: 'linear' },
    // Bite into the rock for a moment, then recoil and settle.
    { offset: 0.36, transform: 'rotate(-7deg) scale(1.04, .98)', easing: 'cubic-bezier(.2,.8,.4,1)' },
    { offset: 0.7, transform: 'rotate(27deg)', easing: 'ease-in-out' },
    { offset: 1, transform: `rotate(${REST}deg)` },
  ], { duration: SWING_MS });

  setTimeout(() => {
    o.land();
    if (o.sparks) {
      spark.animate([
        { opacity: 1, transform: `rotate(${Math.random() * 90}deg) scale(.4)` },
        { opacity: 1, transform: `rotate(${Math.random() * 90}deg) scale(1.1)`, offset: 0.6 },
        { opacity: 0, transform: 'scale(1.3)' },
      ], { duration: 130, easing: 'steps(4)' });
    }
  }, CONTACT_MS);
  if (o.brief) hideTimer = window.setTimeout(() => (pick.hidden = true), SWING_MS);
}
