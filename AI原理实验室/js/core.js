/* ==========================================================================
   core.js — manifest, chapter engine, drawing + UI kit shared by all chapters
   ========================================================================== */
(() => {
'use strict';
const Lab = window.Lab = {};

/* ---------------- acts & chapter manifest ---------------- */
Lab.acts = [
  { n: 1, roman: 'I',   name: '数学地基',   en: 'Foundations', a: '#f4b86f', a2: '#ff8fa3', desc: 'AI 用到的数学只有几块：加权求和、误差、导数、概率、矩阵、链式法则。按年级一块块垒起来。' },
  { n: 2, roman: 'II',  name: '数学进阶', en: 'More Math', a: '#9fd8ff', a2: '#ffd36e', desc: '多元微分、概率与贝叶斯、熵与 KL、高斯噪声与去噪、矩阵分解——训练、语言模型、扩散模型背后的那几块数学。' },
  { n: 3, roman: 'III',  name: '数学 + 编程', en: 'Numbers in Code', a: '#7fe7d1', a2: '#b8f28a', desc: '纸上的数学搬进电脑：数字变成 0 和 1，有了精度和误差；公式变成几行 Python，交给 PyTorch 和 GPU 去算。' },
  { n: 4, roman: 'IV',  name: '学习',       en: 'Learning',    a: '#ff9474', a2: '#ffd36e', desc: '把这些数学拼成一台机器：它看着自己的错误，自己调整参数。再认识几种常见的网络结构，和让机器“画出新东西”的几种方法。' },
  { n: 5, roman: 'V', name: '语言',       en: 'Language',    a: '#6fe3f0', a2: '#8fb2ff', desc: '词变成向量，注意力决定看谁，一次只猜下一个字——大语言模型就这么多。' },
  { n: 6, roman: 'VI',  name: '图像',       en: 'Images',      a: '#b79bff', a2: '#ff8fd0', desc: '生成一张图，是从一团纯噪声出发，沿着学到的方向一步步走回来。' },
  { n: 7, roman: 'VII',   name: '多模态',     en: 'Multimodal',  a: '#8ff0b8', a2: '#6fe3f0', desc: '图片、声音、文字，最后都被切成同一种东西：token。从此看和说用同一个大脑。' },
  { n: 8, roman: 'VIII', name: '3D 图形学', en: 'Computer Graphics', a: '#ffb38a', a2: '#9fd8ff', desc: '一个 3D 物体在电脑里是什么：顶点、面、法线、UV、贴图，再经过渲染管线变成屏幕上的像素。' },
  { n: 9, roman: 'IX', name: 'AI + 3D 生成', en: 'AI for 3D', a: '#b9f27c', a2: '#7fe7d1', desc: 'AI 怎么从一句话或一张图做出 3D 模型：用什么数据训练、形状怎么生成、贴图怎么上色、要算多久。' },
  { n: 10, roman: 'X',  name: '智能体',     en: 'Agents',      a: '#c6f36f', a2: '#6fe3f0', desc: '给模型一双手：调用工具、观察结果、再想下一步。外面再套一层工程外壳，就成了能干活的智能体。' },
  { n: 11, roman: 'XI', name: '算力与 Infra', en: 'Infrastructure', a: '#9fbaff', a2: '#e2e8ff', desc: '显存、算力、带宽决定能做什么。从一张 GPU 到上万张的集群：怎么训练，怎么把模型送到每个用户面前。' },
  { n: 12, roman: 'XII', name: '全景与实战', en: 'The Map & Practice', a: '#ffd36e', a2: '#ff8fa3', desc: '把整条链路从芯片到应用摊开看一遍。然后，在你的 M5 上真正训练一次。' },
];
// grade labels: 小学/初中/高中/大学 for act I, then 原理, 实战
Lab.manifest = [
  { id: 'weighted-sum', act: 1, grade: '小学', title: '加权求和',   en: 'Weighted Sum',     lede: '神经网络最小的零件，是一道小学乘法题。' },
  { id: 'line-fit',     act: 1, grade: '初中', title: '函数与误差', en: 'Functions & Error', lede: '模型就是带旋钮的函数；训练，就是拧旋钮让误差变小。' },
  { id: 'gradient',     act: 1, grade: '高中', title: '导数与下山', en: 'Going Downhill',    lede: '斜率告诉你哪边是下坡。所有 AI 的训练，都在做这件事。' },
  { id: 'softmax',      act: 1, grade: '高中', title: '指数与概率', en: 'Softmax',           lede: '把一组随便的分数，变成一组加起来等于 100% 的可能性。' },
  { id: 'matrix',       act: 1, grade: '大学', title: '向量与矩阵', en: 'Vectors & Matrices', lede: '一串数字是一个点，一张数字表格是一种揉捏空间的方式。' },
  { id: 'backprop',     act: 1, grade: '大学', title: '链式法则',   en: 'Backpropagation',   lede: '误差如何一层层传回去，告诉每一个参数该往哪边改。' },
  { id: 'multivar',     act: 2, grade: '大学', title: '多元微分与梯度', en: 'Gradients', lede: '几十亿个旋钮一起调：偏导数、梯度箭头、方向导数，以及反向传播为什么这么快。' },
  { id: 'probability',  act: 2, grade: '大学', title: '概率与分布', en: 'Probability', lede: '期望、方差、正态分布、中心极限定理——AI 里的噪声、初始化、归一化都说这门语言。' },
  { id: 'bayes',        act: 2, grade: '大学', title: '条件概率与贝叶斯', en: 'Conditional Probability', lede: '语言模型就是一台条件概率机器：一句话的概率，是每个字在前文条件下的概率连乘。' },
  { id: 'entropy',      act: 2, grade: '大学', title: '似然、熵与 KL', en: 'Likelihood, Entropy, KL', lede: '最大似然、最小交叉熵、最小 KL——训练目标的四种说法，其实是一件事。' },
  { id: 'gaussian-noise', act: 2, grade: '大学', title: '高斯噪声的数学', en: 'Gaussian Noise', lede: '高斯加高斯还是高斯，方差直接相加。扩散模型“弄脏”数据的公式，就从这里来。' },
  { id: 'denoise-math', act: 2, grade: '大学', title: '从噪声走回来', en: 'Denoising, Score & Flow', lede: '最优去噪器、分数、ODE 与 SDE、流匹配——扩散模型生成时到底在算什么。' },
  { id: 'low-rank',     act: 2, grade: '大学', title: '低秩与矩阵分解', en: 'Low Rank & SVD', lede: '大矩阵往往信息不多：几对“一列 × 一行”就能近似。LoRA 和 KV 压缩都靠它。' },
  { id: 'bits',         act: 3, grade: '编程', title: '二进制与整数', en: 'Bits & Integers',   lede: '电脑只认 0 和 1。8 个开关能数到 255，再多一个就绕回去。' },
  { id: 'float',        act: 3, grade: '编程', title: '浮点数',     en: 'Floating Point',    lede: '小数在电脑里是科学计数法：一段管大小，一段管准度。所以 0.1 + 0.2 不等于 0.3。' },
  { id: 'precision',    act: 3, grade: '编程', title: '精度家族',   en: 'Number Formats',    lede: 'FP32、BF16、FP16、FP8、FP4……位数越少越省越快，但能表示的范围和准度都在缩水。' },
  { id: 'precision-loss', act: 3, grade: '编程', title: '精度的代价', en: 'Where Precision Breaks', lede: '位数一少，误差会以七种方式冒出来：舍入、上溢、下溢、大数吃小数……每一种都会搞坏训练。' },
  { id: 'mixed-precision', act: 3, grade: '编程', title: '混合精度训练', en: 'Mixed Precision', lede: '该省的地方用 16 位甚至 8 位，该准的地方留 32 位。现代大模型都这样训练。' },
  { id: 'math-code',    act: 3, grade: '编程', title: '数学变成代码', en: 'Math → Code',      lede: '向量是一串数组，矩阵乘法是三层循环，求导交给框架自动完成。' },
  { id: 'ai-tools',     act: 3, grade: '编程', title: 'Python 与 AI 工具箱', en: 'The AI Toolbox', lede: 'Python 写逻辑，PyTorch 管张量和求导，CUDA 让 GPU 干活。再往上，是一整套开源生态。' },
  { id: 'network',      act: 4, grade: '原理', title: '神经网络',   en: 'Neural Networks',   lede: '把神经元叠起来，再加一点弯折，就能画出任意形状的边界。' },
  { id: 'training',     act: 4, grade: '原理', title: '训练的手感', en: 'The Feel of Training', lede: '学习率、批量、调度——同一个模型，训练得好与坏天差地别。' },
  { id: 'cnn',          act: 4, grade: '原理', title: '卷积与残差', en: 'CNN & ResNet',       lede: '一个 3×3 的小窗口在图上滑一遍，就能找出边缘。叠几十层，再加一条“抄近道”的连线，就能认出猫。' },
  { id: 'seq-models',   act: 4, grade: '原理', title: '从 RNN 到 Transformer', en: 'RNN → Transformer', lede: '读一句话，可以一个字一个字往下读，也可以所有字同时互相看。后者赢了，它叫 Transformer。' },
  { id: 'transformer',  act: 4, grade: '原理', title: 'Transformer 全解剖', en: 'Inside the Transformer', lede: '跟着一句话穿过 Llama 3 8B：旋转位置、Q/K/V、32 个头、前馈网络、残差流，最后和 12.8 万个词逐一比对。' },
  { id: 'ffn',          act: 4, grade: '原理', title: 'FFN：模型的记忆在哪里', en: 'Feed-Forward Networks', lede: 'Attention 负责收集，FFN 负责回忆：一张压缩的键值查找表，占了模型约 70% 的参数。看它怎么存知识、怎么被改、生成每个字要读多少权重。' },
  { id: 'residual',     act: 4, grade: '原理', title: '残差连接详解', en: 'Residual Connections', lede: 'y = x + F(x)：一个加号，让网络从 20 层长到上百层。它到底解决了什么、梯度怎么流、归一化该放哪。' },
  { id: 'swin',         act: 4, grade: '原理', title: '视觉 Transformer：ViT 与 Swin', en: 'ViT & Swin', lede: '图片也能用 Transformer。全局比对太贵，就切成小窗口、隔层错开、逐级缩小。' },
  { id: 'loop-transformer', act: 4, grade: '原理', title: '循环 Transformer', en: 'Looped Transformers', lede: '同一组层反复用：参数不变，想得更深。难的题多转几圈，在向量里“思考”。' },
  { id: 'autoencoder',  act: 4, grade: '原理', title: '编码器与解码器', en: 'AE · VAE · U-Net', lede: '先把一张图压成几个数，再从这几个数画回来。中间那几个数组成的空间，就是生成的地图。' },
  { id: 'gen-methods',  act: 4, grade: '原理', title: '四种生成方法', en: 'How Models Generate', lede: '自回归、GAN、VAE、扩散——同一个任务“画出新样本”，四种完全不同的思路。' },
  { id: 'gen-media',    act: 4, grade: '原理', title: '生成图片与视频', en: 'Images & Video',  lede: '同一张图：一块一块画、从噪声里浮现、先画最有把握的。视频再多一个维度：时间。' },
  { id: 'tokens',       act: 5, grade: '原理', title: '词与向量',   en: 'Tokens & Embeddings', lede: '机器不认字。它先把文字切碎，再把每一块变成空间里的一个点。' },
  { id: 'attention',    act: 5, grade: '原理', title: '注意力',     en: 'Attention',         lede: '每个词都在问：“这句话里，谁和我有关？”' },
  { id: 'generate',     act: 5, grade: '原理', title: '预测下一个词', en: 'Next Token',       lede: '大语言模型只会做一件事：猜下一个词。然后再猜一个。' },
  { id: 'alignment',    act: 5, grade: '原理', title: '从预训练到助手', en: 'Pretrain → Assistant', lede: '读完整个互联网的模型，还要再上两门课，才会好好回答问题。' },
  { id: 'diffusion',    act: 6, grade: '原理', title: '从噪声到图像', en: 'Diffusion',        lede: '把画弄脏很容易。学会把它一点点擦干净，就学会了画画。' },
  { id: 'multimodal',   act: 7, grade: '原理', title: '万物皆 Token', en: 'Everything is a Token', lede: '一张图切成小方块，就成了一句“话”。从此看和说用同一个大脑。' },
  { id: 'mesh',         act: 8, grade: '图形', title: '顶点、边与面', en: 'Vertices, Edges, Faces', lede: '再复杂的 3D 模型，拆开都是一堆点，和把点连起来的三角形。' },
  { id: 'normals',      act: 8, grade: '图形', title: '法线与光照', en: 'Normals & Lighting', lede: '每个面朝哪边，决定了它被照得多亮。一个点积，就是一盏灯。' },
  { id: 'uv',           act: 8, grade: '图形', title: 'UV 展开',   en: 'UV Unwrapping',     lede: '想给 3D 表面上色，得先把它剪开、摊平成一张纸。' },
  { id: 'pbr',          act: 8, grade: '图形', title: '贴图与 PBR', en: 'Textures & PBR',    lede: '颜色、凹凸、粗糙、金属——几张贴图，让一个球变成陶瓷、橡胶或黄金。' },
  { id: 'mesh-health',  act: 8, grade: '图形', title: '网格健康',   en: 'Mesh Health',       lede: '破洞、翻面、一条边连三个面——看着没事的模型，可能根本没法打印。' },
  { id: 'sdf',          act: 8, grade: '图形', title: 'SDF 与隐式表示', en: 'Signed Distance Fields', lede: '不存表面，只存“离表面有多远”。神经网络最喜欢这种表示。' },
  { id: 'render-pipeline', act: 8, grade: '图形', title: '渲染管线', en: 'The Rendering Pipeline', lede: '三角形怎么变成屏幕上的像素：变换、光栅化、着色、深度测试。' },
  { id: 'gen3d',        act: 9, grade: '原理', title: '生成三维：总览', en: '3D Generation',     lede: '从一句话或一张图，长出一个能转着看的物体。先看全貌。' },
  { id: '3d-data',      act: 9, grade: '原理', title: '3D 训练数据', en: '3D Training Data',  lede: '3D 数据比图片少一万倍。从哪找、怎么洗、一条训练样本里到底有什么。' },
  { id: '3d-repr',      act: 9, grade: '原理', title: '给 AI 的 3D 表示', en: '3D for Neural Nets', lede: '点云、体素、三平面、潜向量集、3D 高斯、网格 token——选对表示，生成就成功了一半。' },
  { id: '3d-shape',     act: 9, grade: '原理', title: '出模型：从图到网格', en: 'Image → Shape → Mesh', lede: '一张图进去，一个网格出来：编码、在 3D 潜空间里去噪、解码成距离场、提取三角面。' },
  { id: '3d-texture',   act: 9, grade: '原理', title: '贴图怎么生成', en: 'Generating Textures', lede: '先按几何画出多个角度，再投回 UV、补洞、去光照、拆成 PBR 材质。' },
  { id: '3d-compute',   act: 9, grade: '原理', title: '3D 生成的算力账', en: 'Compute for 3D',  lede: '一次生成要走多少步、占多少显存、花几十秒还是几分钟；训练一个 3D 模型又要多少卡。' },
  { id: 'agent',        act: 10, grade: '应用', title: '智能体循环', en: 'The Agent Loop',    lede: '聊天模型只会说。让它能动手、能看结果、再想下一步，它就成了智能体。' },
  { id: 'harness',      act: 10, grade: '应用', title: 'Harness 与生态', en: 'Harness & Ecosystem', lede: '同一个模型，套上不同的外壳，就是不同的产品。智能体 = 模型 + Harness。' },
  { id: 'harness-lab',  act: 10, grade: '应用', title: '解剖 Harness', en: 'Inside the Harness', lede: 'Claude Code、OpenClaw、你自己写的——骨架完全不同。一次任务要调用几次模型？能不能在你的 M5 上跑？' },
  { id: 'compute',      act: 11, grade: '工程', title: '显存与算力', en: 'Memory & Compute',  lede: '能不能跑，看装不装得下；跑多快，看算力和带宽。' },
  { id: 'gpu-family',   act: 11, grade: '工程', title: '显卡家族',   en: 'The GPU Family',    lede: 'A100、H100、H200、B200 有什么不同？字母是架构，数字是档位。一张卡看三个数，再看显存里到底装了什么。' },
  { id: 'gpu-cluster',  act: 11, grade: '工程', title: '训练集群',   en: 'GPUs & Parallelism', lede: '一张 H100 装不下大模型的训练。上万张卡，怎么分工、怎么通信、坏了怎么办。' },
  { id: 'kv-cache',     act: 11, grade: '工程', title: 'KV Cache',   en: 'The KV Cache',      lede: '写每个字都要回头看前文。旧字的 K、V 永远不会变，所以算一次就存起来。' },
  { id: 'serving',      act: 11, grade: '工程', title: '推理服务',   en: 'Inference at Scale', lede: '训练一次，推理亿万次。怎么部署权重、怎么让一台机器同时服务成百上千人。' },
  { id: 'ai-map',       act: 12, grade: '全景', title: 'AI 全景图谱', en: 'The AI Stack',      lede: '从沙子里的晶体管，到替你干活的智能体。一张图看完整条链路。' },
  { id: 'mac-train',    act: 12, grade: '实战', title: '在 M5 上训练', en: 'Train on Your Mac', lede: 'MacBook Pro M5 · 32GB。五个任务，从零训练到微调你自己的模型。' },
];
Lab.manifest.forEach((m, i) => { m.n = i + 1; });
Lab.byId = Object.fromEntries(Lab.manifest.map(m => [m.id, m]));
Lab.actOf = id => Lab.acts[Lab.byId[id].act - 1];

/** Register chapter content: Lab.chapter('id', { learn, steps, setup, takeaway }) */
Lab.chapter = (id, def) => { Object.assign(Lab.byId[id], def, { ready: true }); };

/* ---------------- glossary (concept links) ---------------- */
Lab.glossary = {};
Lab.defineTerms = map => Object.assign(Lab.glossary, map);
Lab.defineTerms({
  weight:   { name: '权重', def: '每个输入前面乘的那个数，代表“有多在乎这个输入”。模型的全部知识都存在权重里。', ch: 'weighted-sum' },
  bias:     { name: '偏置', def: '加在最后的常数，相当于门槛：总分超过多少才“激活”。', ch: 'weighted-sum' },
  neuron:   { name: '神经元', def: '加权求和 + 偏置 + 一个弯折（激活函数）。神经网络里最小的计算单元。', ch: 'weighted-sum' },
  loss:     { name: '损失 / 误差', def: '一个数字，衡量模型猜得有多差。训练的全部目标就是让它变小。', ch: 'line-fit' },
  param:    { name: '参数', def: '模型里可以调的数字（权重和偏置）。GPT 级别的模型有几十亿到上万亿个。', ch: 'line-fit' },
  gradient: { name: '梯度', def: '每个参数各自的“斜率”合在一起。它指向误差上升最快的方向，反着走就是下山。', ch: 'gradient' },
  lr:       { name: '学习率', def: '沿梯度每一步走多远。太小学得慢，太大会冲过头甚至发散。', ch: 'gradient' },
  softmax:  { name: 'softmax', def: '先取 eˣ 让所有分数变正，再除以总和——一组分数就变成了加起来为 1 的概率。', ch: 'softmax' },
  temperature: { name: '温度', def: '做 softmax 之前把分数除以 T。T 小：更确定、更保守；T 大：更平均、更随机。', ch: 'softmax' },
  xent:     { name: '交叉熵', def: '−ln(正确答案的概率)。正确答案给得越确定，损失越接近 0。语言模型的训练损失就是它。', ch: 'softmax' },
  vector:   { name: '向量', def: '一串数字。既可以看成一个箭头，也可以看成空间里的一个点。', ch: 'matrix' },
  dot:      { name: '点积', def: '对应位置相乘再相加。两个向量方向越一致，点积越大——注意力就靠它判断相关性。', ch: 'matrix' },
  matrix:   { name: '矩阵', def: '一张数字表格。乘上一个向量，就把整个空间旋转、拉伸、剪切。神经网络的一层就是一个矩阵。', ch: 'matrix' },
  relu:     { name: 'ReLU', def: '负数变 0，正数不变。最简单的“弯折”，让网络能表达直线以外的形状。', ch: 'matrix' },
  backprop: { name: '反向传播', def: '用链式法则，从损失出发一层层往回算，得到每个参数的梯度。', ch: 'backprop' },
  chain:    { name: '链式法则', def: '复合函数的导数 = 每一环导数相乘。反向传播的数学核心。', ch: 'backprop' },
  layer:    { name: '层', def: '一组并排的神经元。输入经过一层层变换，逐渐变成想要的输出。', ch: 'network' },
  overfit:  { name: '过拟合', def: '模型把训练数据背下来了，但对没见过的数据表现变差。', ch: 'network' },
  batch:    { name: '批量 batch', def: '每一步用多少样本一起估计梯度。越大越稳，但每步越贵。', ch: 'training' },
  token:    { name: 'Token', def: '模型处理文字的最小单位：一个字、一个词或词的一部分。', ch: 'tokens' },
  embedding:{ name: 'Embedding', def: '把 token 编号查表换成一个向量。意思相近的词，向量也相近。', ch: 'tokens' },
  attention:{ name: '注意力', def: '每个词用自己的问题 Q 去和其他词的标签 K 做点积，再按比例搬运它们的内容 V。', ch: 'attention' },
  transformer: { name: 'Transformer', def: '注意力 + 前馈网络，重复堆叠几十层。今天几乎所有大模型的骨架。', ch: 'generate' },
  autoregressive: { name: '自回归', def: '每次只生成一个 token，把它接到末尾，再预测下一个。', ch: 'generate' },
  pretrain: { name: '预训练', def: '在海量文本上学“猜下一个词”。模型的知识主要来自这一步。', ch: 'alignment' },
  sft:      { name: 'SFT 监督微调', def: '用“问题 → 好回答”的示范数据，教模型按指令回答。', ch: 'alignment' },
  rlhf:     { name: '偏好对齐', def: 'RLHF / DPO / GRPO 等：用人类偏好或可验证的对错，进一步调整模型。', ch: 'alignment' },
  diffusion:{ name: '扩散模型', def: '学会从带噪声的图里预测“往哪走能更干净”，从纯噪声出发一步步生成图像。', ch: 'diffusion' },
  cfg:      { name: 'CFG 引导', def: '同时算有提示词和没提示词的预测，把两者的差放大，让画面更贴合提示词。', ch: 'diffusion' },
  patch:    { name: 'Patch', def: '把图片切成的小方块。每块展平后变成一个向量，就是一个“图像 token”。', ch: 'multimodal' },
  clip:     { name: '对比学习 / CLIP', def: '让配对的图片和文字向量靠近、不配对的远离，于是图和文住进同一个空间。', ch: 'multimodal' },
  lora:     { name: 'LoRA', def: '冻结原模型，只训练两块很小的低秩矩阵。显存和存储都省一个数量级。', ch: 'compute' },
  quant:    { name: '量化', def: '用更少的位数存权重（16 位 → 4 位），体积小 4 倍，效果损失很小。', ch: 'compute' },
  vram:     { name: '显存', def: '显卡（或 Mac 统一内存）里能放模型的空间。装不下，就跑不了。', ch: 'compute' },
  mlx:      { name: 'MLX', def: 'Apple 官方的深度学习框架，为 M 系列芯片的统一内存设计，在 Mac 上最快。', ch: 'mac-train' },
});
Lab.term = (key, label) => `<button class="term" data-term="${key}">${label || (Lab.glossary[key] ? Lab.glossary[key].name : key)}</button>`;
Lab.tex = (s, display) => `<span class="tex${display ? ' tex-d' : ''}" data-tex="${encodeURIComponent(s)}"></span>`;
Lab.formula = s => `<div class="formula">${Lab.tex(s, true)}</div>`;
Lab.renderMath = root => {
  root.querySelectorAll('.tex:not(.done)').forEach(el => {
    const s = decodeURIComponent(el.dataset.tex);
    if (window.katex) { try { katex.render(s, el, { displayMode: el.classList.contains('tex-d'), throwOnError: false }); } catch (e) { el.textContent = s; } }
    else el.textContent = s;
    el.classList.add('done');
  });
};

/* ---------------- math & motion utils ---------------- */
Lab.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
Lab.lerp = (a, b, t) => a + (b - a) * t;
/** frame-rate independent smoothing toward target */
Lab.damp = (cur, target, lambda, dt) => target + (cur - target) * Math.exp(-lambda * dt);
Lab.ease = {
  out: t => 1 - Math.pow(1 - t, 3),
  inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  expo: t => t === 1 ? 1 : 1 - Math.pow(2, -10 * t),
};
Lab.rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
Lab.gauss = r => { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
Lab.softmax = (z, T = 1) => { const m = Math.max(...z); const e = z.map(v => Math.exp((v - m) / T)); const s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };
Lab.fmt = (v, n = 2) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(n);

/* ---------------- number formats (shared by the 数学 + 编程 act) ----------------
   Lab.fp.round(x, f) rounds x to the nearest value representable in format f (round-half-to-even). */
Lab.fp = (() => {
  const F = (id, name, E, M, o = {}) => {
    const bias = 2 ** (E - 1) - 1, emin = 1 - bias, emax = o.emax != null ? o.emax : 2 ** E - 2 - bias;
    const max = o.max != null ? o.max : (2 - 2 ** -M) * 2 ** emax;
    return { id, name, E, M, bits: 1 + E + M, bias, emin, emax, max, minNormal: 2 ** emin, minSub: 2 ** (emin - M), inf: o.inf !== false, eps: 2 ** -M, digits: (M + 1) * Math.log10(2), ...o };
  };
  const list = [
    F('fp64', 'FP64', 11, 52, { use: '科学计算；AI 几乎不用' }),
    F('fp32', 'FP32', 8, 23, { use: '主权重、优化器、累加' }),
    F('tf32', 'TF32', 8, 10, { use: 'GPU 内部算矩阵乘法时用', bits: 19 }),
    F('fp16', 'FP16', 5, 10, { use: '早期混合精度训练；推理' }),
    F('bf16', 'BF16', 8, 7, { use: '现在训练的主流' }),
    F('e5m2', 'FP8 E5M2', 5, 2, { use: 'FP8 训练里的梯度' }),
    F('e4m3', 'FP8 E4M3', 4, 3, { inf: false, max: 448, emax: 8, use: 'FP8 训练的前向；DeepSeek-V3 全用它' }),
    F('fp4', 'FP4 E2M1', 2, 1, { inf: false, emax: 2, use: 'Blackwell 推理' }),
  ];
  const byId = Object.fromEntries(list.map(f => [f.id, f]));
  const rhe = v => { const f = Math.floor(v), d = v - f; return d > .5 ? f + 1 : d < .5 ? f : (f % 2 ? f + 1 : f); };
  const round = (x, f) => {
    f = typeof f === 'string' ? byId[f] : f;
    if (!isFinite(x)) return x;
    if (f.id === 'fp64') return x;
    if (f.id === 'fp32') return Math.fround(x);
    if (x === 0) return 0;
    const s = Math.sign(x), a = Math.abs(x);
    const e = Math.max(f.emin, Math.floor(Math.log2(a)));
    const q = 2 ** (e - f.M);
    let r = rhe(a / q) * q;
    if (r > f.max) r = f.inf ? Infinity : f.max;   // 无 inf 的格式：饱和到最大值
    return s * r;
  };
  const fmt = v => {
    if (v === Infinity) return 'inf'; if (v === -Infinity) return '-inf'; if (Number.isNaN(v)) return 'NaN'; if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-4) { const [m, e] = v.toExponential(2).split('e'); return `${m}×10${(+e < 0 ? '⁻' : '') + String(Math.abs(+e)).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`; }
    return String(+v.toPrecision(7));
  };
  return { list, byId, round, fmt };
})();

/* ---------------- tiny 3D (shared by the graphics and AI + 3D acts) ----------------
   Meshes are { v: [[x,y,z]], f: [[a,b,c]], uv?: [[u,v]] } — triangles only. Painter's algorithm on canvas 2D. */
Lab.m3 = (() => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const box = () => { const v = []; for (let i = 0; i < 8; i++) v.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]); const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]; const f = []; q.forEach(([a, b, c, d]) => { f.push([a, b, c], [a, c, d]); }); return orient({ v, f }); };
  const sphere = (seg = 16, ring = 10) => { const v = [], f = [], uv = []; for (let j = 0; j <= ring; j++) for (let i = 0; i <= seg; i++) { const th = i / seg * Math.PI * 2, ph = j / ring * Math.PI; v.push([Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]); uv.push([i / seg, j / ring]); } const W = seg + 1; for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (j) f.push([a, c, b]); if (j < ring - 1) f.push([b, c, d]); } return orient({ v, f, uv }); };
  const torus = (seg = 24, ring = 10, R = .7, r = .3) => { const v = [], f = [], uv = []; for (let j = 0; j <= ring; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, b = j / ring * Math.PI * 2; v.push([(R + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b), (R + r * Math.cos(b)) * Math.sin(a)]); uv.push([i / seg, j / ring]); } const W = seg + 1; for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; f.push([a, b, c], [b, d, c]); } return orient({ v, f, uv }, c => { const l = Math.hypot(c[0], c[2]) || 1; return [c[0] / l * R, 0, c[2] / l * R]; }); };
  const orient = (m, core = () => [0, 0, 0]) => { m.f.forEach((f, i) => { const c = [0, 1, 2].map(k => (m.v[f[0]][k] + m.v[f[1]][k] + m.v[f[2]][k]) / 3), n = cross(sub(m.v[f[1]], m.v[f[0]]), sub(m.v[f[2]], m.v[f[0]])); if (dot(n, sub(c, core(c))) < 0) m.f[i] = [f[0], f[2], f[1]]; }); return m; };
  const rot = (p, ax, ay) => { const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax); const x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy; return [x, p[1] * cx - z * sx, p[1] * sx + z * cx]; };
  const faceN = (m, f) => norm(cross(sub(m.v[f[1]], m.v[f[0]]), sub(m.v[f[2]], m.v[f[0]])));
  // vertex normals, accumulated per *position* so duplicated seam / pole vertices share one normal (no visible seam)
  const vertN = m => { if (m._vn) return m._vn; const key = p => p.map(x => Math.round(x * 1e4)).join(','), acc = new Map(); m.f.forEach(f => { const fn = cross(sub(m.v[f[1]], m.v[f[0]]), sub(m.v[f[2]], m.v[f[0]])); f.forEach(i => { const k = key(m.v[i]), a = acc.get(k) || [0, 0, 0]; a[0] += fn[0]; a[1] += fn[1]; a[2] += fn[2]; acc.set(k, a); }); }); return (m._vn = m.v.map(p => norm(acc.get(key(p)) || [0, 1, 0]))); };
  /* render: o = { cx, cy, s, ax, ay, mode: 'points'|'wire'|'flat'|'smooth', light, col(faceIndex, shade, n) -> css, cull, wireCol, pointCol, persp } */
  const render = (ctx, m, o) => {
    const P = m.v.map(p => { const q = rot(p, o.ax || 0, o.ay || 0), k = o.persp ? 3.2 / (3.2 + q[2]) : 1; return [o.cx + q[0] * o.s * k, o.cy - q[1] * o.s * k, q[2]]; });
    const L = norm(o.light || [-.4, .6, -.7]);
    const vn = o.mode === 'smooth' ? vertN(m).map(n => rot(n, o.ax || 0, o.ay || 0)) : null;
    if (o.mode === 'points') { P.forEach(p => { ctx.fillStyle = o.pointCol || '#fff'; ctx.beginPath(); ctx.arc(p[0], p[1], o.r || 2, 0, 6.283); ctx.fill(); }); return P; }
    const faces = m.f.map((f, i) => { const z = (P[f[0]][2] + P[f[1]][2] + P[f[2]][2]) / 3; return { f, i, z }; }).sort((a, b) => b.z - a.z);
    faces.forEach(({ f, i }) => {
      const a = P[f[0]], b = P[f[1]], c = P[f[2]];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const back = area < 0;   // viewer looks along +z; front faces wind with positive screen area
      if (o.cull !== false && back && o.mode !== 'wire') return;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
      if (o.mode === 'wire') { ctx.strokeStyle = o.wireCol ? o.wireCol(i, back) : back ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.stroke(); return; }
      if (vn) {
        // smooth shading: split the triangle into k² pieces, each lit with the interpolated vertex normal
        const k = o.sub || 3, na = vn[f[0]], nb = vn[f[1]], nc = vn[f[2]];
        const pt = (u, v) => [a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v];
        const nn = (u, v) => norm([0, 1, 2].map(q => na[q] * (1 - u - v) + nb[q] * u + nc[q] * v));
        const tri = (p1, p2, p3, uc, vc) => { const n = nn(uc, vc), sh = Math.max(0, dot(n, L)); ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); const col = o.col ? o.col(i, sh, n, f) : `rgba(200,210,230,${.15 + .85 * sh})`; ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = .7; ctx.fill(); ctx.stroke(); };
        for (let u = 0; u < k; u++) for (let v = 0; v < k - u; v++) {
          tri(pt(u / k, v / k), pt((u + 1) / k, v / k), pt(u / k, (v + 1) / k), (u + 1 / 3) / k, (v + 1 / 3) / k);
          if (u + v < k - 1) tri(pt((u + 1) / k, v / k), pt((u + 1) / k, (v + 1) / k), pt(u / k, (v + 1) / k), (u + 2 / 3) / k, (v + 2 / 3) / k);
        }
        return;
      }
      const n = rot(faceN(m, f), o.ax || 0, o.ay || 0);
      const shade = Math.max(0, dot(n, L));
      ctx.fillStyle = o.col ? o.col(i, shade, n, f) : `rgba(200,210,230,${.15 + .85 * shade})`;
      ctx.fill();
      if (o.edges) { ctx.strokeStyle = o.edges; ctx.lineWidth = .6; ctx.stroke(); }
    });
    return P;
  };
  return { box, sphere, torus, orient, rot, render, faceN, vertN, norm, dot, cross, sub };
})();

/* ---------------- color ---------------- */
Lab.C = {
  fg: '#eef0f7', fg2: 'rgba(238,240,247,.72)', fg3: 'rgba(238,240,247,.48)', fg4: 'rgba(238,240,247,.2)', hair: 'rgba(255,255,255,.08)',
  amber: '#f4b86f', rose: '#ff8fa3', coral: '#ff9474', gold: '#ffd36e', cyan: '#6fe3f0', blue: '#8fb2ff',
  violet: '#b79bff', pink: '#ff8fd0', mint: '#8ff0b8', ice: '#9fbaff', red: '#ff7a7a',
};
Lab.rgba = (hex, a) => {
  if (hex.startsWith('rgba')) return hex;
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
};
Lab.mix = (h1, h2, t) => {
  const p = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const a = p(h1), b = p(h2); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
};

/* ---------------- canvas helpers ---------------- */
Lab.makeCanvas = parent => {
  const c = document.createElement('canvas'); parent.prepend(c);
  const ctx = c.getContext('2d');
  const o = { c, ctx, w: 0, h: 0, dpr: 1 };
  o.fit = () => {
    const r = parent.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    o.w = r.width; o.h = r.height; o.dpr = dpr;
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    c.style.width = r.width + 'px'; c.style.height = r.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  o.fit(); return o;
};
const FONTS = { sans: '"Inter","Noto Sans SC",system-ui,sans-serif', mono: '"JetBrains Mono",ui-monospace,monospace', serif: '"Instrument Serif","Noto Serif SC",serif', sc: '"Noto Serif SC",serif' };
Lab.g = {
  font: (ctx, size, kind = 'sans', weight = 400, italic = false) => { ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONTS[kind]}`; },
  text(ctx, s, x, y, o = {}) {
    Lab.g.font(ctx, o.size || 12, o.font || 'sans', o.weight || 400, o.italic);
    ctx.fillStyle = o.color || Lab.C.fg2; ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'middle';
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.fillText(s, x, y); ctx.globalAlpha = 1;
  },
  circle(ctx, x, y, r, fill, stroke, lw = 1) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  },
  line(ctx, x1, y1, x2, y2, color, lw = 1, dash) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = lw;
    if (dash) ctx.setLineDash(dash); ctx.stroke(); if (dash) ctx.setLineDash([]);
  },
  arrow(ctx, x1, y1, x2, y2, color, lw = 1.5, head = 8) {
    const a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1); if (len < 1) return;
    const hx = x2 - Math.cos(a) * head * .6, hy = y2 - Math.sin(a) * head * .6;
    Lab.g.line(ctx, x1, y1, hx, hy, color, lw);
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(a - .42), y2 - head * Math.sin(a - .42));
    ctx.lineTo(x2 - head * Math.cos(a + .42), y2 - head * Math.sin(a + .42));
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  },
  rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  },
  glow(ctx, x, y, r, color, a = .5) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, Lab.rgba(color, a)); g.addColorStop(1, Lab.rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  },
  /** light axes with ticks for a Lab.view mapping. o: {xt:[..], yt:[..], xl, yl, grid, fmtx, fmty} */
  axes(ctx, V, o = {}) {
    const C = Lab.C;
    (o.xt || []).forEach(v => {
      const x = V.X(v);
      if (o.grid) Lab.g.line(ctx, x, V.y, x, V.y + V.h, 'rgba(255,255,255,.045)', 1);
      Lab.g.text(ctx, o.fmtx ? o.fmtx(v) : String(v), x, V.y + V.h + 14, { align: 'center', size: 11, font: 'mono', color: C.fg3 });
    });
    (o.yt || []).forEach(v => {
      const y = V.Y(v);
      if (o.grid) Lab.g.line(ctx, V.x, y, V.x + V.w, y, 'rgba(255,255,255,.045)', 1);
      Lab.g.text(ctx, o.fmty ? o.fmty(v) : String(v), V.x - 10, y, { align: 'right', size: 11, font: 'mono', color: C.fg3 });
    });
    Lab.g.line(ctx, V.x, V.y + V.h, V.x + V.w, V.y + V.h, 'rgba(255,255,255,.18)', 1);
    Lab.g.line(ctx, V.x, V.y, V.x, V.y + V.h, 'rgba(255,255,255,.18)', 1);
    if (o.xl) Lab.g.text(ctx, o.xl, V.x + V.w, V.y + V.h + 32, { align: 'right', size: 12, color: C.fg3 });
    if (o.yl) Lab.g.text(ctx, o.yl, V.x, V.y - 16, { align: 'left', size: 12, color: C.fg3 });
  },
  /** dotted background grid inside a rect */
  dots(ctx, x, y, w, h, gap = 28, color = 'rgba(255,255,255,.07)') {
    ctx.fillStyle = color;
    for (let i = x + (w % gap) / 2; i <= x + w; i += gap) for (let j = y + (h % gap) / 2; j <= y + h; j += gap) ctx.fillRect(i - .75, j - .75, 1.5, 1.5);
  },
};

/** Map a math box [x0,x1]×[y0,y1] into a pixel rect, preserving aspect if square=true */
Lab.view = (rect, x0, x1, y0, y1, square = false) => {
  let { x, y, w, h } = rect;
  if (square) { const s = Math.min(w / (x1 - x0), h / (y1 - y0)); const nw = s * (x1 - x0), nh = s * (y1 - y0); x += (w - nw) / 2; y += (h - nh) / 2; w = nw; h = nh; }
  return {
    x, y, w, h,
    X: v => x + (v - x0) / (x1 - x0) * w,
    Y: v => y + h - (v - y0) / (y1 - y0) * h,
    ix: px => x0 + (px - x) / w * (x1 - x0),
    iy: py => y0 + (y + h - py) / h * (y1 - y0),
    sx: w / (x1 - x0), sy: h / (y1 - y0),
  };
};

/* ---------------- UI kit (lives inside step cards) ---------------- */
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
Lab.h = h;
Lab.ui = {
  slider(parent, o) {
    const w = h('label', 'ctl');
    w.innerHTML = `<div class="ctl-head"><span>${o.label}</span><output></output></div>`;
    const inp = h('input'); inp.type = 'range'; inp.min = o.min; inp.max = o.max; inp.step = o.step || 'any'; inp.value = o.value;
    w.appendChild(inp); parent.appendChild(w);
    const out = w.querySelector('output');
    const fmt = o.fmt || (v => (+v).toFixed(2));
    const paint = () => { const p = (inp.value - o.min) / (o.max - o.min) * 100; inp.style.setProperty('--p', p + '%'); out.textContent = fmt(+inp.value); };
    inp.addEventListener('input', () => { paint(); o.onInput && o.onInput(+inp.value); });
    paint();
    return { el: w, input: inp, set(v, fire) { inp.value = v; paint(); if (fire && o.onInput) o.onInput(+inp.value); }, get value() { return +inp.value; } };
  },
  seg(parent, o) {
    const w = h('div', 'seg'); const pill = h('i', 'pill'); w.appendChild(pill);
    const btns = o.options.map(opt => { const b = h('button', '', opt.label); b.type = 'button'; b.onclick = () => api.set(opt.value, true); w.appendChild(b); return b; });
    parent.appendChild(w);
    const place = () => { const i = o.options.findIndex(x => x.value === api.value); const b = btns[i]; if (!b) return; btns.forEach((x, j) => x.classList.toggle('on', j === i)); pill.style.left = b.offsetLeft + 'px'; pill.style.width = b.offsetWidth + 'px'; };
    const api = { el: w, value: o.value, set(v, fire) { api.value = v; place(); if (fire && o.onChange) o.onChange(v); } };
    requestAnimationFrame(place); new ResizeObserver(place).observe(w);
    return api;
  },
  button(parent, o) { const b = h('button', 'btn' + (o.primary ? ' primary' : ''), o.label); b.type = 'button'; b.onclick = o.onClick; parent.appendChild(b); return b; },
  row(parent) { const r = h('div', 'row'); parent.appendChild(r); return r; },
  readouts(parent, items) {
    const w = h('div', 'readouts'); parent.appendChild(w);
    const map = {};
    items.forEach(([k, label]) => { const r = h('div', 'readout', `<span>${label}</span><b>—</b>`); w.appendChild(r); map[k] = r.querySelector('b'); });
    return { el: w, set(k, v, cls) { map[k].textContent = v; map[k].className = cls || ''; } };
  },
  chips(parent, o) {
    const w = h('div', 'chips'); parent.appendChild(w);
    const bs = o.options.map(opt => { const b = h('button', 'chip', opt.label); b.type = 'button'; b.onclick = () => api.set(opt.value, true); w.appendChild(b); return [opt.value, b]; });
    const api = { el: w, value: o.value, set(v, fire) { api.value = v; bs.forEach(([k, b]) => b.classList.toggle('on', k === v)); if (fire && o.onChange) o.onChange(v); } };
    api.set(o.value); return api;
  },
  code(parent, text) {
    const pre = h('div', 'code'); pre.textContent = text;
    pre.innerHTML = pre.innerHTML.replace(/(^|\n)(#[^\n]*)/g, '$1<span class="c">$2</span>');
    const cp = h('button', 'copy', '复制'); cp.type = 'button';
    cp.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(text).then(() => { cp.textContent = '已复制'; setTimeout(() => cp.textContent = '复制', 1400); }, () => {}); };
    const box = h('div', 'code-box'); box.append(pre, cp); parent.appendChild(box); return box;
  },
};

/* ---------------- persistence ---------------- */
Lab.store = {
  get(k, d) { try { const v = localStorage.getItem('ailab:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ailab:' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
};
Lab.seen = () => new Set(Lab.store.get('seen', []));
Lab.markSeen = id => { const s = Lab.seen(); s.add(id); Lab.store.set('seen', [...s]); };

/* ---------------- chapter engine ----------------
   def.steps: [{ title, body, key?, real?, ui?(el, S, api) }]
   def.setup(api) -> S: { step?(i, prev), frame?(dt, t), resize?(), destroy?(), noClear? }
   api.area is the region of the stage not covered by the cards — draw the main visual there. */
Lab.mountChapter = (view, id, onStep) => {
  const def = Lab.byId[id], act = Lab.actOf(id);
  const art = h('article', 'chapter');
  const total = Lab.manifest.length;
  const titleChars = [...def.title].map((c, i) => `<span class="split" style="animation-delay:${120 + i * 55}ms">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  const next = Lab.manifest[def.n] || null;
  art.innerHTML = `
    <section class="ch-hero">
      <div class="ch-meta"><span class="grade">${def.grade}</span><span>第${['一','二','三','四','五','六','七','八','九','十','十一','十二'][act.n - 1]}幕 · ${act.name}</span><span class="ch-num">${String(def.n).padStart(2, '0')} / ${total}</span></div>
      <h1 class="ch-title">${titleChars}</h1>
      <div class="ch-en">${def.en}</div>
      <p class="ch-lede">${def.lede}</p>
      ${def.learn ? `<div class="ch-learn">${def.learn.map(s => `<span>${s}</span>`).join('')}</div>` : ''}
      <div class="scroll-cue"><i></i>向下滚动</div>
    </section>
    <section class="scrolly">
      <div class="stage-wrap"><div class="stage"><div class="stage-dom"></div><div class="stage-cap"></div></div></div>
      <div class="steps">${(def.steps || []).map((s, i) => `
        <div class="step" data-i="${i}"><div class="card glass">
          <div class="card-n">${String(i + 1).padStart(2, '0')} / ${String(def.steps.length).padStart(2, '0')}</div>
          <h3>${s.title}</h3>
          <div class="body">${s.body || ''}</div>
          ${s.key ? `<div class="key">${s.key}</div>` : ''}
          ${s.real ? `<div class="real">${s.real}</div>` : ''}
          <div class="ui"></div>
        </div></div>`).join('')}
      </div>
    </section>
    <section class="ch-end">
      ${def.takeaway ? `<div class="takeaway reveal"><small>带走一句话</small><p>${def.takeaway}</p></div>` : ''}
      ${next ? `<a class="next-card glass reveal" href="#/c/${next.id}"><div><small>下一章 · ${String(next.n).padStart(2, '0')} · ${next.grade}</small><h4>${next.title}</h4><p>${next.lede}</p></div><span class="arrow"><svg width="20" height="20" viewBox="0 0 20 20"><path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span></a>`
             : `<a class="next-card glass reveal" href="#/"><div><small>旅程完成</small><h4>回到地图</h4><p>从任何一章重新开始，或者打开终端，开始训练。</p></div><span class="arrow">↺</span></a>`}
    </section>`;
  view.replaceChildren(art);
  Lab.renderMath(art);

  const stageEl = art.querySelector('.stage');
  const stepsEl = art.querySelector('.steps');
  const cv = Lab.makeCanvas(stageEl);
  const api = {
    cv, ctx: cv.ctx, el: stageEl, dom: stageEl.querySelector('.stage-dom'), cap: stageEl.querySelector('.stage-cap'),
    get W() { return cv.w; }, get H() { return cv.h; },
    area: { x: 0, y: 0, w: 0, h: 0 }, A: act.a, A2: act.a2, step: 0, mobile: false,
  };
  const computeArea = () => {
    const W = cv.w, H = cv.h; api.mobile = W < 880;
    if (api.mobile) api.area = { x: 18, y: 70, w: W - 36, h: Math.max(200, H * .5 - 70) };
    else {
      const right = stepsEl.getBoundingClientRect().right;
      const x = right + Math.min(64, W * .04); api.area = { x, y: 92, w: Math.max(200, W - x - 96), h: H - 92 - 64 };
    }
  };
  computeArea();
  const S = (def.setup ? def.setup(api) : {}) || {};

  const cards = [...art.querySelectorAll('.step')];
  (def.steps || []).forEach((s, i) => { if (s.ui) s.ui(cards[i].querySelector('.ui'), S, api); });
  Lab.renderMath(art);

  let cur = -1;
  const setStep = i => {
    if (i === cur) return; const prev = cur; cur = i; api.step = i;
    cards.forEach((c, j) => c.classList.toggle('active', j === i));
    S.step && S.step(i, prev);
    onStep && onStep(i);
  };
  // active step = the card nearest the reading line (no dead zones between cards).
  // Any card you touch or focus becomes active immediately, so controls never go dead.
  const cardEls = cards.map(c => c.querySelector('.card'));
  let pickRaf = 0;
  const pick = () => {
    pickRaf = 0;
    const line = innerHeight * (api.mobile ? .62 : .5);
    let best = cur < 0 ? 0 : cur, bd = Infinity;
    cardEls.forEach((c, j) => {
      const r = c.getBoundingClientRect();
      const d = line < r.top ? r.top - line : line > r.bottom ? line - r.bottom : 0;
      // hysteresis: keep the current card unless another is clearly closer
      const dd = j === cur ? d - 40 : d;
      if (dd < bd) { bd = dd; best = j; }
    });
    setStep(best);
  };
  const onScroll = () => { if (!pickRaf) pickRaf = requestAnimationFrame(pick); };
  window.addEventListener('scroll', onScroll, { passive: true });
  cardEls.forEach((c, j) => {
    const act = () => setStep(j);
    c.addEventListener('pointerdown', act); c.addEventListener('focusin', act);
  });
  const io = { disconnect() { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(pickRaf); } };
  setStep(0);

  const ends = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: .2 });
  art.querySelectorAll('.reveal').forEach(e => ends.observe(e));

  // only animate while the stage is on screen
  let visible = true;
  const vio = new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: 0 });
  vio.observe(art.querySelector('.scrolly'));

  let raf = 0, last = performance.now(), t0 = last, alive = true;
  const loop = now => {
    if (!alive) return;
    const dt = Lab.clamp((now - last) / 1000, 0, .05); last = now;  // first rAF timestamp can precede mount time → never negative
    if (visible && S.frame) {
      if (!S.noClear) cv.ctx.clearRect(0, 0, cv.w, cv.h);
      // one bad frame must never freeze the stage for good
      try { S.frame(dt, Math.max(0, (now - t0) / 1000)); } catch (err) { console.error(err); cv.ctx.globalAlpha = 1; cv.ctx.setLineDash([]); }
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  // debug/verification hook: synchronously advance the stage by `sec` seconds (background tabs throttle rAF)
  Lab.debugStep = i => { cards[i].scrollIntoView({ block: 'center' }); setStep(i); };
  Lab.debugAdvance = (sec = 1) => {
    for (let k = 0; k < Math.round(sec * 60); k++) { if (!S.noClear) cv.ctx.clearRect(0, 0, cv.w, cv.h); S.frame && S.frame(1 / 60, (performance.now() - t0) / 1000 + k / 60); }
  };

  let rt = 0;
  const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { cv.fit(); computeArea(); S.resize && S.resize(); }, 60); };
  window.addEventListener('resize', onResize);

  Lab.markSeen(id);
  return () => {
    alive = false; cancelAnimationFrame(raf); io.disconnect(); ends.disconnect(); vio.disconnect();
    window.removeEventListener('resize', onResize); S.destroy && S.destroy();
  };
};
})();
