import Link from 'next/link';
import type { CSSProperties } from 'react';
import {
  ArrowRight, Boxes, Cpu, GitBranch, Layers, Monitor, Network, Server,
  Rocket, Sparkles, Terminal, Wrench, BookOpen,
} from 'lucide-react';
import { GithubIcon as Github } from '@/components/github-icon';
import { Reveal } from '@/components/home/reveal';
import { CopyButton } from '@/components/home/copy';
import { InstallPanel } from '@/components/home/install';
import { TrainBenchMenu } from '@/components/home/trainbench-menu';
import { WechatQr } from '@/components/home/wechat-qr';
import { asset, citation, site } from '@/lib/site';
import { LATEST_VERSION } from '@/lib/versions';
import news from '@/content/news.json';
import siteData from '@/content/site-data.json';
import perf from '@/content/perf.json';

// README 的 examples 链接属于代码仓库，组织/模型链接属于 ModelScope 模型页。
function NewsText({ markdown }: { markdown: string }) {
  return markdown.split(/(\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!link) return <span key={i}>{part}</span>;
    const href = /^https?:\/\//.test(link[2]) ? link[2]
      : link[2].startsWith('examples/') ? `${site.repos.swift}/tree/main/${link[2]}`
      : `https://modelscope.cn/models/${link[2]}`;
    return <a key={i} href={href} target="_blank" rel="noreferrer">{link[1]}</a>;
  });
}

// 动画只表达组件关系，不绘制虚构的训练指标或性能曲线。
function FeatureVisual({ kind }: { kind: string }) {
  if (kind === 'models') return (
    <div className="swift-model-orbit" aria-hidden="true">
      <div className="swift-orbit-ring" /><div className="swift-orbit-ring swift-orbit-ring-inner" />
      <div className="swift-orbit-core"><Boxes size={26} /></div>
      {['Qwen', 'DeepSeek', 'GLM', 'Llama', 'Gemma', 'BGE / GTE'].map((label, i) => (
        <span key={label} className={`swift-orbit-label orbit-${i}`}>{label}</span>
      ))}
    </div>
  );
  if (kind === 'methods') return (
    <div className="swift-methods-visual" aria-hidden="true">
      {['Pre-train', 'SFT', 'DPO / KTO', 'GRPO / PPO', 'Distill', 'Agentic'].map((name, i) => (
        <span key={name} style={{ '--delay': `${i * -0.7}s` } as CSSProperties}><i />{name}</span>
      ))}
      <div className="swift-methods-line" />
    </div>
  );
  if (kind === 'hardware') return (
    <div className="swift-chip-visual" aria-hidden="true">
      <div className="swift-chip-lines" />
      <div className="swift-chip"><Cpu size={32} /><span>MS-SWIFT</span></div>
      <span className="swift-chip-label chip-left">CUDA</span><span className="swift-chip-label chip-right">NPU</span>
      <span className="swift-chip-label chip-bottom">torch_npu</span>
    </div>
  );
  if (kind === 'custom') return (
    <div className="swift-code-visual" aria-hidden="true">
      <div><span className="swift-code-purple">swift</span> sft <span className="swift-code-cyan">--tuner</span> lora</div>
      <div className="swift-code-muted"># CLI · Config · Code API</div>
      <div><span className="swift-code-purple">loss</span> · reward · template<span className="swift-cursor" /></div>
    </div>
  );
  if (kind === 'remote') return (
    <div className="swift-remote-visual" aria-hidden="true">
      <div><Terminal size={22} /><span>Driver</span></div>
      <span className="swift-packet-track"><i /><i /><i /></span>
      <div className="swift-remote-server"><Network size={26} /><span>twinkle-server</span></div>
      <span className="swift-packet-track"><i /><i /><i /></span>
      <div><Cpu size={22} /><span>Cluster</span></div>
    </div>
  );
  return (
    <div className="swift-tool-visual" aria-hidden="true">
      {([[ 'EvalScope', BookOpen ], [ 'Inference', Rocket ], [ 'Quantization', Layers ], [ 'Deploy', Network ]] as const)
        .map(([label, Icon]) => <span key={label}><Icon size={21} />{label}</span>)}
    </div>
  );
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const zh = lang === 'zh';
  const n = zh ? news.zh : news.en;
  const docs = `/${lang}/docs/${LATEST_VERSION}/`;
  const features = [
    { kind: 'models', icon: Boxes, label: 'MODEL ECOSYSTEM', title: zh ? 'Day0 支持新模型' : 'Day-0 support for new models',
      body: zh ? `${siteData.modelCount} 个模型，覆盖语言，多模态，embedding 与 reranker 模型。`
        : `${siteData.modelCount} models for language, multimodal, embedding and reranker training.`,
      href: `${docs}get-started/models-and-datasets/`, tags: ['Qwen', 'DeepSeek', 'GLM', 'Gemma', 'Llama'] },
    { kind: 'methods', icon: Layers, label: 'TRAINING & ALIGNMENT', title: zh ? '完善的训练方式' : 'Training methods',
      body: zh ? '预训练，SFT，偏好对齐，在线 RL 与蒸馏使用同一套命令与配置；支持 Agentic 训练与多种任务头。'
        : 'Pre-training, SFT, preference alignment, online RL and distillation share one CLI and config; Agentic training and multiple task heads included.',
      href: `${docs}get-started/quick-start/`, tags: ['PT', 'SFT', 'DPO', 'GRPO', 'GKD', 'Agentic'] },
    { kind: 'hardware', icon: Cpu, label: 'HARDWARE FLEXIBILITY', title: zh ? '多硬件环境支持' : 'Multiple hardware backends',
      body: zh ? '支持 NVIDIA GPU，昇腾 NPU 以及更多硬件平台，提供 Transformers 与 Megatron 等多种训练后端和多种并行方式。'
        : 'NVIDIA GPUs, Ascend NPUs and more hardware platforms, with Transformers and Megatron backends and several parallelism options.',
      href: `${docs}platforms/`, tags: ['CUDA', 'Ascend NPU', 'HF', 'Megatron'] },
    { kind: 'custom', icon: Terminal, label: 'OWN YOUR TRAINING LOOP', title: zh ? '灵活定制的训练过程' : 'Customizable training',
      body: zh ? '命令行开箱即用，Config 与代码 API 可以组合使用；loss，reward，数据与模板均支持自定义，无需重写训练栈。'
        : 'The CLI works out of the box and composes with Config and code APIs; loss, reward, data and templates are customizable without rewriting the training stack.',
      href: `${docs}interfaces/plugins/`, tags: ['CLI', 'Config', 'Code API', 'Plugins'] },
    { kind: 'remote', icon: Network, label: 'LOCAL CODE · REMOTE COMPUTE', title: zh ? '同命令远程训练' : 'Remote training with the same command',
      body: zh ? '通过 --mode remote 连接远程训练服务（twinkle-server），驱动逻辑留在本地，训练计算在远端集群执行，命令行与配置不变。'
        : 'Connect to a remote training service (twinkle-server) with --mode remote; the driver stays local while training runs on the remote cluster, with the same CLI and config.',
      href: `${docs}interfaces/server-client/`, tags: ['Ray', 'Remote', 'twinkle-server'] },
    { kind: 'tools', icon: Wrench, label: 'THE COMPLETE TOOLCHAIN', title: zh ? '全功能工具箱' : 'Complete toolchain',
      body: zh ? 'Benchmark评测，量化，推理与部署命令，配合可组合的 twinkle 组件，覆盖从实验到应用的完整流程。'
        : 'Benchmark evaluation, quantization, inference and deployment commands, with composable twinkle components covering the full workflow.',
      href: `${docs}interfaces/cli/`, tags: ['EvalScope', 'vLLM', 'SGLang', 'Quantization'] },
  ];

  return (
    <div id="nd-page" className="swift-home">
      <section className="swift-hero" aria-labelledby="hero-heading">
        {/* 羽毛头图按高度等比贴在右侧、底色与区块底色一致；亮暗两张图由 .dark 切换。 */}
        <div className="swift-hero-feather" aria-hidden="true"
          style={{ '--hero-feather-light': `url(${asset('/images/hero-feather.light.webp')})`, '--hero-feather-dark': `url(${asset('/images/hero-feather.dark.webp')})` } as CSSProperties} />
        <div className="swift-aurora" aria-hidden="true"><i /><i /><i /></div>
        <div className="swift-hero-grid" aria-hidden="true" />
        <div className="swift-hero-orbits" aria-hidden="true"><i /><i /><i /></div>
        <div className="swift-hero-content swift-container">
          <div className="swift-hero-badge"><span className="swift-live-dot" /> MS-SWIFT 5 <span className="swift-badge-separator">/</span> BUILT ON <a href={site.repos.twinkle} target="_blank" rel="noreferrer">TWINKLE</a></div>
          <h1 id="hero-heading" className="swift-hero-title">
            {zh ? '欢迎使用 MS-SWIFT 5' : 'Meet MS-SWIFT 5'}
          </h1>
          <p className="swift-hero-description">
            {zh ? 'Day0 支持新模型的一站式大模型训练框架，全量训练工具开箱即用。' : 'An all-in-one large-model training framework with day-0 support for new models and a complete training toolchain out of the box.'}
          </p>
          <div className="swift-hero-actions">
            <Link href={`${docs}get-started/quick-start/`} className="swift-button swift-button-primary">
              {zh ? '快速开始' : 'Quick start'}<ArrowRight size={17} />
            </Link>
            <TrainBenchMenu zh={zh} />
            <a href={site.repos.swift} className="swift-hero-github" target="_blank" rel="noreferrer"><Github size={17} /> GitHub <ArrowRight size={14} /></a>
          </div>
          <InstallPanel zh={zh} />
          <div className="swift-hero-footnote"><span />OPEN SOURCE<span />CLI · CODE API · WEBUI<span />{LATEST_VERSION}</div>
        </div>
      </section>

      <section className="swift-ecosystem swift-container" aria-label={zh ? '支持的模型生态' : 'Model ecosystem'}>
        <p>{zh ? 'DAY0 支持的模型（部分）' : 'A SAMPLE OF DAY-0 SUPPORTED MODELS'}</p>
        <div className="swift-model-wordmarks">
          <span>Qwen</span><span>DeepSeek</span><span>GLM</span><span>Kimi</span><span>MiniMax</span><span>Gemma</span>
        </div>
        <div className="swift-news">
          <span className="swift-news-label"><Rocket size={14} />NEWS</span>
          <time>{n.date}</time><p><NewsText markdown={n.markdown} /></p>
          <a href={n.source} target="_blank" rel="noreferrer" aria-label={zh ? '查看新闻来源' : 'View news source'}><ArrowRight size={16} /></a>
        </div>
      </section>

      <section className="swift-capabilities swift-container" aria-labelledby="features-heading">
        <Reveal className="swift-section-heading">
          <span className="swift-eyebrow"><Sparkles size={14} /> MS-SWIFT × TWINKLE</span>
          <h2 id="features-heading">{zh ? '能力概览' : 'Capabilities'}</h2>
          <p>{zh ? 'MS-SWIFT 负责模型与数据适配，配置与算法 recipe；twinkle 提供训练循环，采样，Ray 执行与 twinkle-server 组件。'
            : 'MS-SWIFT handles model and data adaptation, config and training recipes; twinkle provides the training loop, sampling, Ray execution and twinkle-server components.'}</p>
        </Reveal>
        <div className="swift-feature-grid">
          {features.map((feature, i) => (
            <Reveal key={feature.kind} className={`swift-feature swift-feature-${feature.kind}`} delay={i * 45}>
              <div className="swift-feature-top"><span className="swift-feature-icon"><feature.icon size={19} /></span><span>{feature.label}</span><span className="swift-feature-number">0{i + 1}</span></div>
              <FeatureVisual kind={feature.kind} />
              <h3>{feature.title}</h3><p className="swift-feature-description">{feature.body}</p>
              <div className="swift-feature-tags">{feature.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
              <Link href={feature.href} className="swift-feature-link">{zh ? '查看文档' : 'Documentation'}<ArrowRight size={16} /><span className="sr-only"> — {feature.title}</span></Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="swift-workbench swift-container" aria-labelledby="workbench-heading">
        <Reveal className="swift-workbench-card">
          <div className="swift-workbench-copy">
            <span className="swift-eyebrow"><Monitor size={15} /> TRAINBENCH</span>
            <h2 id="workbench-heading">{zh ? 'TrainBench 可视化工作台' : 'TrainBench visual workbench'}</h2>
            <p>{zh ? 'TrainBench 以网页界面管理训练任务，支持拖拽画布编排工作流，并通过 AutoResearch 自动开展实验。'
              : 'TrainBench manages training jobs from a web UI, composes workflows on a drag-and-drop canvas and runs experiments automatically with AutoResearch.'}</p>
            <div className="swift-workbench-tags"><span>Training</span><span>Workflow</span><span>AutoResearch</span></div>
            <Link href={`/${lang}/webui/quick-start/`} className="swift-button swift-button-primary">{zh ? 'TrainBench 文档' : 'TrainBench docs'}<ArrowRight size={16} /></Link>
          </div>
          <div className="swift-workbench-preview">
            <div className="swift-window-bar"><span className="swift-terminal-dots" aria-hidden="true"><i /><i /><i /></span><span>TrainBench</span><span className="swift-window-tag">WORKBENCH</span></div>
            {/* 真实界面素材，无虚构的训练状态或指标。 */}
            <img src={asset(zh ? '/images/web-ui.jpg' : '/images/web-ui-en.jpg')} alt={zh ? 'MS-SWIFT WebUI 界面' : 'MS-SWIFT WebUI interface'} width={1523} height={991} loading="lazy" />
          </div>
        </Reveal>
      </section>

      <section className="swift-workbench swift-container" aria-labelledby="async-rl-heading">
        <Reveal className="swift-workbench-card swift-async-card">
          <div className="swift-workbench-preview">
            <div className="swift-window-bar"><span className="swift-terminal-dots" aria-hidden="true"><i /><i /><i /></span><span>Agentic RL</span><span className="swift-window-tag">ASYNC DATAFLOW</span></div>
            <img src={asset(zh ? siteData.agenticFlowImage : siteData.agenticFlowImageEn)}
              alt={zh ? '异步 RL 数据流：多样本并发、就绪队列与训推重叠，标注 driver、actor 和远端训练服务' : 'Asynchronous RL dataflow: concurrent samples, a ready queue and overlapping sampling and training, with driver, actor and remote-service labels'}
              width={1440} height={900} loading="lazy" decoding="async" />
          </div>
          <div className="swift-workbench-copy">
            <span className="swift-eyebrow"><Network size={15} /> ASYNCHRONOUS RL</span>
            <h2 id="async-rl-heading">{zh ? '效率优先的异步 RL 设计' : 'Efficiency-first asynchronous RL'}</h2>
            <p>{zh ? 'StreamingDriver 按样本独立调度，完成评分的组进入就绪队列，采样与上一批训练重叠。通过有界窗口与策略版本约束控制数据新鲜度，减少等待；同一套组件支持 Ray 与远端训练服务。'
              : 'StreamingDriver schedules samples independently, queues fully scored groups and overlaps sampling with training on the previous batch. A bounded window and policy-version limits control data freshness and reduce waiting; the same components run on Ray or a remote training service.'}</p>
            <div className="swift-workbench-tags"><span>StreamingDriver</span><span>Agentic</span><span>{zh ? 'Ray / 远端训练服务' : 'Ray / Remote training service'}</span></div>
            <Link href={`${docs}algorithms/agentic/`} className="swift-button swift-button-primary">{zh ? '查看异步 RL 设计' : 'Explore asynchronous RL'}<ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </section>

      {/* 服务端架构图来自 server-client 文档；整张卡片可点击进入该文档，版式同 TrainBench 区块。 */}
      <section className="swift-workbench swift-container" aria-labelledby="infra-heading">
        <Reveal>
          <Link href={`${docs}interfaces/server-client/`} className="swift-workbench-card swift-infra-card">
            <div className="swift-workbench-copy">
              <span className="swift-eyebrow"><Server size={15} /> TWINKLE-SERVER</span>
              <h2 id="infra-heading">{zh ? '线性扩展的训练服务基础设施' : 'Training infrastructure that scales linearly'}</h2>
              <p>{zh
                ? 'twinkle-server 在 Ray Serve 上托管基础权重、优化器状态与采样引擎，计算应用按需增加副本即可线性扩展；客户端在本地 CPU 运行数据准备与训练循环，经 HTTP 发指令，多个用户共享同一基础模型、各自训练自己的 LoRA adapter。'
                : 'twinkle-server hosts base weights, optimizer state and sampling engines on Ray Serve, and compute apps scale by adding replicas. Clients run data preparation and the training loop on local CPUs and send commands over HTTP; many users share one base model while training their own LoRA adapters.'}</p>
              <div className="swift-workbench-tags"><span>Ray Serve</span><span>Gateway</span><span>{zh ? '多 LoRA' : 'Multi-LoRA'}</span><span>twinkle:// checkpoint</span></div>
              <span className="swift-button swift-button-primary">{zh ? '查看 server-client 文档' : 'Server-client docs'}<ArrowRight size={16} /></span>
            </div>
            <div className="swift-workbench-preview">
              {/* 文档中的服务端架构图，不绘制虚构的副本数或吞吐数字。 */}
              <img src={asset(zh ? siteData.serverArchImage : siteData.serverArchImageEn)}
                alt={zh ? 'twinkle-server 远程训练的服务端架构：客户端经 gateway 访问 Ray Serve 上的 model、sampler 与 processor 应用' : 'twinkle-server architecture: clients reach the model, sampler and processor apps on Ray Serve through a gateway'}
                width={1280} height={820} loading="lazy" decoding="async" />
            </div>
          </Link>
        </Reveal>
      </section>

      <section className="swift-performance swift-container">
        <Reveal className="swift-performance-card">
          <span className="swift-performance-icon"><GitBranch size={22} /></span>
          <div><span className="swift-eyebrow">PERFORMANCE & REGRESSION</span>
            <h2>{zh ? '可靠性与性能测试' : 'Reliability and performance'}</h2>
            <p>{perf.status === 'ready'
              ? (zh ? '与 v4 的速度对比，SFT loss 与 GRPO reward 回归曲线，以及大规模 GRPO 训练记录，数据可追溯至运行日志。' : 'Speed compared with v4, SFT loss and GRPO reward regression curves, and large-scale GRPO run records, traceable to run logs.')
              : (zh ? '性能基准结果待发布。只展示经过验证的数据，不提前给出性能数字。' : 'Benchmark results are pending. Verified measurements only. No premature performance claims.')}</p>
          </div>
          <Link href={`${docs}performance/`} className="swift-button swift-button-outline">{zh ? '查看结果' : 'Results'}<ArrowRight size={16} /></Link>
        </Reveal>
      </section>

      <section className="swift-community swift-container">
        <Reveal className="swift-section-heading">
          <span className="swift-eyebrow">COMMUNITY & CITATION</span>
          <h2>{zh ? '社区与引用' : 'Community and citation'}</h2>
          <p>{zh ? '通过 GitHub，Discord 与微信群交流问题与训练方法；在研究中使用 MS-SWIFT 时请引用下方论文。' : 'Discuss issues and training methods on GitHub, Discord and WeChat; cite the paper below when using MS-SWIFT in research.'}</p>
          <div className="swift-community-links">
            <a href={site.repos.swift} target="_blank" rel="noreferrer"><Github size={17} />MS-SWIFT<ArrowRight size={14} /></a>
            <a href={site.repos.twinkle} target="_blank" rel="noreferrer"><Boxes size={17} />Twinkle<ArrowRight size={14} /></a>
            <a href={site.discord} target="_blank" rel="noreferrer">Discord<ArrowRight size={14} /></a>
            <WechatQr label={zh ? '微信群' : 'WeChat'} />
          </div>
        </Reveal>
        <Reveal className="swift-citation">
          <div><BookOpen size={18} /><span>{zh ? '引用 MS-SWIFT' : 'Cite MS-SWIFT'}</span><CopyButton text={citation} label={zh ? '复制 BibTeX' : 'Copy BibTeX'} /></div>
          <details><summary>{zh ? '查看引用信息' : 'View citation'}</summary><pre><code>{citation}</code></pre></details>
        </Reveal>
      </section>
      <footer className="swift-footer swift-container"><span>MS-SWIFT <span className="swift-footer-cross">×</span> TWINKLE</span><p>{zh ? '开源、可组合的大模型训练体系。' : 'Open-source, composable large-model training.'}</p><span>ModelScope</span></footer>
    </div>
  );
}
