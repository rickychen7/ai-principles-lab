# AI 原理实验室 × 本地训练模型：完整学习笔记

> 整理日期：2026-11-23
> 来源：与 Claude 的多轮对话（搭建 AI 原理交互网页、评估 MacBook Pro M5 能否训练模型、算力与部署相关概念、配置模拟器）

---

## 目录

1. [这份文档讲什么](#1-这份文档讲什么)
2. [数学基础：从小学数学到 LLM](#2-数学基础从小学数学到-llm)
3. [文本 LLM：推理、生成、训练、数据、超参数](#3-文本-llm推理生成训练数据超参数)
4. [DeepSeek-V4-Pro：架构与全部改进](#4-deepseek-v4-pro架构与全部改进)
5. [图像生成与 3D 生成](#5-图像生成与-3d-生成)
6. [核心概念问答：CUDA、框架、权重、硬件](#6-核心概念问答cuda框架权重硬件)
7. [算力与部署：显存、算力、精度、并行、通信](#7-算力与部署显存算力精度并行通信)
8. [配置模拟器：公式、假设与典型结果](#8-配置模拟器公式假设与典型结果)
9. [我的 MacBook Pro M5 能做什么](#9-我的-macbook-pro-m5-能做什么)
10. [用这台 Mac 训练模型的全流程（实操手册）](#10-用这台-mac-训练模型的全流程实操手册)
11. [术语表](#11-术语表)
12. [参考来源](#12-参考来源)
13. [下一步计划](#13-下一步计划)

---

## 1. 这份文档讲什么

这次对话有两条主线：

1. **搭一个能看懂 AI 原理的交互网页**（LLM 原理实验室）。灵感来自 B 站上的 DeepSeek Harness Transformer 3D Lab。目标是从 Transformer、自回归生成讲起，讲清楚 LLM、DeepSeek、MoE、稀疏注意力、生图、生 3D、贴图的原理，后来又补上了「数学基础」和「算力与部署」两大章。
2. **搞清楚自己的电脑能不能训练模型**：MacBook Pro 14 英寸，M5 芯片，32GB 内存，macOS Tahoe 26.6。由此引出一串概念：为什么大家都说要 CUDA、什么叫绕过框架、权重和架构到底是什么、放到多张 H100 上怎么拆、训练一个模型要多少显存和时间。

一句话结论：

- **这台 Mac 可以训练模型，但只适合小规模实验和微调。** 推理最多到约 30B（4-bit），微调 8B 左右最划算，从零训练适合 1 亿参数以内的教学级模型。
- **决定能不能跑的不是「什么模型」，而是三件事**：内存装不装得下、算力够不够快、项目代码有没有绑死 CUDA。

---

## 2. 数学基础：从小学数学到 LLM

### 2.1 全景地图：四根支柱

AI 用到的数学可以归成四根支柱：

1. **表示**：怎么把文字、图片变成数字（向量、矩阵）。
2. **学习**：怎么调整参数让误差变小（函数、导数、梯度下降）。
3. **不确定性**：怎么表达「可能是什么」（概率、条件概率、softmax）。
4. **衡量好坏**：怎么定义误差和距离（平方误差、交叉熵、距离）。

最右边的每个 LLM 部件（Embedding、注意力、归一化、残差 + FFN、RoPE、训练一步、采样生成、扩散模型）都能沿着依赖关系一路追溯到小学数学。

### 2.2 小学

| 页 | 主旨 | 和 LLM 的关系 |
|---|---|---|
| 加权求和 | 「数量 × 单价，再加起来」就是神经网络最基本的运算：点积 | 神经元：y = w₁x₁ + w₂x₂ + … + b |
| 比例和百分比 | 把一组分数换算成「加起来等于 100%」的比例 | 模型输出概率就是这么来的（softmax 的前身） |
| 平均数 | 一组数的「重心」 | 训练时梯度要取平均；归一化要先减平均 |
| 坐标和表格 | 一串数字就是一个坐标（向量），一张数字表格就是矩阵 | AI 只认识这两种东西；图片 = 数字表格，词 = 一串数字 |

### 2.3 初中

| 页 | 主旨 | 和 LLM 的关系 |
|---|---|---|
| 误差与平方 | 用「误差的平方」衡量猜得有多差：负的不会抵消正的，大错被重罚 | 均方误差 MSE，回归和扩散模型的损失 |
| 一次函数 | y = kx + b 是一个只有 2 个参数的模型 | 训练就是找最好的 k 和 b；LLM 是几十亿个参数的版本 |
| 反过来求 | 训练 = 已知想要的结果，反过来找让误差最小的参数 | 误差随参数变化是一条碗形曲线，最低点就是答案 |
| 长度与距离 | 勾股定理推广到任意维度 | 词向量之间的距离（cat 和 dog 近，cat 和 on 远） |
| 从直线到神经元 | 一条直线 + 「大于 0 吗」的判断 = 感知机 | 最早的神经元；局限：一条直线分不开 XOR |

### 2.4 高中

| 页 | 主旨 | 和 LLM 的关系 |
|---|---|---|
| 指数与对数 | 指数把差距放大且永远为正；对数把连乘变成连加 | softmax 用 eˣ；损失函数用 −ln p |
| 三角函数与旋转 | sin、cos 描述「转圈」 | RoPE 位置编码就是按位置旋转向量 |
| 向量与点积 | 点积衡量两个向量「方向有多一致」 | 注意力判断「该看谁」就是在算点积 |
| Σ 求和符号 | 只是「把一串东西加起来」的简写 | 看懂它就能读懂一半的公式 |
| 条件概率 | P(下一个词 \| 前文) | LLM 每一步算的就是这个；整句概率 = 条件概率连乘 |
| 导数 | 曲线在某一点的斜率，告诉你往哪走会下坡 | 所有模型训练都靠它找方向 |
| 正态分布 | 大多数在中间、越极端越少 | 参数初始化、扩散模型的噪声、归一化 |

### 2.5 大学

| 页 | 主旨 | 和 LLM 的关系 |
|---|---|---|
| 矩阵 = 空间变换 | 矩阵把空间拉伸、旋转、剪切 | 每一层都在变换向量 |
| 矩阵 = 网络的一层 | 输出 = 输入向量 × 权重矩阵 + 偏置 | 权重矩阵里每个数都是一个参数 |
| 偏导数与梯度 | 每个参数各求一次导数，合起来就是梯度 | 梯度指向上坡最陡的方向，反过来走就是下山 |
| 链式法则 | 复合函数的导数等于各环节导数相乘 | 这就是反向传播 |
| 非线性 | 多层线性叠起来还是线性 | 必须在层之间加 ReLU 这类非线性，网络才能学复杂规律（XOR） |
| 交叉熵 | 让正确答案的概率尽量大 ⇔ 让 −ln(正确答案的概率) 尽量小 | LLM 的训练损失 |
| 梯度下降家族 | SGD、动量、Adam 是同一个想法的改进版 | 优化器；DeepSeek-V4 用 Muon |
| 特征值与 SVD | 任何矩阵都能拆成「旋转 → 拉伸 → 再旋转」 | LoRA（低秩近似）、MLA 压缩 KV |
| 高维直觉 | 维度越高，随机两个向量越接近垂直 | 几千维空间能装下海量互不干扰的「意思」；注意力要除以 √d |

### 2.6 拼成 LLM

| 页 | 公式 / 要点 |
|---|---|
| Embedding | one-hot × 嵌入矩阵 E = 取出 E 的一行（等价于查表） |
| 注意力 | Attention = softmax(QKᵀ / √d + M) · V：点积算相似度 → 除以 √d → softmax 变百分比 → 按百分比加权求和 |
| 归一化 | LayerNorm = γ·(x − μ)/σ；RMSNorm = γ·x / √(平均 x²) |
| 残差 + FFN | 输出 = x + W₂·ReLU(W₁x + b₁)；残差的导数是 1，梯度能沿「捷径」传到很深的层 |
| RoPE | (Rₘq)·(Rₙk) = q·R₍ₘ₋ₙ₎k，点积只取决于距离 m − n |
| 训练一步 | 交叉熵算损失 → 链式法则算梯度（∂L/∂分数 = 概率 − 正确答案）→ θ ← θ − η∇L |
| 采样与温度 | P(词ᵢ) = e^(zᵢ/T) / Σⱼ e^(zⱼ/T)；T 小更保守，T 大更随机 |
| 扩散模型 | xₜ = (1−t)·x₀ + t·ε；最好的估计 x̂₀ 是所有训练图按可能性加权的平均；网络预测速度 v = ε − x₀ |
| 公式全家福 | 12 个核心公式放在一页，每个符号都能点回对应的数学页 |

---

## 3. 文本 LLM：推理、生成、训练、数据、超参数

### 3.1 推理：猜下一个词

1. **分词（Tokenize）**：句子切成 token，每个 token 一个编号。
2. **Embedding**：编号查表得到向量，再加上位置信息。
3. **注意力**：每个词去「看」前面的词，决定从谁那里搬信息。因果掩码保证只能看前面，不能偷看后面。
4. **FFN**：每个位置单独做一次「查资料」式的变换，大量知识存在这里。
5. **残差 + 归一化**：每个子层的结果加回原向量，保证深层网络能训练。
6. **输出头 + softmax**：给词表里每个词打分，换算成概率。

迷你模型里，「the cat sat on the」后面预测 mat 的概率约 44%。

### 3.2 逐字生成

- **自回归**：每次只生成一个 token，接到末尾，再预测下一个。
- **采样参数**：
  - Temperature：分数先除以 T，再做 softmax。
  - Top-k：只在前 k 个候选里抽。
  - Top-p（nucleus）：只在累计概率达到 p 的候选里抽。
- **KV cache**：每个位置的 K、V 算一次就存下来，以后每步只给新 token 算。代价是显存随上下文长度增长。

### 3.3 训练三阶段与数据标注

1. **预训练**：海量文本，任务就是「猜下一个词」，不需要人工标注（自监督）。
2. **监督微调（SFT）**：人工或模型写的「问题 → 好回答」对话数据，教模型按指令回答。
3. **强化学习 / 偏好对齐**：
   - RLHF：人类对多个回答排序，训练奖励模型，再用强化学习优化。
   - GRPO 等：对可验证的任务（数学、代码）直接用对错当奖励。
   - 蒸馏：用强模型的输出教小模型。

数据标注的方式包括：人工写示范回答、人工给多个回答排序或打分、规则 / 程序自动判对错（数学答案、单元测试）、强模型生成 + 过滤。

### 3.4 数据筛选（高质量数据）

常见的筛选流水线：

1. URL / 域名过滤，去掉成人、垃圾站点。
2. 语言识别。
3. 启发式规则：长度、符号比例、重复行比例等。
4. 去重：精确去重 + MinHash 近似去重。
5. 质量分类器打分（用高质量样本训练一个小模型给文档打分）。
6. 去除个人隐私信息、有害内容。
7. 按领域配比混合（代码、数学、多语言等）。

### 3.5 学习率、batch size、梯度累积

- **学习率**：每一步沿梯度方向走多远。太小学得慢，太大会震荡甚至发散。
- **batch size**：每一步用多少样本估计梯度。batch 越大，梯度越准、噪声越小，但每步更贵。
- **梯度累积**：显存放不下大 batch 时，分几次算，梯度先攒着，攒够了再更新一次。数学上和真正的大 batch 等价（BatchNorm 例外）。
  - 全局 batch = 每卡 micro batch × 序列长度 × 数据并行路数 × 梯度累积次数。
- **学习率调度**：先线性预热，再余弦或线性衰减。DeepSeek-V4-Pro 预热到 2.0×10⁻⁴，最后衰减到 2.0×10⁻⁵。
- **经验规则**：
  - SGD 时 batch 放大 k 倍，学习率约放大 k 倍（线性缩放，Goyal 2017）。
  - Adam 时常按 √k 放大。
  - 两者都只在一定范围内有效。

**迷你模型的真实实验（各 1,500 步，最终损失）：**

| 实验 | 设置 | 最终损失 |
|---|---|---|
| 学习率 0.002 | batch 128 | 1.171（学得慢） |
| 学习率 0.02 | batch 128 | 1.162 |
| 学习率 0.2 | batch 128 | 72.8（发散，训练崩了） |
| batch 16 | 学习率 0.02 | 1.201（噪声大） |
| batch 512 | 学习率 0.02 | 1.145 |
| 恒定学习率 0.1 | — | 1.195 |
| 预热 200 步 + 余弦衰减 | 峰值 0.1 | 1.143（最好） |

- **优化器**：SGD → 动量 → Adam（按每个参数的梯度大小自动调步长）→ Muon（DeepSeek-V4 大部分参数用它，对整个矩阵做正交化更新）。
- **精度**：BF16 混合精度是主流；DeepSeek-V3 / V4 用 FP8 训练。

---

## 4. DeepSeek-V4-Pro：架构与全部改进

> 数据来自 DeepSeek-V4 技术报告和 Hugging Face 配置文件。报告第 5 节（后训练）因原文过长未能完整读取，这部分只按摘要层级描述。

### 4.1 规模

- 总参数 1.6T，每个 token 激活 49B。
- 61 层，隐藏维度 7168，128 个注意力头。
- 预训练 33T token，上下文从 4K 逐步扩展到 1M。

### 4.2 注意力：CSA + HCA 混合稀疏注意力

- **CSA（压缩稀疏注意力）**：每 4 个 token 压成一个（m = 4），再由一个轻量 indexer（64×128，FP4）挑出最相关的 top-1024 个块来看。
- **HCA（重度压缩注意力）**：每 128 个 token 压成一个（m′ = 128），以很低的成本看全局。
- **滑动窗口**：最近 128 个 token 保留原样。
- **其他细节**：
  - MQA，头维度 512；q 的 LoRA 秩 1536。
  - 输出投影分 16 组 × 1024。
  - attention sink。
  - 只对 64 维做 RoPE。
- **效果**：相比 V3.2，计算量约为 27%，KV cache 约为 10%。

### 4.3 mHC（流形约束超连接）

- 把残差流扩成 n_hc = 4 路，各路之间的混合矩阵用 Sinkhorn 迭代（20 次）约束成双随机矩阵，防止信号爆炸或消失。
- 额外开销约 6.7%。

### 4.4 MoE

- 384 个路由专家 + 1 个共享专家，每个 token 选 top-6。
- 打分函数改为 Sqrt(Softplus)。
- 前 3 层用哈希路由。
- 去掉了节点数限制。
- 专家权重用 FP4 存储。

### 4.5 训练

- **Muon 优化器**：Newton–Schulz 迭代，系数 (3.4445, −4.7750, 2.0315) 做 8 次，再用 (2, −1.5, 0.5) 做 2 次。
- **batch**：最大 9,440 万 token。
- **学习率**：预热到 2×10⁻⁴，衰减到 2×10⁻⁵。
- **MTP（多 token 预测）**：损失权重从 0.3 降到 0.1。

### 4.6 后训练

- 先训练各领域专家模型（SFT + GRPO），再在线策略蒸馏（反向 KL）合成一个模型。
- 三种模式：Non-think / Think High / Think Max。

---

## 5. 图像生成与 3D 生成

### 5.1 图像生成（以 Stable Diffusion 3 为例）

- **核心思想**：从纯噪声出发，一步步「去噪」得到图片。
- **整流流**：训练时把图和噪声按比例混合，xₜ = (1−t)·x₀ + t·ε，网络学预测速度 v = ε − x₀；生成时沿直线从噪声走回图片。
- **最优去噪器的直觉**：看到一张带噪图，最好的猜测是所有训练图按「可能性」加权的平均。噪声越大，猜得越模糊；越接近终点越清晰。
- **文字控制画面**：SD3 用 3 个文本编码器（两个 CLIP + T5），MMDiT 让文字 token 和图片 token 在同一个注意力里互相看。
- **CFG（无分类器引导）**：同时算「有提示词」和「没提示词」两个预测，把差值放大 w 倍，提示词的作用就更强。
- **VAE**：先把图片压到 16 通道的潜空间，在潜空间里扩散，最后解码回像素。
- **训练数据**：大规模图文对；用 CogVLM 重新生成详细描述（合成 caption）；美学和安全过滤；最后用 DPO（LoRA 秩 128）做偏好对齐。

### 5.2 3D 生成：技术路线

1. **多视图路线**：先生成同一物体的多个角度图片，再重建 3D。
2. **原生 3D 路线**：
   - Hunyuan3D 2.0：ShapeVAE 把形状压成潜向量，DiT（16 + 32 个块）在潜空间扩散，生成 SDF，再提取网格。
   - TRELLIS：结构化潜变量 SLAT（64³ 稀疏网格），约 50 万个 3D 资产训练，2B 参数，可以解码成网格、3D 高斯或辐射场。
3. **训练数据**：Objaverse 等 3D 资产库，渲染多视图图片，用视觉语言模型自动生成描述，过滤低质量模型。

### 5.3 贴图：怎么把图片映射到 3D 模型上

**基础概念**

- **UV 展开**：把 3D 表面剪开、摊平成 2D 图（按法线方向分成岛，再用货架式排布打包进一张图）。
- **烘焙**：把颜色、法线、AO 等信息写进贴图：
  - 漫反射颜色（albedo）。
  - 法线贴图：物体空间或切线空间，用来模拟凹凸细节。
  - AO（环境光遮蔽）：缝隙和角落更暗。
  - 深度图：每个像素离相机多远，用来判断可见性。

**路径一：多视图投影（如 Hunyuan3D-Paint）**

1. 用几何的法线图、深度图作为条件，生成多个角度的一致图片。
2. 从每个相机把颜色反投影到表面。
3. 用深度做可见性判断，被挡住的地方不投。
4. 多个视角按「正对程度」加权融合。
5. 没被任何相机看到的地方再补全。
6. Hunyuan3D-Paint 训练了 8 万步，学习率 5×10⁻⁵，batch 48。

**路径二：原生纹理（Native Texture）**

- 直接训练带颜色信息的 3D 生成模型，颜色和形状一起生成。
- 颜色可以存在顶点上（顶点色），也可以存在 3D 潜变量里，最后再烘焙到 UV 贴图上。
- 例如 TRELLIS 的 SLAT 自带外观特征；你文件夹里的 LaFiTe 论文是 3D 原生纹理的潜在场方法。
- **优点**：天然多视角一致，没有接缝和遮挡问题。
- **代价**：需要大量带材质的 3D 数据，训练更难。

---

## 6. 核心概念问答：CUDA、框架、权重、硬件

### Q1：为什么都说训练模型「一定要 CUDA」？

训练要用 GPU 做大量矩阵运算。CUDA 是 NVIDIA 提供的、让程序调用它家 GPU 的编程接口。从你写的代码到芯片，要经过五层：

| 层级 | 作用 | NVIDIA 这一套 | Mac 这一套 |
|---|---|---|---|
| ① 项目代码 | GitHub / Hugging Face 上的代码 | transformers、diffusers、nanoGPT | 同一份代码，或 mlx-lm、mlx-vlm |
| ② 深度学习框架 | 定义模型、自动求导、训练 | **PyTorch**、JAX | PyTorch（MPS 后端）、**MLX** |
| ③ 算子库 | 写好的高速运算（矩阵乘、注意力等） | cuBLAS、cuDNN、FlashAttention | MPS（Metal Performance Shaders）、MLX 自带算子 |
| ④ GPU 编程接口 / 驱动 | 把运算派发给显卡 | **CUDA** | **Metal** |
| ⑤ 硬件 | 真正算的芯片 | NVIDIA GPU | M5 GPU + Neural Accelerator |

最上层是你的项目代码，PyTorch 在第 ② 层。**PyTorch 本身是跨硬件的**，把 `device="cuda"` 换成 `device="mps"`，就能在 Mac 的 GPU 上跑。

那为什么还要说「一定要 CUDA」？

1. **历史和生态**：CUDA 2007 年就有了，十几年来几乎所有 AI 研究都在它上面做。
2. **很多项目在第 ③ 层绑死了 CUDA**：手写 `.cu` 内核，或依赖 flash-attn、bitsandbytes、xformers、triton 这些只支持 CUDA 的库。
3. **有的代码把 `.cuda()` 写死了**：这种改一两行就能跑。

### Q2：什么叫「绕过了框架」？

PyTorch 的每个标准运算都给不同硬件准备了不同实现，你写的代码会被自动派发：

```
torch.matmul(a, b)
   ├─ 数据在 NVIDIA 卡上 → 调 cuBLAS（CUDA 版）
   ├─ 数据在 Mac GPU 上  → 调 MPS（Metal 版）
   └─ 数据在 CPU 上      → 调 CPU 版
```

这叫**走框架**。**绕过框架**是项目不用 PyTorch 的标准运算，而是直接调用一段只为 NVIDIA 卡写好、编译好的程序：

```python
# 走框架：换设备会自动换实现，Mac 能跑
y = torch.softmax(q @ k.T / 8, -1) @ v

# 绕过框架：直接调用预编译的 CUDA 程序，没有 Mac 版本，Mac 上直接 ImportError
from flash_attn import flash_attn_func
y = flash_attn_func(q, k, v)
```

- **比喻**：走框架像在餐厅点菜，后厨不管是煤气灶还是电磁炉都会做；绕过框架像自带一位只会用煤气灶的厨师，到了只有电磁炉的厨房（Mac）就做不了。
- **为什么要绕过**：专用程序快得多，FlashAttention 能把注意力提速好几倍，代价是只能在 NVIDIA 卡上跑。

**判断一个 GitHub 项目能不能在 Mac 上跑，查这几处：**

- requirements.txt / setup.py 里有没有 `flash-attn`、`xformers`、`bitsandbytes`、`triton`、`deepspeed`、`apex`。
- 有没有 `cu118`、`cu121`、`cu124` 这类 CUDA 版本号的包。
- 仓库里有没有 `.cu`、`.cuh` 文件，或 `setup.py` 里有没有 `CUDAExtension`。
- 代码里有没有写死的 `.cuda()`、`device="cuda"`（这种容易改）。
- README 有没有提到 MPS、Apple Silicon、MLX 支持。

### Q3：权重到底是什么？是「用多少调多少」吗？

不是。准确的理解是：**架构是神经网络的计算步骤（代码），权重是每一步用到的具体数字（文件）。推理时，输入数据按架构规定的路线，一层层和这些数字相乘、相加。**

用初中数学打比方：`y = k·x + b`

- **架构**：「y = k·x + b」这个公式的形状，规定先乘再加。
- **权重**：k = 0.6、b = 1.0 这两个具体数字。
- **推理**：把 x = 3 代进去，算出 y = 2.8。
- **训练**：不断调整 k 和 b，让算出的 y 越来越接近正确答案。

大模型一样，只是有几十层、几十亿个数字。

| 概念 | 是什么 | 存在哪 | Qwen3-8B 例子 |
|---|---|---|---|
| 架构 | 计算公式：怎么乘、怎么加、几层 | 代码 + config.json | 36 层，维度 4096，32 个注意力头 |
| 权重 | 公式里的数字（参数） | .safetensors 文件 | 约 82 亿个数，BF16 约 16.4GB |
| 生成方法 | 怎么使用模型 | 推理代码 | 逐字生成 + 温度采样（生图是扩散去噪） |
| 硬件部署 | 放在哪些卡上、怎么拆、怎么通信 | 分布式库的配置 | 一张卡就够 |

**架构 + 权重 = 模型；生成方法 = 怎么用它；硬件部署 = 在哪里跑、怎么拆。** 这是四件相互独立的事。

放到显卡上时，显存里有三样东西：

1. **权重**：推理前**一次性全部**搬进显存，不是「用多少调多少」。它最大，推理时不变。
2. **输入和中间结果**（激活值）：随句子长度变化。
3. **KV cache**：生成时记住前文的缓存，随上下文变长而增加。

GPU 计算核心每生成一个字，都要把全部权重从显存读一遍，和当前向量相乘。所以**生成速度主要看显存带宽**。MoE 例外：每个字只用到一部分专家（DeepSeek-V4-Pro 只用 1.6T 里的 49B），但所有专家仍要放在显存里。

迷你模型的 1,238 个权重分布：

| 部分 | 形状 | 个数 |
|---|---|---|
| 词嵌入 E | 38 × 8 | 304 |
| 位置 P | 8 × 8 | 64 |
| 注意力 Wq、Wk、Wv | 2 头 × 3 × (8×4) | 192 |
| 输出投影 Wo | 8 × 8 | 64 |
| FFN 第一层 W₁ + b₁ | 8 × 16 + 16 | 144 |
| FFN 第二层 W₂ | 16 × 8 | 128 |
| 输出头 U + bU | 8 × 38 + 38 | 342 |
| **合计** | | **1,238** |

### Q4：参数放在 5 张 H100 上，是怎么调用它们的？

权重本身只是数字，不会「调用 GPU」。真实流程是：

1. 框架读取权重文件。
2. **分布式库**按你设定的**并行策略**，把权重切好、搬进各张卡的显存。
3. 计算时由**通信库**（NVIDIA 用 NCCL，走 NVLink 或 InfiniBand）在卡之间交换数据。

5 张 H100 = 5 × 80GB = 400GB：

- **推理**：放得下 BF16 的 70B 模型（约 141GB）。但张量并行要求注意力头数能被卡数整除，通常只能用 2、4、8 张，**5 张不好拆**，只能按层切（流水线并行，80 层切成 5 份，每卡 16 层）。
- **训练**：全参数训练每个参数要约 16 字节，400GB 大约只能到 20B 左右，还需要 ZeRO / FSDP。

### Q5：Mac 自研芯片支持训练什么模型？

**模型种类不重要，关键是硬件和软件支不支持。** 所有神经网络本质上都是矩阵乘法加少量其他运算，框架支持这些运算就能训练。真正的限制只有三个：

1. 内存装不装得下（32GB，CPU 和 GPU 共用）。
2. 算力够不够快（决定训练几小时还是几周）。
3. 项目有没有绑死 CUDA。

### Q6：图片比语言难吗？3D 呢？

- **图片**：
  - 推理不难，SD 1.5、SDXL、FLUX 4-bit 都能跑。
  - 训练更重：一张图就是几十万个像素值，扩散模型还要反复学「去噪」。
  - Mac 上可行的实验：从零训练 MNIST 或 32×32 小图扩散模型（几小时）、给 SD 1.5 训练 LoRA。SDXL 的 LoRA 能做但慢；FLUX 微调在 32GB 上不现实。
- **3D**：
  - Hunyuan3D、TRELLIS 依赖 CUDA 专用库（稀疏卷积、可微光栅化等），Mac 上很难装。
  - 能做的小实验：点云扩散玩具、小规模 NeRF 或 3D 高斯泼溅（如 OpenSplat 声称支持 Apple Metal，未在你的机器上验证）。

---

## 7. 算力与部署：显存、算力、精度、并行、通信

### 7.1 精度：每个参数占多少字节

| 精度 | 每参数字节 | 用途 |
|---|---|---|
| FP32 | 4 | 训练时的主权重、优化器状态 |
| BF16 / FP16 | 2 | 训练和推理的主流精度 |
| FP8 / INT8 | 1 | DeepSeek-V3/V4 训练；8-bit 推理 |
| 4-bit | 约 0.56（每组还要存缩放系数，约 4.5 位） | 笔记本上跑模型、QLoRA |

量化实验（迷你模型的全部权重矩阵，按行取最大绝对值做缩放）：

- 8 位几乎无损。
- 4 位平均误差约 8%，但第一名仍然是 mat。
- 2 位明显变差。

大模型冗余多，比迷你模型更耐量化。

### 7.2 显存账本：训练比推理贵多少

**全参数训练（混合精度 + Adam）每个参数 16 字节：**

| 项目 | 字节 |
|---|---|
| BF16 权重 | 2 |
| BF16 梯度 | 2 |
| FP32 主权重 | 4 |
| Adam 一阶动量 m（FP32） | 4 |
| Adam 二阶动量 v（FP32） | 4 |
| **合计** | **16** |

另外还有：

- **激活值**：前向时每层的中间结果，反向传播要用。随序列长度和 batch 增长。
  - **激活重算**：只存每层输入，反向时重新算一遍。激活值大幅减少，代价是多约 1/3 的计算。
- **LoRA**：冻结原模型（BF16，每参数 2 字节），只训练很小的低秩适配矩阵，梯度和优化器状态几乎为 0。
- **QLoRA**：原模型再压成 4-bit（每参数约 0.56 字节）。

以 Qwen3-8B 为例（序列 2048、batch 1、开激活重算，估算）：

| 场景 | 单卡显存 |
|---|---|
| 推理 4-bit | 约 7.8 GB |
| 推理 BF16 | 约 19.6 GB |
| QLoRA 微调 | 约 9 GB |
| LoRA 微调 | 约 21 GB |
| 全参数训练 | 约 135 GB |

### 7.3 算力公式 6ND

**训练总计算量 ≈ 6 × N（参数量）× D（训练 token 数）**

- 前向：每个参数遇到每个 token，做一次乘法和一次加法 = 2 次运算。
- 反向：约是前向的 2 倍 = 4 次。
- 合计 6。LoRA 不算权重梯度，约 4；开激活重算再多约 1/3。

**训练时间 = 6ND ÷（卡数 × 峰值算力 × MFU）**

MFU（模型算力利用率）永远到不了 100%，要等数据、等通信、还有各种零碎计算。用公开报告反推：

| 模型 | 6ND | 报告的 GPU 小时 | 每卡实际算力 | 占 BF16 峰值 |
|---|---|---|---|---|
| DeepSeek-V3（37B 激活 × 14.8T token） | 3.29×10²⁴ | 278.8 万 H800 小时 | 约 328 TFLOPS | **约 33%** |
| Llama 3.1 405B（405B × 约 15T token） | 3.6×10²⁵ | 3,084 万 H100 小时 | 约 328 TFLOPS | **约 33%** |

> 说明：DeepSeek-V3 的 278.8 万小时包含上下文扩展和后训练，所以略高估了预训练时间。H800 的计算能力与 H100 相同（989.5 TFLOPS BF16），只是卡间互联带宽被削减。

**经验法则（Chinchilla，2022）**：算力有限时，训练 token 数约为参数量的 20 倍最划算。现在的模型通常远超这个比例，用更多数据换取推理时更小、更强的模型。

### 7.4 推理速度：prefill 看算力，decode 看带宽

- **Prefill（读入提示词）**：几千个 token 一起算，权重读一次能用很多次，瓶颈是**算力**。首字延迟 ≈ 2 × 激活参数 × 提示词长度 ÷（峰值 × 利用率）。
- **Decode（逐字生成）**：每个字都要把权重读一遍，瓶颈是**带宽**。每秒字数上限 ≈ 带宽 ÷ 每个字要读的字节数。
- **MoE 的好处**：每个字只读激活的专家，所以 Qwen3-30B-A3B（30.5B 总参数，3.35B 激活）生成速度接近 3B 小模型，又有 30B 模型的知识量。

### 7.5 五种并行

| 并行方式 | 怎么拆 | 比喻 | 代价 | 常用工具 |
|---|---|---|---|---|
| 数据并行 DP | 每卡一份完整模型，各算不同数据，每步汇总梯度（All-Reduce） | 多辆车各装一套 | 每张卡都要放下全部权重 + 梯度 + 优化器 | PyTorch DDP |
| 张量并行 TP | 把每层的大矩阵切开，分给几张卡 | 把大衣柜拆成几块分装 | 每层都要通信，只适合机器内 NVLink | Megatron-LM、vLLM |
| 流水线并行 PP | 按层切：卡 1 算前几层，交给卡 2 | 工厂流水线 | 后面的卡要等，有「气泡」 | Megatron-LM、DeepSpeed |
| 专家并行 EP | MoE 的专家分布在不同卡上 | 不同科室在不同楼层 | All-to-All 通信，负载不均 | DeepSpeed-MoE、Megatron |
| ZeRO / FSDP | 参数、梯度、优化器状态切片，每卡只保管 1/N，用时再借 | 一本书拆成分册 | 通信量比 DP 多约 50% | DeepSpeed、PyTorch FSDP |

ZeRO 三个阶段：

- **ZeRO-1**：只切优化器状态，每卡约 4P + 12P/N 字节。
- **ZeRO-2**：再切梯度，约 2P + 14P/N。
- **ZeRO-3 / FSDP**：权重也切，约 16P/N。

以 4 张 H100 全参数训练 Qwen3-8B 为例（开激活重算，估算）：

| 方案 | 每卡显存 | 结果 |
|---|---|---|
| 纯数据并行 | 约 135 GB | 放不下 |
| 张量并行 4 | 约 35 GB | 可以 |
| 流水线并行 4 | 约 37 GB | 可以 |
| ZeRO-3 | 约 36 GB | 可以 |

真实的大规模训练会组合使用：节点内用张量并行（NVLink 快），节点间用流水线 + 数据并行，MoE 再加专家并行。DeepSeek-V3 在 2,048 张 H800 上训练。

### 7.6 卡之间的通信

| 连接 | 双向带宽（GB/s） |
|---|---|
| PCIe 4.0 x16 | 64 |
| PCIe 5.0 x16 | 128 |
| InfiniBand NDR（400 Gb/s） | 约 100 |
| NVLink 3（A100） | 600 |
| NVLink 4（H100 / H200） | 900 |
| NVLink 5（B200） | 1,800 |

- 数据并行每一步都要汇总一次梯度，传输量约为 2 × 参数量（BF16）× 2。
- 全局 batch 固定时，卡越多，每卡计算越少，但汇总梯度的时间不变，效率就下降。
- 一台机器内 8 张卡走 NVLink，跨机器只能走 InfiniBand，所以超过 8 张卡后效率曲线有拐点。
- 估算示例：8B 模型、全局 batch 100 万 token、H100 + NVLink：
  - 256 张卡时效率仍接近 100%。
  - 1,024 张卡时降到约 45%。
  - 换成 PCIe 4.0 时，64 张卡约 81%，256 张卡约 29%。

---

## 8. 配置模拟器：公式、假设与典型结果

### 8.1 硬件规格（模拟器内置）

| 显卡 | 显存 | 可用（估） | 带宽 GB/s | BF16 稠密 TFLOPS | FP8 稠密 TFLOPS | 卡间互联 |
|---|---|---|---|---|---|---|
| MacBook Pro M5 | 32 GB 统一内存 | 22.4 | 153 | 约 24（估算） | — | 单机 |
| RTX 4090 | 24 GB | 22.5 | 1,008 | 165.2 | 330.3 | PCIe 4.0（无 NVLink） |
| A100 80GB SXM | 80 GB | 76 | 2,039 | 312 | 不支持 | NVLink 3（600） |
| H100 80GB SXM | 80 GB | 76 | 3,350 | 989.5 | 1,979 | NVLink 4（900） |
| H200 141GB SXM | 141 GB | 134 | 4,800 | 989.5 | 1,979 | NVLink 4（900） |
| B200 | 180 GB | 171 | 8,000 | 约 2,250（由 FP8 折半推算） | 4,500 | NVLink 5（1,800） |

说明：

- NVIDIA 官方页上的张量算力多为「含稀疏」数字，稠密算力是它的一半，这里已经折算。
- B200 数据来自 DGX B200（8 卡）的总量 ÷ 8。
- M5 的算力 Apple 没有公布。约 24 TFLOPS 是用 Apple 公布的数据反推的：14B 4-bit 模型读入 4096 词提示「不到 10 秒」、30B MoE「不到 3 秒」。
- macOS 默认只让 GPU 使用约 70% 的统一内存。

### 8.2 模型（参数由 config.json 计算）

| 模型 | 层数 | 维度 | 头 / KV 头 | FFN | 总参数 | 激活参数 | KV cache / token |
|---|---|---|---|---|---|---|---|
| 迷你模型 | 1 | 8 | 2 / 2 | 16 | 1,238 | 1,238 | — |
| nanoGPT（莎士比亚字符级） | 6 | 384 | 6 / 6 | 1536 | 10.7M | 10.7M | 9.2 KB |
| GPT-2 Small | 12 | 768 | 12 / 12 | 3072 | 124M | 124M | 36.9 KB |
| Qwen3-0.6B | 28 | 1024 | 16 / 8 | 3072 | 596M | 596M | 115 KB |
| Qwen3-1.7B | 28 | 2048 | 16 / 8 | 6144 | 1.72B | 1.72B | 115 KB |
| Qwen3-8B | 36 | 4096 | 32 / 8 | 12288 | 8.19B | 8.19B | 147 KB |
| Qwen3-14B | 40 | 5120 | 40 / 8 | 17408 | 14.8B | 14.8B | 164 KB |
| Qwen3-32B | 64 | 5120 | 64 / 8 | 25600 | 32.8B | 32.8B | 262 KB |
| Qwen3-30B-A3B（MoE 128 专家选 8） | 48 | 2048 | 32 / 4 | 专家 768 | 30.5B | 3.35B | 98 KB |
| Llama 3.1 70B | 80 | 8192 | 64 / 8 | 28672 | 70.6B | 70.6B | 328 KB |
| DeepSeek-V4-Pro | 61 | 7168 | 128 | MoE 384 选 6 | 1.6T | 49B | 估算 |

参数量计算方法：

- 每层注意力 = d × (头数 × 头维) + 2 × d × (KV 头数 × 头维) + (头数 × 头维) × d。
- 每层 FFN（SwiGLU）= 3 × d × FFN 宽度。
- 总数 = 层数 × (注意力 + FFN) + 词嵌入 V × d + 输出头 V × d（共用词表时不算输出头）。
- KV cache 每 token = 2 × 层数 × KV 头数 × 头维 × 2 字节。

### 8.3 模拟器里的公式（全部是估算）

- **训练显存**（每卡）= 权重 + 梯度 + 优化器（按 ZeRO 阶段切分）+ 激活值 + 框架开销（NVIDIA 约 1.5GB）。
  - 激活值每 token 每层约 2 × (8d + 2.5 × FFN 有效宽度) 字节。
  - 开激活重算后，每层只存输入（2d 字节）。
  - 输出 logits 按 V × 4 字节计。
- **推理显存** = 权重 × 精度字节 ÷ 切分数 + KV cache（上下文 × 并发人数）+ 少量中间结果 + 开销。
- **训练时间**：
  - 每步计算 = (6 或 4) × 激活参数 × 全局 batch（加注意力项和重算），除以（卡数 × 峰值 × MFU）。
  - 再加上张量并行通信、专家 All-to-All、流水线气泡、没能和计算重叠的梯度同步。
- **推理速度**：
  - 每步时间 = max(读权重和 KV ÷ (带宽 × 70%), 算力上限)，加上每层固定开销和通信延迟。
  - 首字延迟 = prefill 计算量 ÷（张量并行卡数 × 峰值 × 50%）。
- **并行方案**：枚举所有张量并行（1/2/4/8，需整除头数）、流水线（任意能整除的段数）、数据并行、ZeRO 0–3、专家并行组合，先保证放得下，再选时间最短的。
- **误差**：真实结果会因框架、内核、实现细节相差 1.5–3 倍。可以用自己的实测去校准 MFU。

### 8.4 典型结果（模拟器估算）

**这台 MacBook Pro M5（32GB）：**

| 任务 | 设置 | 显存 | 速度 / 时间 |
|---|---|---|---|
| 推理 Qwen3-8B 4-bit | 提示词 4096 | 约 6.9 GB | 约 23 字/秒，首字约 5 秒 |
| 推理 Qwen3-14B 4-bit | 提示词 4096 | 约 10.7 GB | 约 13 字/秒，首字约 9.4 秒（Apple 实测「不到 10 秒」） |
| 推理 Qwen3-30B-A3B 4-bit | 提示词 4096 | 约 19 GB | 约 55 字/秒，首字约 2.3 秒（Apple 实测「不到 3 秒」） |
| 推理 Qwen3-32B 4-bit | 提示词 4096 | 约 21 GB（很紧） | 约 6 字/秒，首字约 21 秒 |
| 推理 Qwen3-8B BF16 | — | 约 18.7 GB | 约 7 字/秒 |
| 从零训练 nanoGPT 10.7M | 5,000 万 token | 约 0.5 GB | 约 8 分钟 |
| LoRA Qwen3-1.7B | 1,000 万 token，序列 1024 | 约 4.8 GB | 约 3 小时（100 万 token 约 19 分钟） |
| QLoRA Qwen3-8B | 1,000 万 token，序列 1024 | 约 6.7 GB | 约 18 小时（100 万 token 约 1.8 小时） |
| 全参数微调 Qwen3-0.6B | 1,000 万 token | 约 10.6 GB | 约 1.5 小时 |
| 全参数微调 Qwen3-1.7B | — | 约 28.6 GB | **放不下** |

**云端 GPU：**

| 任务 | 硬件 | 推荐方案 | 结果 |
|---|---|---|---|
| Qwen3-8B 全参数，100 亿 token | 8 × H100 | 数据并行 8 + ZeRO-1 | 每卡约 51GB，约 2.6 天 |
| Llama 70B 全参数 | 8 × H100 | — | 放不下（每卡需约 141GB，需 CPU offload 或更多卡） |
| Llama 70B 全参数，100 亿 token | 64 × H100 | 数据并行 64 + ZeRO-3 | 每卡约 28GB，约 2.7 天 |
| Llama 70B BF16 推理 | 5 × H100 | 流水线 5（只能按层切） | 每卡约 31GB，单人约 16 字/秒 |
| DeepSeek-V4-Pro FP8 推理 | 16 × H200 | 张量 8 × 流水线 2 | 每卡约 102GB，理想上限约 90 字/秒 |

---

## 9. 我的 MacBook Pro M5 能做什么

### 9.1 硬件

- **芯片**：M5（标准版）。CPU 10 核（4 性能核 + 6 能效核），GPU 10 核且**每个 GPU 核心带一个 Neural Accelerator**，16 核神经网络引擎。
- **内存**：32GB 统一内存（CPU 和 GPU 共用），带宽 153GB/s，比 M4 高约 30%。
- **系统**：macOS Tahoe 26.6。MLX 需要 macOS 26.2 以上才能用上 GPU 里的 Neural Accelerator，你已满足。
- **Apple 的说法**：GPU 的 AI 峰值算力是 M4 的 4 倍以上、M1 的 6 倍以上。

### 9.2 Apple 官方 MLX 基准（M5 对比 M4，24GB 机型，提示词 4096，生成 128）

| 模型 | 精度 | 首字速度提升 | 生成速度提升 | 内存 |
|---|---|---|---|---|
| Qwen3-1.7B | BF16 | 3.57× | 1.27× | 4.40 GB |
| Qwen3-8B | BF16 | 3.62× | 1.24× | 17.46 GB |
| Qwen3-8B | 4-bit | 3.97× | 1.24× | 5.61 GB |
| Qwen3-14B | 4-bit | 4.06× | 1.19× | 9.16 GB |
| gpt-oss-20b | MXFP4 | 3.33× | 1.24× | 12.08 GB |
| Qwen3-30B-A3B | 4-bit | 3.52× | 1.25× | 17.31 GB |

- 首字快了约 4 倍，靠的是 Neural Accelerator 提升算力。
- 生成只快约 19–27%，靠的是带宽提升，再次印证「生成看带宽」。
- FLUX-dev 4-bit（12B）生成一张 1024×1024 图片，比 M4 快 3.8 倍以上。

### 9.3 能力总表

| 场景 | 可行性 | 范围 |
|---|---|---|
| 跑小模型（推理） | 很好 | 4-bit 下 7–14B 流畅；30B MoE 也能跑；32B 稠密模型勉强 |
| LoRA / QLoRA 微调 | 主力场景 | 0.5–3B 很舒服；7–8B 的 QLoRA 可以做，但以小时计 |
| 全参数微调 | 只限小模型 | 约 1B 以内 |
| 从零训练 | 教学级 | 1 亿参数以内；几千万参数几小时 |
| 生图推理 | 可以 | SD 1.5、SDXL、FLUX 4-bit（你电脑上已有 ComfyUI 文件夹） |
| 生图训练 | 小实验可以 | MNIST 扩散、SD 1.5 LoRA |
| 生 3D | 基本不行 | 主流模型依赖 CUDA |

### 9.4 主要限制

1. **没有 CUDA**：大量 GitHub 项目跑不了，挑项目前先检查（见第 6 节 Q2 末尾的清单）。
2. **内存共用**：32GB 扣掉系统和应用，能给模型的约 20–24GB。
3. **算力有限**：适合实验、理解原理和小规模微调，不适合大数据集长时间训练。14 英寸机身长时间满载会发热降频。

### 9.5 工具

| 工具 | 用途 | 说明 |
|---|---|---|
| **MLX** | Apple 官方深度学习框架 | 在 M5 上最快，能用 Neural Accelerator |
| **mlx-lm** | 语言模型推理、LoRA/QLoRA 微调、量化 | 命令行即可完成大部分工作 |
| **mlx-vlm** | 图文模型 | |
| **mlx-examples** | Stable Diffusion、FLUX、Whisper 等例子 | |
| **PyTorch + MPS** | 兼容大部分教程代码 | 少数算子不支持时退回 CPU |
| **Ollama / LM Studio / llama.cpp** | 只跑模型、聊天 | 最省事（你电脑上已有 .ollama 文件夹） |
| **ComfyUI / Draw Things** | 生图 | |
| **Core ML** | 部署到 App，能用神经网络引擎 | 基本不用来训练 |

---

## 10. 用这台 Mac 训练模型的全流程（实操手册）

> 这一节把「大公司训练大模型的全流程」缩小到这台 Mac 上能跑的规模，一步步走一遍。
> 命令以写作时的 mlx-lm、nanoGPT、PyTorch 文档为准；不同版本的参数名可能变化，运行前先用 `--help` 确认。
> 每一步都标了配置模拟器的估算，跑完后可以拿实测去校准。

### 10.0 全景：大模型流程 vs 你的 Mac 版

| 阶段 | 大模型实际怎么做 | 在这台 Mac 上的缩小版 |
|---|---|---|
| ① 估算 | 用 6ND、显存公式规划卡数、时间、成本 | 用实验室里的「配置模拟器」 |
| ② 环境 | 集群 + CUDA + PyTorch + Megatron / DeepSpeed | Python + MLX / mlx-lm + PyTorch(MPS) |
| ③ 数据 | 几十 T token，抓取 → 过滤 → 去重 → 配比 | 几 MB 到几百 MB 文本；自己写或整理的 jsonl |
| ④ 预训练 | 数千张卡训练几个月 | nanoGPT 从零训练 1,000 万参数的小模型，几分钟到几小时 |
| ⑤ SFT 微调 | 指令数据全参数或部分参数微调 | 用 mlx-lm 对 Qwen3 0.6B / 1.7B 做 LoRA，8B 做 QLoRA |
| ⑥ 对齐（RL / DPO） | RLHF、GRPO、蒸馏 | 进阶：mlx-lm 社区的 DPO 实现，或先跳过 |
| ⑦ 评估 | 大量基准测试 + 人工评测 | 验证集损失 + 自己准备的测试问题 |
| ⑧ 部署 | 多卡推理服务（vLLM、SGLang） | 合并 LoRA → 量化 → 本地聊天（mlx-lm / Ollama / LM Studio） |
| ⑨ 复盘 | 计算实际 MFU，指导下次规划 | 用实测速度校准模拟器 |

### 10.1 第 ① 步：先用模拟器估算

打开实验室 → 算力与部署 → 配置模拟器：

1. 显卡选「M5 32GB」。
2. 选模型和任务（例如 Qwen3-1.7B + LoRA 微调）。
3. 设置训练 token 总数（数据集大小 × 训练轮数）、序列长度、全局 batch。
4. 看三个数字：
   - **每卡显存**：要低于 22.4GB（绿色）。
   - **训练时间**。
   - **梯度累积次数**：全局 batch ÷ (micro batch × 序列长度)。
5. 放不下时按提示调整：开激活重算、缩短序列、换 QLoRA、换小模型。

**如何估算 token 数**：中文大约 1 个汉字 ≈ 1–1.5 个 token，英文约 1 个单词 ≈ 1.3 个 token。1,000 条对话 × 每条 500 token × 3 轮 = 150 万 token。

### 10.2 第 ② 步：搭环境

macOS 自带的 `/usr/bin/python3` 版本较旧，建议用 conda 或 venv 单独建一个环境（你的电脑上已经有 anaconda）：

```bash
# 方案 A：conda
conda create -n ml python=3.12 -y
conda activate ml

# 方案 B：venv（需要先装好新版 Python，例如通过 Homebrew）
python3.12 -m venv ~/venvs/ml
source ~/venvs/ml/bin/activate

# 安装
pip install -U mlx mlx-lm                # Apple 官方框架 + 语言模型工具
pip install -U torch torchvision         # PyTorch（Mac 版自带 MPS 后端）
pip install -U numpy transformers datasets tiktoken tqdm matplotlib
```

检查 GPU 是否可用：

```python
# check.py
import torch, mlx.core as mx
print("PyTorch MPS 可用:", torch.backends.mps.is_available())
x = torch.randn(4096, 4096, device="mps"); print("MPS 矩阵乘 OK:", (x @ x).shape)
print("MLX 默认设备:", mx.default_device())
a = mx.random.normal((4096, 4096)); mx.eval(a @ a); print("MLX 矩阵乘 OK")
```

可选：调高 GPU 可用内存上限（默认约 70%）。**有风险**，设太高可能导致系统卡顿；重启后自动恢复：

```bash
sudo sysctl iogpu.wired_limit_mb=24576   # 允许 GPU 使用约 24GB
```

### 10.3 第 ③ 步：先跑通推理（确认一切正常）

```bash
# 用 mlx-lm 跑一个 4-bit 的 8B 模型（第一次会从 Hugging Face 下载）
mlx_lm.generate --model mlx-community/Qwen3-8B-4bit --prompt "用三句话解释什么是注意力机制" --max-tokens 300

# 或者交互式聊天
mlx_lm.chat --model mlx-community/Qwen3-8B-4bit

# 或者用 Ollama（最省事）
ollama run qwen3:8b
```

记下终端里打印的**生成速度（tokens-per-sec）**和**峰值内存（Peak memory）**，和模拟器的估算（约 23 字/秒、约 7GB）对比。

> 模型仓库名以 Hugging Face 上实际存在的为准；mlx-community 组织下有大量已转换好的 MLX 格式模型。

### 10.4 第 ④ 步：从零预训练一个小 GPT（nanoGPT）

这是「预训练」阶段的缩小版：随机初始化一个 1,070 万参数的 Transformer，在莎士比亚全集（约 100 万字符）上学「猜下一个字符」。

```bash
git clone https://github.com/karpathy/nanoGPT
cd nanoGPT
python data/shakespeare_char/prepare.py        # 下载并切分数据，生成 train.bin / val.bin
python train.py config/train_shakespeare_char.py --device=mps --compile=False
python sample.py --out_dir=out-shakespeare-char --device=mps   # 生成文本
```

**你会看到**：

- 训练损失从约 4.2（≈ ln 65，相当于在 65 个字符里乱猜）一路下降。
- 验证损失降到约 1.5 左右时，生成的文本已经像模像样（有人名、换行、类似古英语的句子）。
- 继续训练下去，训练损失还在降、验证损失开始回升，这就是**过拟合**。

**对照实验室里的概念**：

| 配置项 | 对应概念 |
|---|---|
| `n_layer=6, n_head=6, n_embd=384` | 架构（config） |
| `block_size=256` | 上下文长度 |
| `batch_size=64` | batch size |
| `gradient_accumulation_steps` | 梯度累积 |
| `learning_rate=1e-3, warmup_iters, lr_decay_iters` | 学习率与调度（预热 + 余弦衰减） |
| `dropout=0.2` | 防止过拟合 |
| `out-shakespeare-char/ckpt.pt` | 训练得到的权重文件 |

**可以做的小实验**（每次改一个变量，记录验证损失）：

1. 学习率改成 1e-2 和 1e-4，看是否发散或学得慢（对照实验室里「学习率 0.2 发散」的曲线）。
2. 去掉预热（warmup_iters=0）。
3. 层数 6 → 2 → 12，看模型大小和效果的关系。
4. batch_size 改小，同时加大 gradient_accumulation_steps，验证等效 batch 相同时结果接近。

**模拟器估算**：5,000 万 token 约 8 分钟，显存不到 1GB。

### 10.5 第 ⑤ 步：LoRA 微调 Qwen3（SFT 的缩小版）

#### 5.1 准备数据

建一个文件夹 `data/`，放 `train.jsonl` 和 `valid.jsonl`（可选 `test.jsonl`），每行一条 JSON。mlx-lm 支持三种格式：

```jsonl
{"messages": [{"role": "system", "content": "你是 3D 打印领域的助手。"}, {"role": "user", "content": "FDM 和 SLA 有什么区别？"}, {"role": "assistant", "content": "FDM 是熔融挤出……SLA 是光固化……"}]}
```

```jsonl
{"prompt": "把下面的句子翻译成英文：今天天气很好。", "completion": "The weather is nice today."}
```

```jsonl
{"text": "任意一段纯文本，用于继续预训练式的微调。"}
```

**数据建议**：

- 几百到几千条高质量样本，比几万条低质量样本有用（对照「数据筛选」那一节）。
- 训练集和验证集按 9:1 左右划分，验证集不要和训练集重复。
- 风格、格式统一；回答里不要出现你不想让模型学会的东西。

#### 5.2 训练

```bash
# LoRA：原模型 BF16 冻结，只训练低秩适配矩阵
mlx_lm.lora \
  --model Qwen/Qwen3-1.7B \
  --train \
  --data ./data \
  --batch-size 4 \
  --num-layers 16 \
  --iters 600 \
  --learning-rate 1e-5 \
  --adapter-path ./adapters \
  --grad-checkpoint
```

| 参数 | 含义 | 对应概念 |
|---|---|---|
| `--num-layers` | 给最后多少层加 LoRA | 层数越多，可训练参数越多、越慢 |
| `--batch-size` | 每步样本数 | batch size |
| `--iters` | 训练步数 | 总 token = 步数 × batch × 平均长度 |
| `--learning-rate` | 学习率 | LoRA 常用 1e-5 到 1e-4 |
| `--grad-checkpoint` | 激活重算 | 省显存、多约 1/3 计算 |
| `--adapter-path` | LoRA 权重保存位置 | 只有几 MB 到几十 MB |

训练日志里会定期打印：训练损失（Train loss）、验证损失（Val loss）、学习率、每秒处理 token 数（Tokens/sec）、峰值内存（Peak mem）。

**怎么看**：

- 训练损失和验证损失一起降：正常。
- 训练损失降、验证损失升：过拟合，减少步数或增加数据。
- 损失突然变成 NaN 或暴涨：学习率太大。
- 内存超了：减小 batch-size、减少 num-layers、缩短样本、开 grad-checkpoint，或换 QLoRA。

#### 5.3 QLoRA：微调 8B

给 `--model` 传一个 4-bit 量化的模型，mlx-lm 会自动按 QLoRA 训练：

```bash
# 先把模型转成 4-bit（也可以直接用 mlx-community 上已转换好的）
mlx_lm.convert --hf-path Qwen/Qwen3-8B -q --mlx-path ./qwen3-8b-4bit

mlx_lm.lora --model ./qwen3-8b-4bit --train --data ./data \
  --batch-size 2 --num-layers 16 --iters 600 --adapter-path ./adapters-8b --grad-checkpoint
```

**模拟器估算**：

| 任务 | 显存 | 100 万 token 耗时 |
|---|---|---|
| Qwen3-1.7B LoRA | 约 5 GB | 约 20 分钟 |
| Qwen3-8B QLoRA | 约 7 GB | 约 1.8 小时 |

#### 5.4 评估与使用

```bash
# 在测试集上算损失和困惑度
mlx_lm.lora --model Qwen/Qwen3-1.7B --adapter-path ./adapters --data ./data --test

# 加载 LoRA 生成，对比加载前后的回答
mlx_lm.generate --model Qwen/Qwen3-1.7B --adapter-path ./adapters --prompt "FDM 和 SLA 有什么区别？"
mlx_lm.generate --model Qwen/Qwen3-1.7B --prompt "FDM 和 SLA 有什么区别？"
```

**评估建议**：准备 20–50 个训练集里没有的问题，微调前后各生成一次，并排对比：风格对不对、事实对不对、有没有变笨（灾难性遗忘）。

### 10.6 第 ⑥ 步：偏好对齐（进阶，可选）

- 大模型在 SFT 之后会做 RLHF / DPO / GRPO，让回答更符合偏好或答对率更高。
- 在 Mac 上可以做 DPO 的小实验：数据格式是 `{"prompt": ..., "chosen": 好回答, "rejected": 差回答}`。
- mlx-lm 官方以 SFT / LoRA 为主，DPO、GRPO 需要社区实现或自己写训练循环。建议先把 SFT 跑熟再碰。

### 10.7 第 ⑦ 步：合并、量化、部署

```bash
# 把 LoRA 合并进原模型，得到一个完整的新模型
mlx_lm.fuse --model Qwen/Qwen3-1.7B --adapter-path ./adapters --save-path ./qwen3-1.7b-mine

# 量化成 4-bit，体积更小、生成更快
mlx_lm.convert --hf-path ./qwen3-1.7b-mine -q --mlx-path ./qwen3-1.7b-mine-4bit

# 本地聊天
mlx_lm.chat --model ./qwen3-1.7b-mine-4bit
```

想放进 Ollama 或 LM Studio 的 GGUF 格式，需要用 llama.cpp 的转换脚本把合并后的（非量化）模型转成 GGUF。部分架构 mlx_lm.fuse 也支持直接导出 GGUF，以官方文档为准。

### 10.8 第 ⑧ 步：生图实验——从零训练一个 MNIST 扩散模型

这是「图像生成」一章原理的最小可运行版本：整流流，训练目标 v = ε − x₀，生成时沿直线从噪声走回图片。

```python
# tiny_flow_mnist.py —— PyTorch + MPS，约几十分钟（5 个 epoch）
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
        xt = (1 - tt) * x0 + tt * eps                           # 混合：x_t = (1-t)·x0 + t·ε
        loss = F.mse_loss(net(xt, t), eps - x0)                 # 预测速度 v = ε - x0（均方误差）
        opt.zero_grad(); loss.backward(); opt.step()
    print(f"epoch {ep}  loss {loss.item():.4f}")

# 生成：从纯噪声出发，沿速度方向一步步走回 t = 0
net.eval(); x = torch.randn(64, 1, 28, 28, device=dev); N = 50
with torch.no_grad():
    for i in range(N, 0, -1):
        t = torch.full((64,), i / N, device=dev)
        x = x - (1 / N) * net(x, t)
utils.save_image(x * 0.5 + 0.5, "samples.png", nrow=8)
print("已保存 samples.png")
```

**可以做的小实验**：

1. 生成步数 N 改成 5、10、50、200，看质量和速度的取舍。
2. 加条件：把数字类别也作为输入，再实现 CFG（有条件和无条件预测的差值放大 w 倍）。
3. 换成 CIFAR-10（32×32 彩色），感受「图片比文字更吃算力」。

### 10.9 第 ⑨ 步：用实测校准模拟器

**训练**：从日志里读出 Tokens/sec，算实际利用率：

```
实际 MFU = 系数 × 激活参数量 × 每秒 token 数 ÷ 峰值算力
         系数：全参数 6、LoRA 4、开激活重算再乘 4/3
         峰值算力：M5 估算 24×10¹² FLOPS
```

例：Qwen3-1.7B LoRA，日志显示 1,000 tokens/sec：
4 × 1.72×10⁹ × 1,000 × 4/3 ÷ 24×10¹² ≈ 38%。

把这个数填进模拟器的「算力利用率 MFU」滑块，以后的估算就基于你自己的机器了。

**推理**：用 mlx_lm.generate 打印的生成速度对比模拟器的「单人生成速度」。如果实测明显偏高，说明 M5 的估算峰值偏保守，可以反过来修正。

### 10.10 第 ⑩ 步：什么时候该上云

出现以下情况时，租云端 GPU 更划算：

- 想全参数训练 1.5B 以上的模型。
- 数据超过几千万 token，Mac 要跑好几天。
- 项目依赖 CUDA 专用库（flash-attn、bitsandbytes、DeepSpeed、Hunyuan3D、TRELLIS 等）。
- 想做 3D 生成相关训练。

上云时流程不变，只是工具换成 NVIDIA 一套：

| 场景 | 工具 | 示例命令 |
|---|---|---|
| 单卡 LoRA / QLoRA | transformers + PEFT（+ bitsandbytes）、TRL、Unsloth | `python train_lora.py` |
| 多卡全参数 | PyTorch FSDP 或 DeepSpeed ZeRO | `torchrun --nproc_per_node 8 train.py` |
| 大规模预训练 | Megatron-LM、TorchTitan | `--tensor-model-parallel-size 8 --pipeline-model-parallel-size 2` |
| 多卡推理 | vLLM、SGLang | `vllm serve Qwen/Qwen3-32B --tensor-parallel-size 4` |

先在模拟器里选好显卡和卡数，估出 GPU 小时，再乘以实际租用单价得到预算。

### 10.11 常见问题排查

| 现象 | 原因 | 解决 |
|---|---|---|
| `ModuleNotFoundError: flash_attn` 或要求 CUDA | 项目绑死 CUDA | 找 MLX 版或纯 PyTorch 实现；或上云 |
| PyTorch 报某算子在 MPS 上未实现 | MPS 还缺部分算子 | 设置环境变量 `PYTORCH_ENABLE_MPS_FALLBACK=1`（该算子退回 CPU，会变慢） |
| 内存爆了、系统变卡 | 超出统一内存 | 减 batch、缩短序列、开激活重算、换 QLoRA；关闭其他大应用 |
| 训练很慢、风扇狂转 | 长时间满载降频 | 接电源、垫高散热；可接受时降低 batch |
| 损失变 NaN | 学习率太大，或 FP16 溢出 | 降学习率；优先用 BF16 |
| 下载模型很慢 | 网络 | 换镜像源或提前下载到本地路径 |

---

## 11. 术语表

| 术语 | 解释 |
|---|---|
| CUDA | NVIDIA 的 GPU 编程接口 |
| Metal | Apple 的 GPU 编程接口 |
| MPS | Metal Performance Shaders，PyTorch 在 Mac 上的 GPU 后端 |
| MLX | Apple 官方深度学习框架，专为 Apple Silicon 统一内存设计 |
| Neural Accelerator | M5 每个 GPU 核心里的矩阵加速单元 |
| 统一内存 | CPU 和 GPU 共用的一块内存，不需要来回拷贝 |
| 架构 | 模型的计算步骤（config.json + 代码） |
| 权重 / 参数 | 计算步骤里用到的数字（safetensors 文件） |
| token | 模型处理文本的最小单位 |
| Embedding | 把 token 编号换成向量 |
| 注意力 | 每个词按相似度从其他词那里搬信息 |
| FFN | 前馈网络，每个位置单独做的变换 |
| MoE | 混合专家，每个 token 只激活部分专家 |
| KV cache | 生成时缓存之前每个位置的 K、V |
| Prefill / Decode | 读入提示词阶段（看算力）/ 逐字生成阶段（看带宽） |
| BF16 / FP8 / 4-bit | 精度，每参数 2 / 1 / 约 0.56 字节 |
| 量化 | 用更少的位数存权重 |
| 交叉熵 | LLM 的训练损失，−ln(正确答案的概率) |
| 反向传播 | 用链式法则算出每个参数的梯度 |
| 学习率 | 每一步沿梯度走多远 |
| batch size | 每一步用多少样本 |
| 梯度累积 | 分几次算梯度，攒够了再更新 |
| 激活重算 | 只存每层输入，反向时重算，用计算换显存 |
| 预热 / 余弦衰减 | 学习率先升后降的调度方式 |
| Adam / Muon | 优化器 |
| SFT | 监督微调 |
| RLHF / DPO / GRPO | 基于人类偏好或可验证奖励的对齐方法 |
| LoRA | 冻结原模型，只训练低秩适配矩阵 |
| QLoRA | 原模型压成 4-bit 再做 LoRA |
| 6ND | 训练计算量 ≈ 6 × 参数 × token |
| MFU | 模型算力利用率，实际算力 ÷ 峰值算力 |
| DP / TP / PP / EP | 数据 / 张量 / 流水线 / 专家并行 |
| ZeRO / FSDP | 把参数、梯度、优化器状态切片到多张卡 |
| All-Reduce / All-Gather / All-to-All | 多卡通信方式：汇总 / 收集 / 互相派送 |
| NVLink / InfiniBand / PCIe | 卡间 / 机器间 / 主板总线连接 |
| NCCL | NVIDIA 的多卡通信库 |
| 整流流 | 沿直线在噪声和图片之间插值的扩散方法 |
| CFG | 无分类器引导，放大提示词的作用 |
| UV 展开 / 烘焙 | 把 3D 表面摊平成 2D / 把颜色、法线、AO 写进贴图 |

---

## 12. 参考来源

- Apple Newsroom：Apple unleashes M5（2025-10-15）— https://www.apple.com/newsroom/2025/10/apple-unleashes-m5-the-next-big-leap-in-ai-performance-for-apple-silicon/
- Apple ML Research：Exploring LLMs with MLX and the Neural Accelerators in the M5 GPU（2025-11-19）— https://machinelearning.apple.com/research/exploring-llms-mlx-m5
- NVIDIA H100 — https://www.nvidia.com/en-us/data-center/h100/
- NVIDIA H200 — https://www.nvidia.com/en-us/data-center/h200/
- NVIDIA A100 — https://www.nvidia.com/en-us/data-center/a100/
- NVIDIA DGX B200 — https://www.nvidia.com/en-us/data-center/dgx-b200/
- NVIDIA Ada 架构白皮书（RTX 4090）— https://images.nvidia.com/aem-dam/Solutions/geforce/ada/nvidia-ada-gpu-architecture.pdf
- Qwen3 各模型 config.json（Hugging Face：Qwen/Qwen3-0.6B、1.7B、8B、14B、32B、30B-A3B）
- DeepSeek-V3 Technical Report — https://arxiv.org/abs/2412.19437
- Llama 3.1 模型卡 — https://huggingface.co/meta-llama/Llama-3.1-405B
- DeepSeek-V4 技术报告与 Hugging Face 配置（实验室 DeepSeek-V4-Pro 一章）
- Stable Diffusion 3 论文、Hunyuan3D 2.0 技术报告、TRELLIS 论文（实验室图像和 3D 章节）
- nanoGPT — https://github.com/karpathy/nanoGPT
- MLX / mlx-lm — https://github.com/ml-explore/mlx 、https://github.com/ml-explore/mlx-lm
- 经验法则：Goyal et al. 2017（线性缩放学习率）；Hoffmann et al. 2022（Chinchilla）；Rajbhandari et al.（ZeRO）

---

## 13. 下一步计划

1. **跑通环境**（10.2）和一次本地推理（10.3），记下速度和内存。
2. **nanoGPT 从零训练**（10.4），亲手体验损失曲线、过拟合、学习率的影响。
3. **LoRA 微调 Qwen3-1.7B**（10.5），用自己领域的数据（比如 3D 打印、3D 生成相关问答）。
4. **MNIST 扩散**（10.8），接上「图像生成」一章的原理。
5. **用实测校准模拟器**（10.9），把 MFU 和 M5 的真实速度填回去。
