/* 22 · 实战 · 在 M5 上训练 — mission map: five missions on a glowing path + a (simulated) live monitor */
(() => {
const STYLE_ID = 'mt-style';
if (!document.getElementById(STYLE_ID)) {
  const st = document.createElement('style'); st.id = STYLE_ID;
  st.textContent = `
  .mt-check{display:flex;flex-direction:column;gap:2px;padding:10px 12px;border-radius:12px;background:rgba(0,0,0,.22);border:1px solid var(--hair)}
  .mt-check h6{margin:0 0 4px;font-size:11.5px;font-weight:500;letter-spacing:.16em;color:var(--fg3)}
  .mt-check label{display:flex;align-items:flex-start;gap:10px;padding:5px 2px;font-size:13.5px;color:var(--fg2);cursor:pointer;line-height:1.5}
  .mt-check input{appearance:none;-webkit-appearance:none;flex:none;width:16px;height:16px;margin-top:2px;border-radius:5px;border:1.5px solid var(--hair2);display:grid;place-items:center;transition:all .25s var(--ease);cursor:pointer}
  .mt-check input:checked{background:var(--a);border-color:var(--a);box-shadow:0 0 10px color-mix(in srgb,var(--a) 60%,transparent)}
  .mt-check input:checked::after{content:"";width:7px;height:4px;border:2px solid #05060b;border-top:0;border-right:0;transform:translate(0,-1px) rotate(-45deg)}
  .mt-check label:has(input:checked) span{color:var(--fg);text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--a) 50%,transparent)}
  .mt-details{border-radius:12px;border:1px solid var(--hair);background:rgba(0,0,0,.18)}
  .mt-details summary{cursor:pointer;list-style:none;padding:10px 14px;font-size:13px;color:var(--fg2);display:flex;justify-content:space-between}
  .mt-details summary::-webkit-details-marker{display:none}
  .mt-details summary::after{content:"展开 ＋";color:var(--fg3);font-size:12px}
  .mt-details[open] summary::after{content:"收起 －"}
  .mt-details .code{margin:0 8px 8px;max-height:360px}
  .mt-label{font-size:12px;color:var(--fg3);letter-spacing:.06em;margin-bottom:-6px}
  `;
  document.head.appendChild(st);
}

const MISSIONS = [
  { t: '环境与推理', sub: 'mlx-lm', mem: 6.9, memNote: 'Qwen3-8B 4-bit', time: '≈ 30 分钟', kind: 'infer', rate: 23 },
  { t: 'nanoGPT 预训练', sub: '从零 · 10.7M', mem: 0.5, memNote: '小 GPT', time: '≈ 8 分钟', kind: 'curve', start: 4.17, floor: 1.47, unit: 'val loss', ms: 38 },
  { t: 'LoRA 微调', sub: 'Qwen3-1.7B / 8B', mem: 4.8, memNote: '1.7B LoRA', time: '≈ 20 分钟 / 百万 token', kind: 'curve', start: 2.35, floor: 1.28, unit: 'val loss', ms: 410 },
  { t: 'MNIST 扩散', sub: '整流流 · MPS', mem: 2, memNote: '小卷积网络', time: '几十分钟', kind: 'curve', start: 1.15, floor: .31, unit: 'loss (v)', ms: 55 },
  { t: '部署与校准', sub: 'fuse · 4-bit · MFU', mem: 1.5, memNote: '1.7B 4-bit', time: '≈ 10 分钟', kind: 'mfu', mfu: .38 },
];
const CHECKS = [
  ['建好 Python 3.12 环境', 'MPS / MLX 自检通过', '跑通 Qwen3-8B 4-bit 推理', '记下 tokens-per-sec 和峰值内存'],
  ['准备好 shakespeare_char 数据', '用 --device=mps 训练完成', 'sample.py 生成了文本', '改一次学习率，对比验证损失'],
  ['写好 train.jsonl / valid.jsonl', 'mlx_lm.lora 训练完成', '对比微调前后的回答', '（可选）跑一次 QLoRA 8B'],
  ['训练 5 个 epoch，看到 loss 下降', '保存了 samples.png', '改生成步数 N：5 / 50 / 200'],
  ['fuse 合并 LoRA', '量化成 4-bit 并本地聊天', '用实测 tokens/sec 算出自己的 MFU'],
];
const loadChecks = () => Lab.store.get('mac-train:checks', CHECKS.map(c => c.map(() => false)));
const saveChecks = c => Lab.store.set('mac-train:checks', c);

const checklist = (el, S, mi) => {
  const box = Lab.h('div', 'mt-check', '<h6>完成清单 · 自动保存</h6>');
  CHECKS[mi].forEach((txt, j) => {
    const lab = Lab.h('label', '', `<input type="checkbox"><span>${txt}</span>`);
    const inp = lab.querySelector('input'); inp.checked = !!(S.checks[mi] && S.checks[mi][j]);
    inp.onchange = () => { S.checks[mi][j] = inp.checked; saveChecks(S.checks); };
    box.appendChild(lab);
  });
  el.appendChild(box);
};
const details = (el, summary, text) => {
  const d = Lab.h('details', 'mt-details', `<summary>${summary}</summary>`);
  Lab.ui.code(d, text); el.appendChild(d); return d;
};
const label = (el, s) => el.appendChild(Lab.h('div', 'mt-label', s));
const stats = (el, items) => { const r = Lab.ui.readouts(el, items.map((x, i) => ['k' + i, x[0]])); items.forEach((x, i) => r.set('k' + i, x[1])); return r; };

const MNIST = `# tiny_flow_mnist.py —— PyTorch + MPS，约几十分钟（5 个 epoch）
import torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets, transforms, utils
from torch.utils.data import DataLoader

dev = "mps" if torch.backends.mps.is_available() else "cpu"

class Net(nn.Module):  # 空洞卷积扩大感受野；想要更好的效果可以换成 UNet
    def __init__(s, c=96):
        super().__init__()
        s.temb = nn.Sequential(nn.Linear(1, c), nn.SiLU(), nn.Linear(c, c))
        s.inp = nn.Conv2d(1, c, 3, padding=1)
        s.blocks = nn.ModuleList([nn.Conv2d(c, c, 3, padding=d, dilation=d) for d in (1, 2, 4, 8, 4, 2, 1)])
        s.out = nn.Conv2d(c, 1, 3, padding=1)
    def forward(s, x, t):
        h = s.inp(x) + s.temb(t[:, None])[:, :, None, None]
        for conv in s.blocks:
            h = h + conv(F.silu(F.group_norm(h, 8)))
        return s.out(F.silu(h))

tf = transforms.Compose([transforms.ToTensor(), transforms.Normalize((0.5,), (0.5,))])  # 像素缩放到 [-1, 1]
dl = DataLoader(datasets.MNIST("data", train=True, download=True, transform=tf), batch_size=128, shuffle=True, drop_last=True)
net = Net().to(dev)
opt = torch.optim.AdamW(net.parameters(), lr=2e-4)

for ep in range(5):
    for x0, _ in dl:
        x0 = x0.to(dev)
        t = torch.rand(x0.size(0), device=dev)                 # 随机噪声比例 t ∈ (0, 1)
        eps = torch.randn_like(x0)                              # 高斯噪声
        tt = t[:, None, None, None]
        xt = (1 - tt) * x0 + tt * eps                           # x_t = (1-t)·x0 + t·ε
        loss = F.mse_loss(net(xt, t), eps - x0)                 # 预测速度 v = ε - x0
        opt.zero_grad(); loss.backward(); opt.step()
    print(f"epoch {ep}  loss {loss.item():.4f}")

# 生成：从纯噪声出发，沿速度方向一步步走回 t = 0
net.eval(); x = torch.randn(64, 1, 28, 28, device=dev); N = 50
with torch.no_grad():
    for i in range(N, 0, -1):
        t = torch.full((64,), i / N, device=dev)
        x = x - (1 / N) * net(x, t)
utils.save_image(x * 0.5 + 0.5, "samples.png", nrow=8)
print("已保存 samples.png")`;

Lab.chapter('mac-train', {
  lede: 'MacBook Pro M5 · 32GB。五个任务，从跑通推理、从零训练，到微调属于你自己的模型。',
  learn: ['五个任务，一条路', '每步都有命令', '预计内存与时间', '用实测校准估算'],
  takeaway: '先跑通推理，再从零训练一个小 GPT，然后微调、扩散、部署——走完这条路，前面 16 章的每个概念你都亲手摸过一遍。',
  steps: [
    {
      title: '一台 Mac，五个任务',
      body: `<p>大公司训练大模型的流程是：估算 → 环境 → 数据 → 预训练 → 微调 → 对齐 → 评估 → 部署。我们把它缩小到 <b>MacBook Pro M5 · 32 GB</b> 能跑的规模，走一遍。</p>
             <p>右边是路线图。每个任务都标了预计内存和时间（来自上一章的估算），跑完后拿实测回来校准。</p>`,
      key: '这台 Mac 适合：推理到 30B（4-bit）、QLoRA 到 8B、从零训练 1 亿参数以内的模型。',
      ui(el) { stats(el, [['芯片', 'Apple M5'], ['统一内存', '32 GB'], ['GPU 可用', '≈ 22.4 GB'], ['系统', 'macOS 26']]); },
    },
    {
      title: '① 搭环境，先跑通推理',
      body: `<p>装上 Apple 官方的 ${Lab.term('mlx')} 和 PyTorch（Mac 版自带 MPS 后端），确认 GPU 能用，再跑一个 ${Lab.term('quant', '4-bit 量化')}的 8B 模型。</p>
             <p>终端会打印<b>生成速度</b>和<b>峰值内存</b>——这是你的第一组实测数据。</p>`,
      ui(el, S) {
        stats(el, [['预计内存', '≈ 6.9 GB'], ['生成速度', '≈ 23 字/秒'], ['耗时', '≈ 30 分钟']]);
        Lab.ui.code(el, `conda create -n ml python=3.12 -y
conda activate ml
pip install -U mlx mlx-lm torch torchvision
pip install -U numpy transformers datasets tqdm matplotlib`);
        Lab.ui.code(el, `# 自检：MPS 和 MLX 都能做矩阵乘
python -c "import torch;print(torch.backends.mps.is_available())"
python -c "import mlx.core as mx;a=mx.random.normal((4096,4096));mx.eval(a@a);print('MLX OK')"

# 第一次会从 Hugging Face 下载约 4.6 GB
mlx_lm.generate --model mlx-community/Qwen3-8B-4bit \\
  --prompt "用三句话解释什么是注意力机制" --max-tokens 300`);
        checklist(el, S, 0);
      },
    },
    {
      title: '② 从零预训练一个小 GPT',
      body: `<p>这是${Lab.term('pretrain')}的缩小版：随机初始化一个 1,070 万参数的 Transformer，在莎士比亚全集上学“猜下一个字符”。</p>
             <p>损失从约 4.17（= ln 65，在 65 个字符里瞎猜）一路下降到 1.5 左右，生成的文本就像模像样了。继续训练，验证损失回升——那就是${Lab.term('overfit')}。</p>`,
      key: `试着把${Lab.term('lr')}改成 1e-2 和 1e-4，亲眼看“发散”和“学得慢”。`,
      ui(el, S) {
        stats(el, [['参数', '10.7M'], ['内存', '< 1 GB'], ['5000 万 token', '≈ 8 分钟']]);
        Lab.ui.code(el, `git clone https://github.com/karpathy/nanoGPT
cd nanoGPT
python data/shakespeare_char/prepare.py
python train.py config/train_shakespeare_char.py \\
  --device=mps --compile=False
python sample.py --out_dir=out-shakespeare-char --device=mps`);
        checklist(el, S, 1);
      },
    },
    {
      title: '③ LoRA 微调：教 Qwen3 说你的话',
      body: `<p>这是 ${Lab.term('sft')} 的缩小版。准备几百到几千条高质量问答，用 ${Lab.term('lora')} 冻结原模型，只训练很小的适配矩阵。</p>
             <p>1.7B 用 LoRA 很舒服；8B 先转成 4-bit，就自动变成 QLoRA。</p>`,
      key: '几百条高质量样本，胜过几万条低质量样本。训练集和验证集按 9:1 分开。',
      ui(el, S) {
        stats(el, [['1.7B LoRA · 每百万 token', '≈ 5 GB · 20 分'], ['8B QLoRA · 每百万 token', '≈ 7 GB · 1.8 时']]);
        details(el, '数据格式：data/train.jsonl（三选一）', `{"messages": [{"role": "user", "content": "FDM 和 SLA 有什么区别？"}, {"role": "assistant", "content": "FDM 是熔融挤出……SLA 是光固化……"}]}
{"prompt": "把下面的句子翻译成英文：今天天气很好。", "completion": "The weather is nice today."}
{"text": "任意一段纯文本，用于继续预训练式的微调。"}`);
        Lab.ui.code(el, `mlx_lm.lora --model Qwen/Qwen3-1.7B --train --data ./data \\
  --batch-size 4 --num-layers 16 --iters 600 \\
  --learning-rate 1e-5 --adapter-path ./adapters --grad-checkpoint

# 8B：先转 4-bit，再训练就是 QLoRA
mlx_lm.convert --hf-path Qwen/Qwen3-8B -q --mlx-path ./qwen3-8b-4bit
mlx_lm.lora --model ./qwen3-8b-4bit --train --data ./data \\
  --batch-size 2 --num-layers 16 --iters 600 \\
  --adapter-path ./adapters-8b --grad-checkpoint`);
        checklist(el, S, 2);
      },
    },
    {
      title: '④ 从零训练一个会写数字的扩散模型',
      body: `<p>${Lab.term('diffusion')}原理的最小可运行版本：把手写数字和噪声按比例混合，让网络学预测“速度” <span class="mono">v = ε − x₀</span>；生成时从纯噪声沿直线走回去。</p>
             <p>整个脚本不到 50 行，PyTorch + MPS 就能跑。</p>`,
      key: '把生成步数 N 改成 5、50、200，感受质量和速度的取舍。',
      ui(el, S) {
        stats(el, [['数据', 'MNIST 28×28'], ['内存', '< 4 GB（估算）'], ['5 个 epoch', '几十分钟']]);
        details(el, 'tiny_flow_mnist.py · 完整脚本', MNIST);
        Lab.ui.code(el, `python tiny_flow_mnist.py   # 跑完打开 samples.png`);
        checklist(el, S, 3);
      },
    },
    {
      title: '⑤ 合并、量化、聊天，再校准',
      body: `<p>把 LoRA 合并回原模型，量化成 4-bit，就得到一个属于你的、能在本地聊天的模型。</p>
             <p>最后用日志里的 tokens/sec 反算实际利用率 MFU，填回上一章的估算——以后的规划就基于你自己这台机器了。</p>
             ${Lab.formula('\\text{MFU}=\\dfrac{c\\times N\\times \\text{tokens/s}}{24\\times 10^{12}}\\quad c=6\\ \\text{全参} \\,/\\, 4\\ \\text{LoRA},\\ \\text{重算}\\times\\tfrac43')}`,
      real: '例：1.7B LoRA 日志显示 1,000 tokens/s → 4 × 1.72×10⁹ × 1000 × 4/3 ÷ 24×10¹² ≈ 38%。',
      ui(el, S) {
        Lab.ui.code(el, `mlx_lm.fuse --model Qwen/Qwen3-1.7B --adapter-path ./adapters \\
  --save-path ./qwen3-1.7b-mine
mlx_lm.convert --hf-path ./qwen3-1.7b-mine -q --mlx-path ./qwen3-1.7b-mine-4bit
mlx_lm.chat --model ./qwen3-1.7b-mine-4bit`);
        checklist(el, S, 4);
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = { checks: loadChecks(), dcur: 0, dreveal: 0, dmon: 0, tLoop: 0, monFor: -1 };
    // repair stored shape if checklist definitions changed
    CHECKS.forEach((c, i) => { if (!S.checks[i] || S.checks[i].length !== c.length) S.checks[i] = c.map((_, j) => !!(S.checks[i] && S.checks[i][j])); });
    const rnd = Lab.rng(17);
    const noise = Array.from({ length: 400 }, () => Lab.gauss(rnd));
    const sparks = Array.from({ length: 26 }, () => rnd());

    S.step = (i) => { if (i >= 1) { S.tLoop = 0; } };

    S.frame = (dt, t) => {
      const A = api.area, step = api.step, mob = api.mobile;
      const mi = step - 1; // active mission index (-1 = overview)
      S.dreveal = Lab.damp(S.dreveal, 1, 1.6, dt);
      S.dcur = Lab.damp(S.dcur, Math.max(0, mi), 4, dt);
      S.dmon = Lab.damp(S.dmon, mi >= 0 ? 1 : 0, 5, dt);
      S.tLoop += dt;

      // ---------- path ----------
      const pathH = mob ? A.h * .46 : Math.min(A.h * .42, 300);
      const py0 = A.y + (mob ? 6 : 10), pyc = py0 + pathH * .52;
      const N = MISSIONS.length;
      const nx = i => A.x + A.w * ((mob ? .1 : .07) + (mob ? .8 : .86) * i / (N - 1));
      const ny = i => pyc + Math.sin(i * 1.3 + .4) * pathH * .26;
      const pt = u => { // position along path, u ∈ [0, N-1]
        const i = Lab.clamp(Math.floor(u), 0, N - 2), f = u - i;
        const x1 = nx(i), y1 = ny(i), x2 = nx(i + 1), y2 = ny(i + 1), mx = (x1 + x2) / 2;
        const b = (a, c1, c2, d) => (1 - f) ** 3 * a + 3 * (1 - f) ** 2 * f * c1 + 3 * (1 - f) * f * f * c2 + f ** 3 * d;
        return [b(x1, mx, mx, x2), b(y1, y1, y2, y2)];
      };
      const reveal = Lab.ease.out(Lab.clamp(S.dreveal, 0, 1)) * (N - 1);
      // base path
      const drawPath = (u1, style, lw) => {
        ctx.beginPath(); const steps = Math.max(2, Math.ceil(u1 * 30));
        for (let k = 0; k <= steps; k++) { const [x, y] = pt(u1 * k / steps); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
      };
      drawPath(reveal, 'rgba(255,255,255,.12)', 1.5);
      if (mi >= 0 && S.dcur > .01) {
        const gr = ctx.createLinearGradient(nx(0), 0, nx(N - 1), 0);
        gr.addColorStop(0, Lab.rgba(api.A, .9)); gr.addColorStop(1, Lab.rgba(api.A2, .9));
        drawPath(Math.min(reveal, S.dcur), gr, 2.5);
      }
      // travelling sparks
      sparks.forEach((s0, k) => {
        const u = ((s0 + t * .05) % 1) * reveal;
        const [x, y] = pt(u); g.glow(ctx, x, y, 6, k % 2 ? api.A : api.A2, .5);
      });
      // nodes
      for (let i = 0; i < N; i++) {
        const show = Lab.clamp(reveal - i + 1, 0, 1); if (show <= 0) continue;
        const x = nx(i), y = ny(i), M = MISSIONS[i];
        const on = i === mi, done = S.checks[i].filter(Boolean).length / S.checks[i].length;
        const r = (mob ? 13 : 19) * (on ? 1.18 : 1);
        ctx.globalAlpha = show * (mi < 0 || on ? 1 : .62);
        if (on) { g.glow(ctx, x, y, r * 4.5, api.A, .28 + .1 * Math.sin(t * 3)); }
        g.circle(ctx, x, y, r, 'rgba(12,14,22,.94)', on ? api.A : 'rgba(255,255,255,.22)', on ? 1.6 : 1);
        if (done > 0) { ctx.beginPath(); ctx.arc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * done); ctx.strokeStyle = C.mint; ctx.lineWidth = 2; ctx.stroke(); }
        g.text(ctx, '①②③④⑤'[i], x, y + 1, { align: 'center', size: mob ? 13 : 17, color: on ? C.fg : C.fg2 });
        const below = i % 2 === 0;
        const roomy = (nx(1) - nx(0)) > 150;
        const ty = below ? y + r + (mob ? 14 : 20) : y - r - (roomy ? 34 : (mob ? 14 : 20));
        g.text(ctx, M.t, x, ty, { align: 'center', size: mob ? 10.5 : 13, weight: 500, color: on ? C.fg : C.fg2 });
        if (roomy) g.text(ctx, `${M.sub} · ${M.time}`, x, ty + 17, { align: 'center', size: 11, color: C.fg3 });
        ctx.globalAlpha = 1;
      }

      // ---------- monitor ----------
      const my = py0 + pathH + (mob ? 6 : 28), mh = A.y + A.h - my;
      if (mh < 80) return;
      if (S.dmon < .02) {
        // overview: totals
        const doneAll = S.checks.flat().filter(Boolean).length, all = S.checks.flat().length;
        g.text(ctx, `完成进度 ${doneAll} / ${all}`, A.x + A.w / 2, my + mh * .35, { align: 'center', size: mob ? 14 : 18, font: 'mono', color: C.fg2 });
        const bw = Math.min(360, A.w * .7), bx = A.x + (A.w - bw) / 2, by = my + mh * .35 + 22;
        g.rrect(ctx, bx, by, bw, 4, 2); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
        g.rrect(ctx, bx, by, Math.max(4, bw * doneAll / all), 4, 2); ctx.fillStyle = C.mint; ctx.fill();
        g.text(ctx, '向下滚动，逐个解锁任务', A.x + A.w / 2, by + 28, { align: 'center', size: 12, color: C.fg3 });
        return;
      }
      ctx.globalAlpha = Lab.clamp(S.dmon, 0, 1);
      const M = MISSIONS[Math.max(0, mi)];
      const box = { x: A.x, y: my, w: A.w, h: mh };
      g.rrect(ctx, box.x, box.y, box.w, box.h, 18); ctx.fillStyle = 'rgba(10,11,18,.55)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.lineWidth = 1; ctx.stroke();
      g.text(ctx, `● 运行中 · ${M.t}`, box.x + 18, box.y + 22, { size: 12, color: api.A });
      g.text(ctx, '示意', box.x + box.w - 18, box.y + 22, { size: 11, align: 'right', color: C.fg3 });

      const gaugeW = mob ? box.w * .36 : Math.min(240, box.w * .32);
      const cbox = { x: box.x + 18, y: box.y + 44, w: box.w - gaugeW - 48, h: box.h - 66 };
      // left: curve / token stream / MFU bars
      if (M.kind === 'curve') drawCurve(cbox, M);
      else if (M.kind === 'infer') drawStream(cbox, M);
      else drawMFU(cbox, M);
      // right: memory gauge
      const gx = box.x + box.w - gaugeW / 2 - 18, gy = box.y + 44 + Math.min(gaugeW * .5, (box.h - 70) * .62), gr = Math.min(gaugeW * .42, (box.h - 80) * .55);
      const frac = M.mem / 22.4;
      S.gauge = Lab.damp(S.gauge || 0, frac, 4, dt);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI, 2 * Math.PI); ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = mob ? 6 : 9; ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI, Math.PI + Math.PI * Lab.clamp(S.gauge, 0, 1)); ctx.strokeStyle = api.A; ctx.stroke();
      g.text(ctx, `${M.mem} GB`, gx, gy - gr * .32, { align: 'center', size: mob ? 15 : 22, font: 'mono', weight: 500, color: C.fg });
      g.text(ctx, `/ 22.4 GB · ${M.memNote}`, gx, gy + 12, { align: 'center', size: mob ? 9.5 : 11, color: C.fg3 });
      g.text(ctx, `预计 ${M.time}`, gx, gy + 32, { align: 'center', size: mob ? 10 : 12, color: C.fg2 });
      ctx.globalAlpha = 1;
    };

    function drawCurve(b, M) {
      const dur = 9, prog = Math.min(1, S.tLoop / dur);
      if (S.tLoop > dur + 2.5) S.tLoop = 0;
      const n = 200, k = 5.2;
      const L = i => { const u = i / n; return M.floor + (M.start - M.floor) * Math.exp(-k * u) + .045 * (M.start - M.floor) * noise[i] * (1 - u * .6) * .5; };
      const lo = M.floor * .9, hi = M.start * 1.04;
      const V = Lab.view(b, 0, n, lo, hi);
      for (let j = 0; j <= 3; j++) { const v = lo + (hi - lo) * j / 3; g.line(ctx, b.x, V.Y(v), b.x + b.w, V.Y(v), 'rgba(255,255,255,.05)', 1); g.text(ctx, v.toFixed(1), b.x, V.Y(v) - 7, { size: 10, font: 'mono', color: C.fg4 }); }
      const upto = Math.floor(prog * n);
      ctx.beginPath(); for (let i = 0; i <= upto; i++) { const x = V.X(i), y = V.Y(L(i)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.strokeStyle = api.A; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
      if (upto > 0) { const x = V.X(upto), y = V.Y(L(upto)); g.glow(ctx, x, y, 16, api.A, .6); g.circle(ctx, x, y, 3, '#fff'); }
      // log lines
      const it = Math.floor(prog * (M === MISSIONS[1] ? 5000 : M === MISSIONS[2] ? 600 : 2340));
      const lx = b.x + b.w, ly = b.y + 4;
      g.text(ctx, `${M.unit} ${L(upto).toFixed(3)}`, lx, ly, { align: 'right', size: api.mobile ? 10.5 : 12, font: 'mono', color: C.fg });
      g.text(ctx, `iter ${it} · ${M.ms} ms/iter`, lx, ly + 18, { align: 'right', size: api.mobile ? 9.5 : 11, font: 'mono', color: C.fg3 });
    }

    function drawStream(b, M) {
      const txt = '注意力机制让每个词去看句子里的其他词，按相关程度从它们那里搬运信息。';
      const shown = Math.floor(S.tLoop * M.rate * 0.55) % (txt.length + 12);
      const fs = api.mobile ? 12 : 15, per = Math.max(6, Math.floor(b.w / (fs * 1.05)));
      const s = txt.slice(0, Math.min(txt.length, shown));
      for (let r = 0; r * per < s.length; r++) g.text(ctx, s.slice(r * per, (r + 1) * per), b.x, b.y + 14 + r * fs * 1.7, { size: fs, color: C.fg, font: 'sc' });
      const lr = Math.floor(s.length / per), cx = b.x + (s.length % per) * fs * 1.0;
      if (Math.sin(S.tLoop * 8) > 0) ctx.fillStyle = api.A, ctx.fillRect(cx + 2, b.y + 6 + lr * fs * 1.7, 2, fs + 2);
      g.text(ctx, `Generation: ${M.rate} tokens-per-sec · Peak memory: ${M.mem} GB`, b.x, b.y + b.h - 6, { size: api.mobile ? 9 : 11, font: 'mono', color: C.fg3 });
    }

    function drawMFU(b, M) {
      const rows = [['大厂 (DeepSeek-V3 / Llama 3.1)', .33], ['你的 M5（示例）', M.mfu], ['理想上限', 1]];
      const bh = Math.min(26, b.h / 5);
      rows.forEach(([n, v], i) => {
        const y = b.y + 10 + i * (bh + 22);
        g.text(ctx, n, b.x, y, { size: api.mobile ? 10 : 12, color: C.fg2 });
        const w = (b.w - 50) * v * Lab.clamp(S.tLoop / 1.2, 0, 1);
        g.rrect(ctx, b.x, y + 10, b.w - 50, bh * .5, 4); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
        g.rrect(ctx, b.x, y + 10, Math.max(2, w), bh * .5, 4); ctx.fillStyle = Lab.rgba(i === 1 ? api.A : C.fg3, i === 1 ? .9 : .4); ctx.fill();
        g.text(ctx, (v * 100).toFixed(0) + '%', b.x + b.w - 44, y + 10 + bh * .25, { size: 12, font: 'mono', color: C.fg });
      });
    }
    return S;
  },
});
})();
