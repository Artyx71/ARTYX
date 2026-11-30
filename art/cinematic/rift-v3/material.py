"""Приглушает зелень в карте скана, сохраняя вариацию минеральной породы."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=Path("review/CR-03/sourcing/environment/mountainside/textures/mountainside_diff_1k.jpg"))
parser.add_argument("--output", type=Path, default=Path("review/CR-03/rift-v3"))
opts = parser.parse_args()
opts.output.mkdir(parents=True, exist_ok=True)
source = np.asarray(Image.open(opts.source).convert("RGB"), dtype=np.float32)/255
r, g, b = source.transpose(2, 0, 1)
vegetation = np.clip((g-r+.03)*8.5, 0, 1) * np.clip((g-b-.015)*9.0, 0, 1)
luma = (source*np.array([.29,.60,.11])).sum(-1)
tint = luma[...,None]*np.array([.87,.97,.99])
residual = source-luma[...,None]
muted = tint + residual*(.27-.24*vegetation)[...,None]
packed = np.rint(np.clip(muted,0,1)*255).astype(np.uint8)
Image.fromarray(packed).save(opts.output/"marine-basalt.png", optimize=True)
report={"size":list(packed.shape[:2]),"vegetationMaskPixels":int(np.count_nonzero(vegetation>.08))}
(opts.output/"material-report.json").write_text(json.dumps(report,indent=2)+"\n")
print(report)
