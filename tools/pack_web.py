#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""打包「走势研习社」静态站点为 zip，用于 Netlify 拖拽部署"""

import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "走势研习社-网页版.zip")

SKIP_DIRS = {"node_modules", ".git", "dist"}
SKIP_FILES = {
    "deploy_github.bat", "一键更新数据.bat", "启动PWA预览.bat",
    ".gitignore", ".deploy.cfg",
}
SKIP_PREFIX = ("走势研习社-",)

files = []
for dp, dn, fn in os.walk(ROOT):
    dn[:] = [d for d in dn if d not in SKIP_DIRS and not d.startswith(".")]
    for f in fn:
        p = os.path.join(dp, f)
        rel = os.path.relpath(p, ROOT).replace(os.sep, "/")
        if f in SKIP_FILES or f.startswith(SKIP_PREFIX):
            continue
        if f.startswith("_") and f.endswith(".js"):
            continue
        if rel.startswith("tools/") or rel.startswith(".git"):
            continue
        files.append((p, rel))

with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for p, rel in sorted(files, key=lambda x: x[1]):
        z.write(p, rel)

print("OK 打包完成:", OUT)
print("   文件数:", len(files), " 大小: %.0f KB" % (os.path.getsize(OUT) / 1024))
for _, rel in sorted(files, key=lambda x: x[1]):
    print("   ", rel)
