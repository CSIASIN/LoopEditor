// Programmatic authoring: N images -> one video. Call with:  vforge render templates/06-hundred-images.js --var count=100
import { Composition } from '../src/index.js';

export default function build({ count = 100, seconds = 0.5, transition = 0 } = {}) {
  const c = new Composition({ width: 1920, height: 1080, fps: 30, background: '#000' }, { name: `images-${count}` });
  const files = ['photo1.jpg', 'photo2.jpg', 'photo3.jpg'];
  for (let i = 0; i < count; i++) {
    // each call appends one scene; only same-fit plain images -> the planner picks the concat-demuxer fast path
    c.layer('image', { src: `../assets/${files[i % files.length]}`, duration: seconds, fit: 'cover', ...(transition && i ? { transition: { type: 'fade', duration: transition } } : {}) });
  }
  return c;
}
