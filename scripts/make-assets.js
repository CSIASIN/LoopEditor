// Generates tiny sample media with ffmpeg's lavfi sources so every template can be tested with zero downloads.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const A = new URL('../assets/', import.meta.url).pathname;
fs.mkdirSync(A, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...a], { stdio: 'inherit' });
const img = (name, w, h, color, label) => ff('-f', 'lavfi', '-i', `color=c=${color}:s=${w}x${h}`, '-frames:v', '1', '-vf', `drawbox=x=${w / 4}:y=${h / 4}:w=${w / 2}:h=${h / 2}:color=white@0.35:t=fill,drawtext=text='${label}':fontsize=${h / 6}:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2`, A + name);
img('photo1.jpg', 1600, 1200, '0x2a6f97', 'PHOTO 1');
img('photo2.jpg', 1200, 1600, '0xc1121f', 'PHOTO 2');
img('photo3.jpg', 1920, 1080, '0x2d6a4f', 'PHOTO 3');
ff('-f', 'lavfi', '-i', 'color=c=white@0.9:s=300x120', '-frames:v', '1', '-vf', "drawtext=text='LOGO':fontsize=60:fontcolor=black:x=(w-text_w)/2:y=(h-text_h)/2,format=rgba", A + 'logo.png');
// 16:9 clip WITH audio, 9:16 clip WITHOUT audio, different fps -> exercises normalisation + silent-audio injection
ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=24:d=4', '-f', 'lavfi', '-i', 'sine=f=440:d=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', A + 'clip_landscape.mp4');
ff('-f', 'lavfi', '-i', 'testsrc=s=720x1280:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', A + 'clip_portrait_silent.mp4');
ff('-f', 'lavfi', '-i', 'sine=f=220:d=6', '-c:a', 'libmp3lame', A + 'voice.mp3');
ff('-f', 'lavfi', '-i', 'anoisesrc=d=8:c=pink:a=0.2', '-c:a', 'libmp3lame', A + 'music.mp3');
console.log('assets ready in', A);
