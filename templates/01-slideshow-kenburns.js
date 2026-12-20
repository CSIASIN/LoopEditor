// Run:  node templates/01-slideshow-kenburns.js [output.mp4] [profile]
// Same video as 01-slideshow-kenburns.json, built with the Composition API.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Composition } from '../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const asset = (f) => path.resolve(here, '../assets', f);

const OUT = process.argv[2] ?? '/Users/suhel/Downloads/01-slideshow-kenburns.mp4';
const PROFILE = process.argv[3] ?? 'final-1080p-hq'; // or draft-480p-fast for a quick preview

const c = new Composition(
  { width: 1920, height: 1080, fps: 30, background: '#000000', audio: { loudnorm: -14 } },
  { name: 'slideshow-kenburns' },
);

// Scene 1: Ken Burns zoom + pan on a photo
c.scene({ id: 'p1', duration: 3 }, [
  { type: 'image', src: asset('photo1.jpg'), motion: { type: 'ken-burns', zoom: 1.25, pan: 'left' } },
]);

// Scene 2: portrait photo with blur-fill + animated caption; fades in from scene 1 over 0.6s
c.scene({ id: 'p2', duration: 3, transition: { type: 'fade', duration: 0.6 } }, [
  { type: 'image', src: asset('photo2.jpg'), fit: 'blur-fill' },
  { type: 'text', text: 'Portrait photo, blur-fill', position: 'bottom-center', margin: '8%', size: 54,
    animation: { in: ['fade-in', 'slide-up'], out: 'fade-out' }, stroke: { color: '#000000', width: 3 } },
]);

// Scene 3: Ken Burns zooming out, slides in from the left
c.scene({ id: 'p3', duration: 3, transition: { type: 'slideleft', duration: 0.6 } }, [
  { type: 'image', src: asset('photo3.jpg'), motion: { type: 'ken-burns', direction: 'out', pan: 'right' } },
]);

// Global track: background music, ducked automatically if there is speech, faded in/out
c.global({ type: 'audio', src: asset('music.mp3'), role: 'music', volume: 0.6, fadeIn: 1, fadeOut: 1.5 });

const { output } = await c.render({
  out: OUT,
  profile: PROFILE,
  log: (m) => console.log(m),
  onProgress: (id, p) => process.stdout.write(`  ${id} ${(p * 100) | 0}%\r`),
});
console.log(`\nDone -> ${output}`);
