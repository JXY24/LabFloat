# -*- coding: utf-8 -*-
"""LabFloat vertical (Douyin) narration — Xiaoxiao +6%, light mastering, 48 kHz mono WAV."""
import asyncio, json, os, shutil, subprocess, edge_tts

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'vo')
AUDIO = os.path.join(ROOT, 'audio')
if os.path.isdir(OUT):
    shutil.rmtree(OUT)
os.makedirs(OUT, exist_ok=True)
os.makedirs(AUDIO, exist_ok=True)

CLIPS = [
    ('v01', '虚拟实验室在网页里，知识点在 PPT 里。上课，来回切。'),
    ('v02', 'LabFloat。把实验室，浮在课件上。'),
    ('v03', '一颗悬浮球，常驻所有窗口之上。'),
    ('v04', '点一下，展开。缩放、透明，都不挡板书。'),
    ('v05', '先选你教的学科。'),
    ('v06', '一百零六个 PhET 互动模拟，即刻就位。'),
    ('v07', '搜「物质的跨膜运输方式」，膜转运虚拟实验台立刻出现。'),
    ('v08a', '点开结果，真实实验直接在浮窗里加载。'),
    ('v08b', '点协助扩散，再切慢速，讲解跟着画面走。'),
    ('v08', '打开一次，自动缓存。断网，也照常上课。'),
    ('v09', '低配电脑？收起就不占用，待机内存减半。'),
    ('v10', '自己的实验，拖进来就能用。免安装，免管理员。'),
    ('v11', 'LabFloat，开源免费。GitHub 搜索 LabFloat。'),
    ('v12', '让每一页课件，都能长出实验。'),
]

VOICE = os.environ.get('VOICE', 'zh-CN-XiaoxiaoNeural')
RATE = os.environ.get('RATE', '+6%')
PITCH = os.environ.get('PITCH', '+0Hz')

AF = (
    'highpass=f=85,'
    'equalizer=f=230:t=q:w=0.9:g=0.8,'
    'equalizer=f=3200:t=q:w=1.0:g=1.8,'
    'equalizer=f=8000:t=q:w=1.2:g=1.0,'
    'acompressor=threshold=0.12:ratio=2.2:attack=6:release=120:makeup=1.35,'
    'aecho=0.8:0.9:19|33:0.035|0.02,'
    'afade=t=in:st=0:d=0.008'
)


async def synth(cid, text, mp3):
    last = None
    for attempt in range(4):
        try:
            c = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE, pitch=PITCH)
            await c.save(mp3)
            return
        except Exception as e:  # network hiccup from the TTS endpoint
            last = e
            await asyncio.sleep(1.4 + attempt)
    raise last


async def main():
    meta = {}
    for cid, text in CLIPS:
        mp3 = os.path.join(OUT, f'{cid}.mp3')
        wav = os.path.join(AUDIO, f'vo_{cid}.wav')
        await synth(cid, text, mp3)
        subprocess.check_call([
            'ffmpeg', '-y', '-v', 'error', '-i', mp3, '-af', AF,
            '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', wav,
        ])
        d = subprocess.check_output([
            'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
            '-of', 'default=nw=1:nk=1', wav,
        ], text=True).strip()
        meta[cid] = {'text': text, 'duration': round(float(d), 3), 'wav': f'audio/vo_{cid}.wav'}
        print(cid, round(float(d), 3), text[:30])
    with open(os.path.join(ROOT, 'vo-meta.json'), 'w', encoding='utf-8') as f:
        json.dump({'voice': VOICE, 'rate': RATE, 'pitch': PITCH, 'clips': meta}, f, ensure_ascii=False, indent=2)

asyncio.run(main())
