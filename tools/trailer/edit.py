#!/usr/bin/env python3
"""Cuts the trailer from captured frame folders, text cards, the recorded score and SYLVA's clips.

Usage: python3 tools/trailer/edit.py <capture-root> <cards-dir> <music-file> <out.mp4> [sfx-file]
       python3 tools/trailer/edit.py <capture-root> --cues <cues.json>   (sound-effect cue sheet for sfx.mjs)
The timeline is tools/trailer/edit.json. Each segment names a capture folder (<capture-root>/<src>),
a start (a frame number, or a marker from that folder's markers.json plus an offset in seconds) and a
length in seconds. Overlays and voice cues are timed relative to their segment.
"""
import json, os, subprocess, sys

FPS = 30
here = os.path.dirname(os.path.abspath(__file__))
repo = os.path.abspath(os.path.join(here, '..', '..'))
cap_root = sys.argv[1]
cue_mode = sys.argv[2] == '--cues'
tl = json.load(open(os.path.join(here, 'edit.json')))

inputs, filters, vlabels = [], [], []
overlays, voices, sfx = [], [], []
t = 0.0
for i, seg in enumerate(tl['segments']):
    src = os.path.join(cap_root, seg['src'])
    start = seg.get('frame', 0)
    if 'mark' in seg:
        marks = json.load(open(os.path.join(src, 'markers.json')))
        start = next(m['frame'] for m in marks if m['name'] == seg['mark'])
    start += round(seg.get('offset', 0) * FPS)
    n = round(seg['len'] * FPS)
    have = len([f for f in os.listdir(src) if f.endswith('.jpg')])
    if start + n > have:
        sys.exit(f"segment {i} ({seg['src']}) needs frames {start}..{start + n} but only {have} exist")
    inputs += ['-framerate', str(FPS), '-start_number', str(start), '-i', os.path.join(src, 'f%05d.jpg')]
    vf = f"[{len(inputs) // 6 - 1}:v]trim=end_frame={n},setpts=PTS-STARTPTS,format=yuv420p"
    if seg.get('dim'):
        a, b = seg['dim']
        vf += f",eq=brightness=-0.18:saturation=0.85:enable='between(t,{a},{b})'"
    filters.append(vf + f"[v{i}]")
    vlabels.append(f"[v{i}]")
    for ov in seg.get('cards', []):
        overlays.append((ov['card'], t + ov['at'], t + ov['until']))
    for v in seg.get('voice', []):
        at = v.get('at')
        if at is None:  # take the timing from the capture's speak marker
            marks = json.load(open(os.path.join(src, 'markers.json')))
            sf = next(m['frame'] for m in marks if m['kind'] == 'speak' and m['name'] == v['clip'] and m['frame'] >= start)
            at = (sf - start) / FPS
        voices.append((v['clip'], t + at))
    if seg.get('sfx', True) and os.path.exists(os.path.join(src, 'markers.json')):
        for m in json.load(open(os.path.join(src, 'markers.json'))):
            if m['kind'] == 'sfx' and start <= m['frame'] < start + n and m['name'] not in ('step', 'footstep'):
                sfx.append({'t': round(t + (m['frame'] - start) / FPS, 3), 'sfx': m['name']})
    for c in seg.get('cues', []):
        sfx.append({'t': round(t + c['at'], 3), 'cue': c['cue']})
    t += seg['len']

for c in tl['end_card'].get('cues', []):
    sfx.append({'t': round(t + c['at'], 3), **{k: v for k, v in c.items() if k != 'at'}})
if cue_mode:
    json.dump(sfx, open(sys.argv[3], 'w'), indent=1)
    print(f'{len(sfx)} cues, trailer length {t + tl["end_card"]["len"]:.1f}s')
    sys.exit(0)
cards_dir, music, out = sys.argv[2:5]
sfx_file = sys.argv[5] if len(sys.argv) > 5 else None

end = tl['end_card']
inputs += ['-loop', '1', '-framerate', str(FPS), '-t', str(end['len']), '-i', os.path.join(cards_dir, 'end.png')]
end_idx = sum(1 for x in inputs if x == '-i') - 1
filters.append(f"[{end_idx}:v]format=yuv420p,setsar=1,fade=t=in:st=0:d=0.6[vend]")
vlabels.append('[vend]')
total = t + end['len']
filters.append(''.join(vlabels) + f"concat=n={len(vlabels)}:v=1:a=0,fade=t=in:st=0:d=0.8[base]")

cur = 'base'
for j, (card, a, b) in enumerate(overlays):
    inputs += ['-loop', '1', '-framerate', str(FPS), '-t', f'{total:.3f}', '-i', os.path.join(cards_dir, card + '.png')]
    idx = sum(1 for x in inputs if x == '-i') - 1
    filters.append(f"[{idx}:v]format=rgba,fade=t=in:st={a:.3f}:d=0.4:alpha=1,fade=t=out:st={b - 0.4:.3f}:d=0.4:alpha=1[c{j}]")
    filters.append(f"[{cur}][c{j}]overlay=0:0:enable='between(t,{a:.3f},{b:.3f})'[o{j}]")
    cur = f'o{j}'

# Audio: the game's score under SYLVA's lines, ducked while he speaks.
inputs += ['-i', music]
mus = sum(1 for x in inputs if x == '-i') - 1
filters.append(f"[{mus}:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,volume={tl.get('music_gain', 1.0)},afade=t=in:st=0:d=1.5,afade=t=out:st={total - 3:.3f}:d=3,aformat=sample_rates=48000:channel_layouts=stereo[mus]")
vlab = []
for j, (clip, at) in enumerate(voices):
    inputs += ['-i', os.path.join(repo, 'public/assets/voice', clip + '.mp3')]
    idx = sum(1 for x in inputs if x == '-i') - 1
    ms = int(at * 1000)
    filters.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={tl.get('voice_gain', 1.6)},adelay={ms}|{ms}[vo{j}]")
    vlab.append(f'[vo{j}]')
filters.append(''.join(vlab) + f"amix=inputs={len(vlab)}:normalize=0,apad,atrim=0:{total:.3f},asplit=2[vox][vsc]")
filters.append("[mus][vsc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=500[ducked]")
if sfx_file:
    inputs += ['-i', sfx_file]
    sx = sum(1 for x in inputs if x == '-i') - 1
    filters.append(f"[{sx}:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,volume={tl.get('sfx_gain', 1.0)},aformat=sample_rates=48000:channel_layouts=stereo[sfx]")
    filters.append("[ducked][vox][sfx]amix=inputs=3:normalize=0,alimiter=limit=0.95[aout]")
else:
    filters.append("[ducked][vox]amix=inputs=2:normalize=0,alimiter=limit=0.95[aout]")

cmd = ['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex', ';'.join(filters),
       '-map', f'[{cur}]', '-map', '[aout]', '-t', f'{total:.3f}',
       '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
       '-c:a', 'aac', '-b:a', '192k', out]
subprocess.run(cmd, check=True)
print(f'wrote {out}: {total:.1f}s, {len(voices)} voice cues, {len(overlays)} cards')
