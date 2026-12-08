import Link from 'next/link';
import {
  ArrowRight, BookOpen, Boxes, Cpu, GitBranch, Layers, Network, Rocket, Terminal, Wrench,
} from 'lucide-react';
import { GithubIcon as Github } from '@/components/github-icon';
import { CopyButton } from '@/components/home/copy';
import { InstallPanel } from '@/components/home/install';
import { TrainBenchMenu } from '@/components/home/trainbench-menu';
import { HeroFeather } from '@/components/home/hero-feather';
import { asset, citation, site } from '@/lib/site';
import { versionMeta, LATEST_VERSION } from '@/lib/versions';
import news from '@/content/news.json';
import siteData from '@/content/site-data.json';

// Render README inline markup (links, code spans, bold) without showing the symbols.
function NewsText({ markdown }: { markdown: string }) {
  return markdown.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
    const code = part.match(/^`([^`]+)`$/);
    if (code) return <code key={i}>{code[1]}</code>;
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={i}>{bold[1]}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!link) return <span key={i}>{part}</span>;
    const href = /^https?:\/\//.test(link[2]) ? link[2]
      : link[2].startsWith('examples/') ? `${site.repos.swift}/tree/main/${link[2]}`
      : `https://modelscope.cn/models/${link[2]}`;
    return <a key={i} href={href} target="_blank" rel="noreferrer">{link[1]}</a>;
  });
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const zh = lang === 'zh';
  const n = zh ? news.zh : news.en;
  const docs = `/${lang}/docs/${LATEST_VERSION}/`;
  const features = [
    { kind: 'models', icon: Boxes, title: zh ? 'Day0 支持新模型' : 'Day-0 support for new models',
      body: zh ? `${siteData.modelCount} 个模型，覆盖语言，多模态，embedding 与 reranker 模型。`
        : `${siteData.modelCount} models for language, multimodal, embedding and reranker training.`,
      href: `${docs}get-started/models-and-datasets/`, tags: ['Qwen', 'DeepSeek', 'GLM', 'Gemma', 'Llama'] },
    { kind: 'methods', icon: Layers, title: zh ? '完善的训练方式' : 'Training methods',
      body: zh ? '预训练，SFT，偏好对齐，在线 RL 与蒸馏使用同一套命令与配置；支持 Agentic 训练与多种任务头。'
        : 'Pre-training, SFT, preference alignment, online RL and distillation share one CLI and config; Agentic training and multiple task heads included.',
      href: `${docs}get-started/quick-start/`, tags: ['PT', 'SFT', 'DPO', 'GRPO', 'GKD', 'Agentic'] },
    { kind: 'hardware', icon: Cpu, title: zh ? '多硬件环境支持' : 'Multiple hardware backends',
      body: zh ? '支持 NVIDIA GPU，昇腾 NPU 以及更多硬件平台，提供 Transformers 与 Megatron 等多种训练后端和多种并行方式。'
        : 'NVIDIA GPUs, Ascend NPUs and more hardware platforms, with Transformers and Megatron backends and several parallelism options.',
      href: `${docs}platforms/`, tags: ['CUDA', 'Ascend NPU', 'HF', 'Megatron'] },
    { kind: 'custom', icon: Terminal, title: zh ? '灵活定制的训练过程' : 'Customizable training',
      body: zh ? '命令行开箱即用，Config 与代码 API 可以组合使用；loss，reward，数据与模板均支持自定义，无需重写训练栈。'
        : 'The CLI works out of the box and composes with Config and code APIs; loss, reward, data and templates are customizable without rewriting the training stack.',
      href: `${docs}interfaces/plugins/`, tags: ['CLI', 'Config', 'Code API', 'Plugins'] },
    { kind: 'remote', icon: Network, title: zh ? '同命令远程训练' : 'Remote training with the same command',
      body: zh ? '通过 --mode remote 连接远程训练服务（twinkle-server），驱动逻辑留在本地，训练计算在远端集群执行，命令行与配置不变。'
        : 'Connect to a remote training service (twinkle-server) with --mode remote; the driver stays local while training runs on the remote cluster, with the same CLI and config.',
      href: `${docs}interfaces/server-client/`, tags: ['Ray', 'Remote', 'twinkle-server'] },
    { kind: 'tools', icon: Wrench, title: zh ? '全功能工具箱' : 'Complete toolchain',
      body: zh ? 'Benchmark评测，量化，推理与部署命令，配合可组合的 twinkle 组件，覆盖从实验到应用的完整流程。'
        : 'Benchmark evaluation, quantization, inference and deployment commands, with composable twinkle components covering the full workflow.',
      href: `${docs}interfaces/cli/`, tags: ['EvalScope', 'vLLM', 'SGLang', 'Quantization'] },
  ];
  const [lead, ...rest] = features;

  return (
    <div id="nd-page" tabIndex={-1} className="swift-home">
      <section className="swift-hero" aria-labelledby="hero-heading">
        <HeroFeather light={`url(${asset('/images/hero-feather.light.webp')})`} dark={`url(${asset('/images/hero-feather.dark.webp')})`} />
        <div className="swift-aurora" aria-hidden="true"><i /><i /><i /></div>
        <div className="swift-hero-content swift-container">
          <h1 id="hero-heading" className="swift-hero-title">
            {zh ? <>欢迎使用 <span className="swift-keep">MS-SWIFT</span> 5</> : <>Meet <span className="swift-keep">MS-SWIFT</span> 5</>}
          </h1>
          <p className="swift-hero-description">
            {zh ? 'Day0 支持的一站式大模型训练框架，全量训练工具开箱即用。' : 'An all-in-one large-model training framework with day-0 support and a complete training toolchain out of the box.'}
          </p>
          <div className="swift-hero-actions">
            <Link href={`${docs}get-started/quick-start/`} className="swift-button swift-button-primary">
              {zh ? '快速开始' : 'Quick start'}<ArrowRight size={17} />
            </Link>
            <TrainBenchMenu zh={zh} />
            <a href={site.repos.swift} className="swift-hero-github" target="_blank" rel="noreferrer"><Github size={17} /> GitHub <ArrowRight size={14} /></a>
          </div>
          <InstallPanel zh={zh} />
          <div className="swift-hero-footnote">
            {zh ? '开源' : 'Open source'} · CLI · Code API · WebUI · {zh ? '基于' : 'Built on'}
            {' '}<a href={site.repos.twinkle} target="_blank" rel="noreferrer">twinkle</a> · {versionMeta[0].label}
          </div>
        </div>
      </section>

      <section className="swift-ecosystem swift-container" aria-label={zh ? '支持的模型生态' : 'Model ecosystem'}>
        <p>{zh ? 'Day0 支持的模型（部分）' : 'A sample of day-0 supported models'}</p>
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
        <div className="swift-section-heading">
          <h2 id="features-heading">{zh ? '能力概览' : 'Capabilities'}</h2>
          <p>{zh ? 'MS-SWIFT 负责模型与数据适配，配置与算法 recipe；twinkle 提供训练循环，采样，Ray 执行与 twinkle-server 组件。'
            : 'MS-SWIFT handles model and data adaptation, config and training recipes; twinkle provides the training loop, sampling, Ray execution and twinkle-server components.'}</p>
        </div>
        {/* One lead capability carries a visual; the rest are hairline rows, so nothing competes for the same weight. */}
        <article className="swift-capability-lead">
          <div className="swift-capability-copy">
            <h3>{lead.title}</h3>
            <p>{lead.body}</p>
            <div className="swift-capability-tags">{lead.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
            <Link href={lead.href} className="swift-capability-link">{zh ? '查看文档' : 'Documentation'}<ArrowRight size={16} /><span className="sr-only"> — {lead.title}</span></Link>
          </div>
          <div className="swift-model-orbit" aria-hidden="true">
            <div className="swift-orbit-ring" /><div className="swift-orbit-ring swift-orbit-ring-inner" />
            <div className="swift-orbit-core"><Boxes size={26} /></div>
            {['Qwen', 'DeepSeek', 'GLM', 'Llama', 'Gemma', 'BGE / GTE'].map((label, i) => (
              <span key={label} className={`swift-orbit-label orbit-${i}`}>{label}</span>
            ))}
          </div>
        </article>
        <ul className="swift-capability-list">
          {rest.map((feature) => (
            <li key={feature.kind}>
              <h3><feature.icon size={16} aria-hidden="true" />{feature.title}</h3>
              <div>
                <p>{feature.body}</p>
                <div className="swift-capability-tags">{feature.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
              </div>
              <Link href={feature.href} className="swift-capability-link">{zh ? '查看文档' : 'Documentation'}<ArrowRight size={15} /><span className="sr-only"> — {feature.title}</span></Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="swift-workbench swift-container" aria-labelledby="workbench-heading">
        <div className="swift-workbench-card">
          <div className="swift-workbench-copy">
            <h2 id="workbench-heading">{zh ? 'TrainBench 可视化工作台' : 'TrainBench visual workbench'}</h2>
            <p>{zh ? 'TrainBench 以网页界面管理训练任务，支持拖拽画布编排工作流，并通过 AutoResearch 自动开展实验。'
              : 'TrainBench manages training jobs from a web UI, composes workflows on a drag-and-drop canvas and runs experiments automatically with AutoResearch.'}</p>
            <div className="swift-workbench-tags"><span>Training</span><span>Workflow</span><span>AutoResearch</span></div>
            <Link href={`/${lang}/webui/quick-start/`} className="swift-button swift-button-primary">{zh ? 'TrainBench 文档' : 'TrainBench docs'}<ArrowRight size={16} /></Link>
          </div>
          <div className="swift-workbench-preview">
            <div className="swift-window-bar"><span className="swift-terminal-dots" aria-hidden="true"><i /><i /><i /></span><span>TrainBench</span><span className="swift-window-tag">WORKBENCH</span></div>
            <img src={asset(zh ? '/images/web-ui.jpg' : '/images/web-ui-en.jpg')} alt={zh ? 'MS-SWIFT WebUI 界面' : 'MS-SWIFT WebUI interface'} width={1523} height={991} loading="lazy" />
          </div>
        </div>
      </section>

      <section className="swift-workbench swift-container" aria-labelledby="async-rl-heading">
        <div className="swift-workbench-card swift-async-card">
          <div className="swift-workbench-preview">
            <div className="swift-window-bar"><span className="swift-terminal-dots" aria-hidden="true"><i /><i /><i /></span><span>Agentic RL</span><span className="swift-window-tag">ASYNC DATAFLOW</span></div>
            <img src={asset(zh ? siteData.agenticFlowImage : siteData.agenticFlowImageEn)}
              alt={zh ? '异步 RL 数据流：多样本并发、就绪队列与训推重叠，标注 driver、actor 和远端训练服务' : 'Asynchronous RL dataflow: concurrent samples, a ready queue and overlapping sampling and training, with driver, actor and remote-service labels'}
              width={1440} height={900} loading="lazy" decoding="async" />
          </div>
          <div className="swift-workbench-copy">
            <h2 id="async-rl-heading">{zh ? '效率优先的异步 RL 设计' : 'Efficiency-first asynchronous RL'}</h2>
            <p>{zh ? 'StreamingDriver 按样本独立调度，完成评分的组进入就绪队列，采样与上一批训练重叠。通过有界窗口与策略版本约束控制数据新鲜度，减少等待；同一套组件支持 Ray 与远端训练服务。'
              : 'StreamingDriver schedules samples independently, queues fully scored groups and overlaps sampling with training on the previous batch. A bounded window and policy-version limits control data freshness and reduce waiting; the same components run on Ray or a remote training service.'}</p>
            <div className="swift-workbench-tags"><span>StreamingDriver</span><span>Agentic</span><span>{zh ? 'Ray / 远端训练服务' : 'Ray / Remote training service'}</span></div>
            <Link href={`${docs}algorithms/agentic/`} className="swift-button swift-button-primary">{zh ? '查看异步 RL 设计' : 'Explore asynchronous RL'}<ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      {/* Architecture diagram from the server-client docs; the whole card links there. */}
      <section className="swift-workbench swift-container" aria-labelledby="infra-heading">
        <Link href={`${docs}interfaces/server-client/`} className="swift-workbench-card swift-infra-card">
          <div className="swift-workbench-copy">
            <h2 id="infra-heading">{zh ? '线性扩展的训练服务基础设施' : 'Training infrastructure that scales linearly'}</h2>
            <p>{zh
              ? 'twinkle-server 在 Ray Serve 上托管基础权重、优化器状态与采样引擎，计算应用按需增加副本即可线性扩展；客户端在本地 CPU 运行数据准备与训练循环，经 HTTP 发指令，多个用户共享同一基础模型、各自训练自己的 LoRA adapter。'
              : 'twinkle-server hosts base weights, optimizer state and sampling engines on Ray Serve, and compute apps scale by adding replicas. Clients run data preparation and the training loop on local CPUs and send commands over HTTP; many users share one base model while training their own LoRA adapters.'}</p>
            <div className="swift-workbench-tags"><span>Ray Serve</span><span>Gateway</span><span>{zh ? '多 LoRA' : 'Multi-LoRA'}</span></div>
            <span className="swift-button swift-button-primary">{zh ? '查看 server-client 文档' : 'Server-client docs'}<ArrowRight size={16} /></span>
          </div>
          <div className="swift-workbench-preview">
            <img src={asset(zh ? siteData.serverArchImage : siteData.serverArchImageEn)}
              alt={zh ? 'twinkle-server 远程训练的服务端架构：客户端经 gateway 访问 Ray Serve 上的 model、sampler 与 processor 应用' : 'twinkle-server architecture: clients reach the model, sampler and processor apps on Ray Serve through a gateway'}
              width={1280} height={820} loading="lazy" decoding="async" />
          </div>
        </Link>
      </section>

      <section className="swift-performance swift-container" aria-labelledby="performance-heading">
        <div className="swift-performance-card">
          <span className="swift-performance-icon"><GitBranch size={22} /></span>
          <div>
            <h2 id="performance-heading">{zh ? '可靠性与性能测试' : 'Reliability and performance'}</h2>
            <p>{zh ? 'GRPO 吞吐、122B MoE 多机训练，以及与 v4 的训练结果对照，均为已完成的实测结果。' : 'GRPO throughput, multi-node 122B MoE training, and training-result comparisons with v4, all from completed runs.'}</p>
          </div>
          <Link href={`${docs}get-started/performance/`} className="swift-button swift-button-outline">{zh ? '查看结果' : 'Results'}<ArrowRight size={16} /></Link>
        </div>
      </section>

      <section className="swift-community swift-container" aria-labelledby="community-heading">
        <div className="swift-section-heading">
          <h2 id="community-heading">{zh ? '社区与引用' : 'Community and citation'}</h2>
          <p>{zh ? '通过 GitHub 交流问题与训练方法；Discord 与微信群入口在页面右上角。在研究中使用 MS-SWIFT 时请引用下方论文。' : 'Discuss issues and training methods on GitHub; the Discord and WeChat entries sit in the top-right corner. Cite the paper below when using MS-SWIFT in research.'}</p>
          <div className="swift-community-links">
            <a href={site.repos.swift} target="_blank" rel="noreferrer"><Github size={17} />MS-SWIFT<ArrowRight size={14} /></a>
            <a href={site.repos.twinkle} target="_blank" rel="noreferrer"><Boxes size={17} />Twinkle<ArrowRight size={14} /></a>
          </div>
        </div>
        <div className="swift-citation">
          <div><BookOpen size={18} /><span>{zh ? '引用 MS-SWIFT' : 'Cite MS-SWIFT'}</span><CopyButton text={citation} label={zh ? '复制 BibTeX' : 'Copy BibTeX'} /></div>
          <details><summary>{zh ? '查看引用信息' : 'View citation'}</summary><pre><code>{citation}</code></pre></details>
        </div>
      </section>
      <footer className="swift-footer swift-container"><span>MS-SWIFT <span className="swift-footer-cross">×</span> TWINKLE</span><p>{zh ? '开源、可组合的大模型训练体系。' : 'Open-source, composable large-model training.'}</p><span>ModelScope</span></footer>
    </div>
  );
}
