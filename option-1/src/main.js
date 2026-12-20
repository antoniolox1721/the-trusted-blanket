import { initCommon, S, $ } from '../../shared/src/common.js';
import { BlanketScene } from './scene.js';

const HINTS = {
  light: 'Move the lamp across the felt.',
  drape: 'Drag across the blanket to ripple the cloth.',
  hug: 'Press and hold: the blanket gathers around you.',
  patch: 'Drag the sentence and your add-on anywhere you like.',
  roll: 'Scroll to roll the blanket out.',
  fold: 'Scroll to open the pleats.',
};
initCommon({ mode: 'drape' });

const studio = $('#studio'), hint = $('#hint');
const tall = (m) => m === 'roll' || m === 'fold';
const setHint = () => { hint.textContent = HINTS[S.mode]; };
S.subs.add((k) => {
  if (!k.includes('mode')) return;
  const was = studio.dataset.mode, top = studio.getBoundingClientRect().top;
  studio.dataset.mode = S.mode; setHint();
  if (tall(was) !== tall(S.mode) && top < 0) scrollTo({ top: top + scrollY, behavior: 'instant' });
});
setHint();

try {
  const scene = new BlanketScene({ canvas: $('#big'), studio, S });
  S.subs.add((k) => scene.update(k));
} catch (err) {
  console.warn('WebGL unavailable, showing the photograph instead.', err);
  const img = Object.assign(new Image(), { src: '../shared/img/photo-7.jpg', alt: 'The blanket folded on a wooden table' });
  Object.assign(img.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' });
  $('#big').replaceWith(img);
  $('.modes').hidden = true; hint.hidden = true;
}
