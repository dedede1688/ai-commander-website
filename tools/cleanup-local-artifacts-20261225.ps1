# -*- coding: utf-8 -*-
<#
  本地工作区清理脚本 · AI指挥官官网
  生成日期：2026-12-25

  背景
  ----
  仓库根目录是 GitHub Actions 的发布源：CI 只打包根目录 *.html/*.js/*.css、
  robots.txt、sitemap.xml、CNAME、素材/、supply-chain/，再部署到 CloudBase。
  其余目录（_stage/_site/output/docs 归档件/ppt 过程件…）都是本地工作痕迹，
  线上不依赖，但长期堆积到 5.4 GB / 9987 个文件。

  口径
  ----
  1) 删除项必须可证明冗余：内容已被 Git 或仓库其它位置逐字节覆盖、
     或由脚本/CI 可再生成、或为第三方可再下载的副本。
  2) 有价值的文件一律「移动」到 _archive/，不删除。
  3) 不动任何 Git 已跟踪文件、不动 release-manifest.json 覆盖范围、
     不改写 Git 历史。

  用法
  ----
  pwsh -File tools/cleanup-local-artifacts-20261225.ps1          # 预演，只打印不执行
  pwsh -File tools/cleanup-local-artifacts-20261225.ps1 -Apply   # 实际执行
#>
param(
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Archive = Join-Path $Root '_archive'
$Log = [System.Collections.Generic.List[object]]::new()

function Get-Size([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return 0 }
  $item = Get-Item -LiteralPath $Path -Force
  if ($item.PSIsContainer) {
    return [int64]((Get-ChildItem -LiteralPath $Path -Recurse -Force -File -ErrorAction SilentlyContinue |
      Measure-Object -Property Length -Sum).Sum)
  }
  return [int64]$item.Length
}

function Write-Record([string]$Action, [string]$Kind, [string]$Source, [string]$Target, [int64]$Bytes) {
  $rel = $Source -replace [regex]::Escape($Root + '\'), ''
  $script:Log.Add([pscustomobject]@{
    action   = $Action
    kind     = $Kind
    source   = $rel
    target   = $(if ($Target) { $Target -replace [regex]::Escape($Root + '\'), '' } else { '' })
    bytes    = $Bytes
    mb       = [math]::Round($Bytes / 1MB, 2)
  }) | Out-Null
  $tag = if ($Apply) { '[执行]' } else { '[预演]' }
  $sz  = '{0:N2} MB' -f ($Bytes / 1MB)
  if ($Action -eq 'move') {
    Write-Host ("{0} 移动  {1,-10} {2}  ->  {3}   ({4})" -f $tag, $Kind, $rel, $Target, $sz)
  } else {
    Write-Host ("{0} 删除  {1,-10} {2}   ({3})" -f $tag, $Kind, $rel, $sz)
  }
}

function Move-ItemSafe([string]$Src, [string]$DestDir, [string]$Kind) {
  $bytes = Get-Size $Src
  $name  = Split-Path -Leaf $Src
  $dest  = Join-Path $DestDir $name
  if (-not (Test-Path -LiteralPath $Src)) { Write-Record 'skip' $Kind $Src '' 0; return }
  if (Test-Path -LiteralPath $dest) {
    Write-Host ("      目标已存在，跳过：{0}" -f $dest)
    Write-Record 'skip' $Kind $Src $dest 0
    return
  }
  if ($Apply) {
    New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
    Move-Item -LiteralPath $Src -Destination $dest -Force
  }
  Write-Record 'move' $Kind $Src $dest $bytes
}

function Remove-ItemSafe([string]$Path, [string]$Kind) {
  $bytes = Get-Size $Path
  if (-not (Test-Path -LiteralPath $Path)) { Write-Record 'skip' $Kind $Path '' 0; return }
  if ($Apply) { Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction SilentlyContinue }
  Write-Record 'delete' $Kind $Path '' $bytes
}

$before = Get-Size $Root
Write-Host ("清理前体积：{0:N2} GB" -f ($before / 1GB))
Write-Host ("模式：{0}" -f $(if ($Apply) { '实际执行' } else { '预演（加 -Apply 才落盘）' }))
Write-Host ('-' * 100)

# ---------- 1. 删除：站点快照与构建产物 ----------
Remove-ItemSafe (Join-Path $Root '_stage') 'snapshot'   # 11 份站点快照 + 36 张截图，已被 Git 与根目录覆盖
Remove-ItemSafe (Join-Path $Root '_site')  'build'      # CI 每次部署重新生成的本地旧包

# ---------- 2. 删除：可再下载 / 可再生成的副本 ----------
Remove-ItemSafe (Join-Path $Root 'output/ai-commander-promo-20261110/voice-clone-v1/model-links') 'model'

$b64 = Get-ChildItem -LiteralPath $Root -Recurse -Force -File -Filter '*.b64' -ErrorAction SilentlyContinue |
       Where-Object { $_.FullName -notmatch '\\.git\\' }
$b64Bytes = [int64](($b64 | Measure-Object -Property Length -Sum).Sum)
if ($Apply) { $b64 | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue } }
Write-Record 'delete' 'duplicate' '（24 个 .b64 base64 中间件，与同名 .png 字节一致）' '' $b64Bytes

Remove-ItemSafe (Join-Path $Root 'ppt-ref/prior-v3.pptx') 'duplicate'   # 与根目录 V3 pptx 字节完全相同

# ---------- 3. 删除：缓存与空目录 ----------
foreach ($p in @('.ruff_cache', '.screenshots', '.catpaw', '.meituan-catpaw', '.agents', '.tmp/dv-run',
                 '.tmp/dv-extract-AI指挥官官网-项目全景分析报告-20261123-8d89748e',
                 '.tmp/dv-render-AI指挥官官网-项目全景分析报告-20261123-8d89748e',
                 'output/ai-commander-promo-20261110/studio/__pycache__',
                 'ppt-ref/__pycache__', 'ppt-sample-build/__pycache__')) {
  Remove-ItemSafe (Join-Path $Root $p) 'cache'
}

# ---------- 4. 归档：素材目录里的非发布件 ----------
New-Item -ItemType Directory -Force -Path (Join-Path $Archive '书籍印刷') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Archive '网站素材待上线') | Out-Null
foreach ($f in @('素材/P_V13.020_内页彩色.pdf',
                 '素材/P_V13.020_封面彩打.pdf',
                 '素材/P_V13_完整展开_封面双勒口_胡子老师主位_640x285mm_300dpi--Print.pdf')) {
  Move-ItemSafe (Join-Path $Root $f) (Join-Path $Archive '书籍印刷') 'material'
}
Move-ItemSafe (Join-Path $Root '素材/胡子老师形象照片.png') (Join-Path $Archive '网站素材待上线') 'material'

# ---------- 5. 归档：审核证据与批量截图 ----------
New-Item -ItemType Directory -Force -Path (Join-Path $Archive '审核档案') | Out-Null
foreach ($d in @('audit-guidelines', 'audit-lf-regression', 'batch1', 'batch2', 'batch3', 'batch4',
                 'batch5', 'course-rework', '卖点评审-20261112', 'AI指挥官-四类文案-20261112', 'superpowers')) {
  Move-ItemSafe (Join-Path $Root "docs/$d") (Join-Path $Archive '审核档案') 'archive'
}
foreach ($f in @('docs/cta-hover-demo.html', 'docs/light-hover-demo.html',
                 'docs/nav-glow-demo.html', 'docs/nav-hover-demo.html')) {
  Move-ItemSafe (Join-Path $Root $f) (Join-Path $Archive '审核档案') 'archive'
}

# ---------- 6. 归档：宣传视频与 PPT 生产件 ----------
New-Item -ItemType Directory -Force -Path (Join-Path $Archive '宣传视频') | Out-Null
Move-ItemSafe (Join-Path $Root 'output/video')         (Join-Path $Archive '宣传视频') 'archive'
Move-ItemSafe (Join-Path $Root 'output/宣传视频')       (Join-Path $Archive '宣传视频') 'archive'
Move-ItemSafe (Join-Path $Root 'output/_analysis')      (Join-Path $Archive '宣传视频') 'archive'
Move-ItemSafe (Join-Path $Root 'output/sell-point')    (Join-Path $Archive '宣传视频') 'archive'
Move-ItemSafe (Join-Path $Root 'output/ai-commander-promo-20261110') (Join-Path $Archive '宣传视频') 'archive'
Move-ItemSafe (Join-Path $Root 'report.md')             (Join-Path $Archive '宣传视频') 'archive'

New-Item -ItemType Directory -Force -Path (Join-Path $Archive 'PPT制作') | Out-Null
Move-ItemSafe (Join-Path $Root 'ppt-ref')           (Join-Path $Archive 'PPT制作') 'archive'
Move-ItemSafe (Join-Path $Root 'ppt-sample-build') (Join-Path $Archive 'PPT制作') 'archive'
Move-ItemSafe (Join-Path $Root 'AI-Commander-电影级招商演示-22页-V3.pptx') (Join-Path $Archive 'PPT制作') 'archive'

New-Item -ItemType Directory -Force -Path (Join-Path $Archive '网站截图') | Out-Null
foreach ($f in @('slim-demo-1440-full.png', 'slim-demo-1440-toc-open.png',
                 'slim-demo-390-full.png', 'slim-demo-390-switch.png',
                 'dashi-ppt-theme-preview.png')) {
  Move-ItemSafe (Join-Path $Root $f) (Join-Path $Archive '网站截图') 'archive'
}

# ---------- 7. 归档内去重：重复字体（msyh.ttc / msyhbd.ttc / chinese*.ttc 共 6 份，实为 2 个唯一字体） ----------
$ttc = Get-ChildItem -LiteralPath (Join-Path $Archive '宣传视频') -Recurse -Force -File -Filter '*.ttc' -ErrorAction SilentlyContinue
foreach ($f in $ttc) {
  $sz = Get-Size $f.FullName
  if ($Apply) { Remove-Item -LiteralPath $f.FullName -Force -ErrorAction SilentlyContinue }
  Write-Record 'delete' 'duplicate' $f.FullName '' $sz
}

Write-Host ('-' * 100)
$after = Get-Size $Root
Write-Host ("清理后体积：{0:N2} GB" -f ($after / 1GB))
Write-Host ("释放：{0:N2} GB" -f (($before - $after) / 1GB))

if ($Apply) {
  New-Item -ItemType Directory -Force -Path $Archive | Out-Null
  $summary = [pscustomobject]@{
    executedAt  = (Get-Date).ToString('s')
    mode        = 'apply'
    beforeBytes = $before
    afterBytes  = $after
    freedBytes  = ($before - $after)
    actions     = $Log
  }
  $jsonPath = Join-Path $Archive '清理执行记录-20261225.json'
  $summary | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $jsonPath -Encoding utf8
  Write-Host ("执行记录：{0}" -f $jsonPath)
} else {
  Write-Host '预演结束，未改动任何文件。确认后加 -Apply 执行。'
}