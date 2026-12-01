/* 编程 · Python 与 AI 工具箱 — the layer cake from your Python down to the GPU, tensors, the 5-line training loop, the ecosystem, devices */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  pytorch: { name: 'PyTorch', def: 'Meta 开源的深度学习框架，现在训练和研究的绝对主流。提供张量、自动求导、GPU 加速和常用的网络层。', ch: 'ai-tools' },
  cuda:    { name: 'CUDA', def: 'NVIDIA 的 GPU 编程平台。PyTorch 在 NVIDIA 显卡上的计算，最终都变成 CUDA 程序在跑。', ch: 'ai-tools' },
  hf:      { name: 'Hugging Face', def: '开源模型的“应用商店”：上面有几十万个模型和数据集，配套的 transformers 库几行代码就能下载和运行一个模型。', ch: 'ai-tools' },
  mlx:     { name: 'MLX', def: 'Apple 为自家芯片做的机器学习框架，用法很像 NumPy / PyTorch，能充分利用 M 系列芯片的统一内存。', ch: 'ai-tools' },
});

const STACK = [
  { name: '你的 Python 代码', sub: 'model(x) · loss.backward()', col: '#7fe7d1' },
  { name: 'PyTorch（C++ 内核）', sub: '张量、自动求导、调度', col: C.coral },
  { name: 'CUDA 库', sub: 'cuBLAS 矩阵乘法 · cuDNN · FlashAttention', col: C.mint },
  { name: 'GPU 驱动', sub: '把任务发给显卡', col: C.ice },
  { name: 'GPU', sub: '上万个核心真正在算', col: C.violet },
];
const LOOP = [['取一批数据', 'x, y = next(batch)'], ['前向', 'pred = model(x)'], ['算损失', 'loss = loss_fn(pred, y)'], ['反向', 'loss.backward()'], ['更新、清零', 'opt.step(); opt.zero_grad()']];
const ECO = [
  { layer: '写代码', items: [['Jupyter', '边写边看结果的笔记本'], ['VS Code', '编辑器'], ['uv / pip / conda', '装库、管环境']], col: '#7fe7d1' },
  { layer: '数据', items: [['NumPy', '数组计算的地基'], ['pandas', '表格数据'], ['Datasets', 'Hugging Face 的数据集库']], col: C.gold },
  { layer: '框架', items: [['PyTorch', '主流，训练研究都用它'], ['JAX', 'Google，TPU 上常用'], ['MLX', 'Apple 芯片专用'], ['TensorFlow', '老牌，现在用得少']], col: C.coral },
  { layer: '模型库', items: [['transformers', '下载、运行几乎所有开源模型'], ['diffusers', '图像生成模型'], ['PEFT', 'LoRA 等高效微调'], ['timm', '图像分类模型']], col: C.rose },
  { layer: '训练加速', items: [['Accelerate', '一套代码跑单卡/多卡'], ['DeepSpeed', 'ZeRO、超大模型训练'], ['Megatron-LM', 'NVIDIA 的大规模训练'], ['bitsandbytes', '8/4-bit 量化，QLoRA 用它']], col: C.violet },
  { layer: '推理部署', items: [['vLLM', '高吞吐推理服务'], ['SGLang', '推理服务'], ['llama.cpp', '在笔记本 CPU/GPU 上跑'], ['Ollama', '一条命令跑本地模型'], ['mlx-lm', 'Mac 上跑和微调大模型']], col: C.ice },
  { layer: '应用', items: [['Anthropic / OpenAI SDK', '调用大模型 API'], ['MCP', '给模型接工具的协议'], ['LangChain', '把模型、工具串起来']], col: C.mint },
  { layer: '看训练', items: [['TensorBoard', '画 loss 曲线'], ['Weights & Biases', '记录、对比实验']], col: C.cyan },
];
const DEVICES = [
  { name: 'NVIDIA GPU', key: 'cuda', fw: 'PyTorch + CUDA', ok: '所有项目都能跑；大规模训练的唯一主流选择', col: C.mint },
  { name: 'Apple M5', key: 'mps', fw: 'PyTorch MPS · MLX', ok: '推理、LoRA 微调、小模型从零训练；部分只写了 CUDA 的项目跑不了', col: C.gold },
  { name: 'CPU', key: 'cpu', fw: '任何框架', ok: '什么都能跑，但慢几十倍；适合学习和调试', col: C.fg3 },
];

L.chapter('ai-tools', {
  learn: ['Python 只负责指挥', '张量与 NumPy', '五行训练循环', '开源生态地图', '在你的 Mac 上'],
  takeaway: 'Python 写逻辑，PyTorch 管张量和求导，CUDA/MLX 让芯片干活；再往上，transformers、vLLM、Ollama 这些库让你几行代码就能用上别人训练好的模型。',
  steps: [
    {
      title: 'Python 只负责指挥，不干苦力',
      body: `<p>Python 本身很慢。可 AI 几乎全用 Python 写——因为它只负责<b>发号施令</b>。你写一行 <b>model(x)</b>，${Lab.term('pytorch')} 把它翻译成 C++，再调用 ${Lab.term('cuda')} 库，最后在 GPU 的上万个核心上并行计算。</p>
             <p>Python 好写、好读，真正的计算都在下面几层，用最快的语言写好了。</p>`,
      key: '所以“Python 慢”不影响 AI：99% 的时间花在 GPU 上，不在 Python 里。',
    },
    {
      title: '张量：NumPy 的数组，加上 GPU 和求导',
      body: `<p><b>NumPy</b> 是 Python 做数值计算的地基：它的数组能一次对几百万个数做运算。PyTorch 的张量和它几乎一样，多了两样本事：<b>能放到 GPU 上</b>，<b>能自动求导</b>。</p>
             <p>张量的“维数”在 AI 里很常见：一张彩色图是 3 维（颜色 × 高 × 宽），一批图再加 1 维，一批句子是（批 × 长度 × 向量维度）。</p>`,
      key: '读 AI 代码时，最重要的习惯是盯住每个张量的形状 shape。大部分 bug 都是形状对不上。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '一个数' }, { value: 1, label: '向量' }, { value: 2, label: '矩阵' }, { value: 3, label: '一张图' }, { value: 4, label: '一批图' }], value: S.dim, onChange: v => { S.dim = v; } });
        Lab.ui.code(el, 'import numpy as np, torch\na = np.zeros((3, 224, 224))     # NumPy 数组\nt = torch.from_numpy(a)          # 变成张量\nt = t.to("cuda")                 # 搬到 GPU\nprint(t.shape)  # torch.Size([3, 224, 224])');
      },
    },
    {
      title: '训练循环：五行代码',
      body: `<p>不管是识别手写数字，还是训练一个大模型，训练的核心都是同一个循环，重复几千到几百万次：</p>
             <p><b>取一批数据 → 前向算预测 → 算损失 → 反向求梯度 → 更新参数</b>。这五步对应第 3、6 章的下山和链式法则。</p>`,
      key: '大模型训练的代码有几万行，但多出来的部分都是在把这五行“放大”：多卡、混合精度、存档、日志。',
      ui(el) { Lab.ui.code(el, 'for x, y in loader:          # 1 取一批数据\n    pred = model(x)          # 2 前向\n    loss = loss_fn(pred, y)  # 3 算损失\n    loss.backward()          # 4 反向\n    opt.step()               # 5 更新\n    opt.zero_grad()'); },
    },
    {
      title: '开源生态：一层一层搭起来',
      body: `<p>PyTorch 之上，还有一整套开源工具。最常用的是 ${Lab.term('hf')}：它的 <b>transformers</b> 库，几行代码就能下载并运行几乎任何开源大模型。</p>
             <p>点下面的分类，看每一层都有哪些常用工具、各干什么。</p>`,
      key: '不需要全会。入门只要 PyTorch + transformers；在 Mac 上再加 mlx-lm 或 Ollama。',
      ui(el, S) {
        Lab.ui.chips(el, { options: ECO.map((e, i) => ({ value: i, label: e.layer })), value: S.eco, onChange: v => { S.eco = v; } });
        Lab.ui.code(el, 'from transformers import pipeline\nchat = pipeline("text-generation",\n                model="Qwen/Qwen3-0.6B")\nprint(chat("你好")[0]["generated_text"])');
      },
    },
    {
      title: '同一份代码，换一块芯片',
      body: `<p>PyTorch 用一个 <b>device</b> 参数决定在哪块芯片上算：NVIDIA 显卡是 <b>cuda</b>，Apple 芯片是 <b>mps</b>，没有就用 <b>cpu</b>。</p>
             <p>在你的 M5 上，还可以用 Apple 自己的 ${Lab.term('mlx')}：它直接利用统一内存，跑和微调大模型往往比 PyTorch 更快。</p>`,
      key: `有些开源项目把 CUDA 写死了（比如直接调用 CUDA 专用的算子），在 Mac 上就跑不了。挑项目前先看一眼。第 ${Lab.byId['mac-train'].n} 章会带你在 M5 上真正训练。`,
      ui(el, S) {
        Lab.ui.seg(el, { options: DEVICES.map((d, i) => ({ value: i, label: d.key })), value: S.devI, onChange: v => { S.devI = v; } });
        Lab.ui.code(el, 'import torch\nif torch.cuda.is_available(): device = "cuda"\nelif torch.backends.mps.is_available(): device = "mps"\nelse: device = "cpu"\nmodel = model.to(device)\n\n# Mac 上：pip install mlx-lm');
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { dim: 3, eco: 2, devI: 1, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['一行 Python，背后的五层', '张量的形状 shape', '训练循环', '常用开源工具（不完全列表）', 'device：在哪块芯片上算'][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = STACK.length, rh = Math.min(mob ? 46 : 74, (A.h - 40) / n), top = A.y + 14;
      const cyc = 4, u = (t % cyc) / cyc, down = u < .5, k = down ? u * 2 : (1 - u) * 2, pos = k * (n - 1);
      STACK.forEach((s, i) => {
        const y = top + i * rh, w = A.w * (mob ? 1 : .78) - i * (mob ? 0 : 16), x = A.x + (A.w * (mob ? 1 : .78) - w) / 2;
        const on = Math.abs(pos - i) < .6;
        if (on) g.glow(ctx, x + w / 2, y + rh / 2, w * .5, s.col, .2);
        box(x, y + 4, w, rh - 10, 10, L.rgba(s.col, on ? .22 : .08), L.rgba(s.col, on ? .9 : .4), on ? 1.5 : 1);
        T(s.name, x + 18, y + (rh - 6) / 2 - (mob ? 7 : 9), { size: mob ? 12 : 15, color: C.fg, weight: 500 });
        T(s.sub, x + 18, y + (rh - 6) / 2 + (mob ? 9 : 12), { size: mob ? 10 : 12, color: C.fg3 });
      });
      const ax = A.x + (mob ? A.w - 14 : A.w * .9), y1 = top + rh * .5, y2 = top + rh * (n - .5);
      if (!mob) {
        g.arrow(ctx, ax, y1, ax, y2, L.rgba(C.fg, .2), 1, 7);
        const py = L.lerp(y1, y2, k);
        g.glow(ctx, ax, py, 16, down ? '#7fe7d1' : C.violet, .7); g.circle(ctx, ax, py, 4.5, C.fg);
        T(down ? '命令往下传' : '结果往上回', ax + 14, py, { size: 12, color: C.fg2 });
        T('Python 层：慢，但只占 1% 的时间', A.x + A.w * .9 + 14, y1 - 26, { align: 'right', size: 11, color: C.fg4 });
      }
    }

    function d1(A, t, mob, dt) {
      const d = S.dim, cx = A.x + A.w / 2, cy = A.y + A.h * .45, s = Math.min(A.w, A.h) * (mob ? .09 : .085);
      const iso = (x, y, z) => [cx + (x - z) * s * .86, cy + (x + z) * s * .5 - y * s];
      const cube = (x, y, z, col, a) => {
        const p = [iso(x, y, z), iso(x + 1, y, z), iso(x + 1, y, z + 1), iso(x, y, z + 1), iso(x, y + 1, z), iso(x + 1, y + 1, z), iso(x + 1, y + 1, z + 1), iso(x, y + 1, z + 1)];
        const face = (idx, sh) => { ctx.beginPath(); idx.forEach((k, i) => i ? ctx.lineTo(p[k][0], p[k][1]) : ctx.moveTo(p[k][0], p[k][1])); ctx.closePath(); ctx.fillStyle = L.rgba(col, a * sh); ctx.fill(); ctx.strokeStyle = L.rgba(col, .7); ctx.lineWidth = .8; ctx.stroke(); };
        face([4, 5, 6, 7], 1); face([1, 2, 6, 5], .7); face([2, 3, 7, 6], .5);
      };
      const shapes = [[1, 1, 1], [4, 1, 1], [4, 3, 1], [4, 3, 3], [4, 3, 3]];
      const [nx, ny, nz] = shapes[d], cols = [C.rose, '#7fe7d1', C.ice];
      const k = dmp('dim', 1, dt);
      const batches = d === 4 ? 3 : 1;
      for (let b = batches - 1; b >= 0; b--) for (let z = nz - 1; z >= 0; z--) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) cube(x - nx / 2 + b * 1.6 - (batches - 1) * .8, y - ny / 2 + b * .9, z - nz / 2 - b * 1.6 + (batches - 1) * .8, d >= 3 ? cols[z] : '#7fe7d1', .25 * k);
      const labels = ['shape = []  一个数（标量）', 'shape = [4]  向量', 'shape = [3, 4]  矩阵', 'shape = [3, H, W]  一张彩色图：红、绿、蓝三层', 'shape = [B, 3, H, W]  一批图：再多一维“第几张”'];
      T(labels[d], A.x + A.w / 2, A.y + A.h - 30, { align: 'center', size: mob ? 12 : 16, font: 'mono', color: C.fg });
      if (d >= 3 && !mob) ['R', 'G', 'B'].forEach((c, i) => { const [px, py] = iso(-nx / 2 - .3 + (batches - 1) * .8, ny / 2 + .2, i - nz / 2 + .5 - (batches - 1) * .8); T(c, px - 10, py, { size: 12, font: 'mono', color: cols[i] }); });
    }

    function d2(A, t, mob) {
      const cx = A.x + A.w / 2, cy = A.y + A.h * .47, Rr = Math.min(A.w, A.h) * (mob ? .32 : .34);
      const cur = Math.floor(t * .9) % LOOP.length, ph = (t * .9) % 1;
      ctx.beginPath(); ctx.arc(cx, cy, Rr, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 1; ctx.stroke();
      const ang = i => -Math.PI / 2 + i / LOOP.length * Math.PI * 2;
      const a = ang(cur) + ph * Math.PI * 2 / LOOP.length;
      ctx.beginPath(); ctx.arc(cx, cy, Rr, ang(cur), a); ctx.strokeStyle = L.rgba(api.A, .8); ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineWidth = 1;
      g.glow(ctx, cx + Math.cos(a) * Rr, cy + Math.sin(a) * Rr, 14, api.A, .7);
      LOOP.forEach(([nm, code], i) => {
        const x = cx + Math.cos(ang(i)) * Rr, y = cy + Math.sin(ang(i)) * Rr, on = i === cur;
        const bw = mob ? 86 : 150, bh = mob ? 40 : 54;
        box(x - bw / 2, y - bh / 2, bw, bh, 12, on ? L.rgba(api.A, .22) : 'rgba(12,15,26,.95)', L.rgba(api.A, on ? 1 : .35), on ? 1.5 : 1);
        T(`${i + 1}  ${nm}`, x, y - (mob ? 7 : 9), { align: 'center', size: mob ? 11 : 14, color: C.fg });
        T(code, x, y + (mob ? 9 : 12), { align: 'center', size: mob ? 8 : 10.5, font: 'mono', color: on ? api.A : C.fg3 });
      });
      T('重复', cx, cy - 10, { align: 'center', size: mob ? 13 : 16, color: C.fg3 });
      T('几千 ~ 几百万次', cx, cy + 14, { align: 'center', size: mob ? 11 : 13, color: C.fg3 });
    }

    function d3(A, t, mob) {
      const n = ECO.length, rh = Math.min(mob ? 30 : 50, (A.h - 70) / n), top = A.y + 8, lw = mob ? 64 : 100;
      ECO.forEach((e, i) => {
        const y = top + (n - 1 - i) * rh, on = i === S.eco;
        box(A.x, y + 3, A.w, rh - 6, 8, on ? L.rgba(e.col, .14) : 'rgba(255,255,255,.025)', L.rgba(e.col, on ? .8 : .2), on ? 1.4 : 1);
        T(e.layer, A.x + 12, y + rh / 2, { size: mob ? 10.5 : 13, color: on ? C.fg : C.fg2, weight: on ? 500 : 400 });
        let x = A.x + lw;
        e.items.forEach(([nm]) => {
          g.font(ctx, mob ? 9.5 : 12, 'mono'); const w = ctx.measureText(nm).width + (mob ? 10 : 18);
          if (x + w > A.x + A.w - 6) return;
          box(x, y + rh / 2 - (mob ? 9 : 11), w, mob ? 18 : 22, 11, L.rgba(e.col, on ? .3 : .1));
          T(nm, x + w / 2, y + rh / 2, { align: 'center', size: mob ? 9.5 : 12, font: 'mono', color: on ? C.fg : C.fg2 });
          x += w + 6;
        });
      });
      // detail list of selected layer
      const e = ECO[S.eco], dy = top + n * rh + (mob ? 14 : 22);
      e.items.forEach(([nm, desc], i) => {
        const y = dy + i * (mob ? 18 : 22); if (y > A.y + A.h + 8) return;
        T(nm, A.x, y, { size: mob ? 11 : 13, font: 'mono', color: e.col });
        T(desc, A.x + (mob ? 120 : 190), y, { size: mob ? 10.5 : 12.5, color: C.fg2 });
      });
    }

    function d4(A, t, mob) {
      const n = DEVICES.length, cw = mob ? A.w : (A.w - 24) / n, ch = mob ? (A.h - 30) / n - 10 : A.h * .62;
      DEVICES.forEach((d, i) => {
        const x = mob ? A.x : A.x + i * (cw + 12), y = mob ? A.y + i * (ch + 10) : A.y + A.h * .12, on = i === S.devI;
        if (on) g.glow(ctx, x + cw / 2, y + ch / 2, cw * .6, d.col, .16);
        box(x, y, cw, ch, 14, on ? L.rgba(d.col, .12) : 'rgba(255,255,255,.025)', L.rgba(d.col, on ? .9 : .25), on ? 1.5 : 1);
        T(d.name, x + 16, y + (mob ? 18 : 30), { size: mob ? 13 : 18, font: 'serif', color: C.fg });
        T(`device = "${d.key}"`, x + 16, y + (mob ? 38 : 60), { size: mob ? 10.5 : 13, font: 'mono', color: d.col });
        T(d.fw, x + 16, y + (mob ? 56 : 90), { size: mob ? 10.5 : 12.5, color: C.fg2 });
        if (!mob) {
          // wrap description
          const words = [...d.ok]; let line = '', ly = y + 124; g.font(ctx, 12.5);
          words.forEach(c => { if (ctx.measureText(line + c).width > cw - 32) { T(line, x + 16, ly, { size: 12.5, color: C.fg3 }); line = ''; ly += 20; } line += c; });
          if (line) T(line, x + 16, ly, { size: 12.5, color: C.fg3 });
        }
      });
    }

    return S;
  },
});
})();
