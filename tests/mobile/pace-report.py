"""Pool captures from pace.cjs. All durations are wall-clock milliseconds."""
import json
import statistics
import sys

def pct(values, q):
    return round(sorted(values)[int((len(values) - 1) * q)], 3)

groups = {k: [] for k in ('fight', 'first', 'spin', 'chain', 'double', 'overlap', 'audio')}
for name in sys.argv[1:]:
    with open(name) as f:
        frames = json.load(f)['frames']
    seen = set()
    for i, frame in enumerate(frames):
        if not i or frame['paints'] != 1:
            continue
        prev = frames[i-1]
        if not (frame['beat'] in (2,3,6) or frame['fallen']):
            continue
        effects = [k for k, active in [('spin',frame['spin']), ('chain',frame['bolts']>=2),
                                        ('double',frame['fallen']>=2)] if active]
        first = any(k not in seen for k in effects)
        seen.update(effects)
        if first:
            groups['first'].append(frame)
        if len(effects)>1:
            groups['overlap'].append(frame)
        if frame['started']:
            groups['audio'].append(frame)
        if frame['beat'] in (2,3,6):
            groups['fight'].append(frame)
        for k in effects:
            groups[k].append(frame)
        frame['interval'] = frame['t'] - prev['t']
        assert frame['links']==0 and frame['draws']==2
    assert len(seen)==3, (name,seen)

print('group,frames,rAF_p50,rAF_p95,rAF_max,render_mean,render_p95,render_max,vertices_mean,vertices_max,audioStart_max')
for key, frames in groups.items():
    if not frames:
        print(key,0,sep=',')
        continue
    dt = [a['interval'] for a in frames]
    cpu = [a['cpu'] for a in frames]
    vertices = [a['vertices'] for a in frames]
    print(key,len(dt),pct(dt,.5),pct(dt,.95),pct(dt,1),round(statistics.mean(cpu),3),
          pct(cpu,.95),pct(cpu,1),round(statistics.mean(vertices)),max(vertices),
          pct([a['audioTime'] for a in frames],1),sep=',')
