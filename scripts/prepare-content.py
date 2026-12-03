#!/usr/bin/env python3
"""Prepare static site content from locked source repositories.

Outputs (all regenerated on every run, never hand-edited):
  content/docs/5.0.0.dev/**   docs section (from ms-swift docs/v5/source_{zh,en})
  content/{blog,webui,services}/**  the other site sections, same source tree
  content/components/**       twinkle component reference (twinkle docs/source_{zh,en}/Components), version-less
  content/catalog.json       model / dataset registry parsed from the models page
  content/cli-params.json    parameter entries parsed from the cli page
  content/scaffolds.json     command / variant / template entries parsed from the scaffolds page
  content/news.json           first News item of each README
  content/site-data.json      model registry / listed-model counts + source commits
  content/perf.json           validated perf snapshot or {status: pending}
                                  (script-made images under docs/v5/assets and asset/
                                  hero-feather.*.webp come from ms-swift scripts/utils, run by hand)
  public/images/**            community/brand assets from ms-swift asset/

Every published page lives in ms-swift docs/v5; content-sources.json lists the
pages of each section. Source pages stay plain markdown (tables, lists) so IDE
previews and GitHub render them; the long reference lists are converted here into
components that read the generated JSON and offer search.

Source baselines are locked in content-sources.json. Local dev reads sibling
checkouts (override with SWIFT_REPO_DIR / TWINKLE_REPO_DIR / REGRESSION_DIR);
CI checks out the locked commits into .sources/ first. A HEAD mismatch is an
error unless ALLOW_DIRTY_SOURCES=1 (local iteration only).
"""

import os
import posixpath
import re
import shutil
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from urllib.parse import unquote

import json

WEB_ROOT = Path(__file__).resolve().parent.parent
VERSION = "5.0.0.dev"
DOCS_OUT = WEB_ROOT / "content" / "docs" / VERSION
ALLOW_DIRTY = os.environ.get("ALLOW_DIRTY_SOURCES") == "1"


def fail(msg):
    print(f"[prepare-content] ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def git_head(repo: Path) -> str:
    return subprocess.run(
        ["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True, check=True
    ).stdout.strip()


def source_dirty(repo, name):
    paths = {
        "swift": ["docs/v5", "asset", "swift/dev/model/loader", "README.md", "README_CN.md"],
        "twinkle": ["docs"],
        "regression": ["perf_bench_20261124", "PERF_BENCH_20261124.md"],
    }[name]
    return bool(subprocess.run(
        ["git", "-C", str(repo), "status", "--porcelain", "--untracked-files=all", "--", *paths],
        capture_output=True, text=True, check=True,
    ).stdout.strip())


def resolve_sources():
    manifest = json.loads((WEB_ROOT / "content-sources.json").read_text())
    roots = {}
    for name, spec in manifest["sources"].items():
        env = {"swift": "SWIFT_REPO_DIR", "twinkle": "TWINKLE_REPO_DIR", "regression": "REGRESSION_DIR"}[name]
        # A source without a commit follows its branch head; `.sources/<name>` (a clone of that
        # branch, CI or local) wins over a sibling checkout that may sit on a feature branch.
        candidates = [os.environ.get(env), WEB_ROOT / ".sources" / name]
        if name == "swift":
            # ms-swift-space either sits inside the ms-swift checkout or next to it (sibling layout)
            candidates += [WEB_ROOT.parent, WEB_ROOT.parent / "ms-swift"]
        else:
            sibling = {"twinkle": "twinkle", "regression": "swift5-regression-exps"}[name]
            candidates += [WEB_ROOT.parent / sibling, WEB_ROOT.parent / name]
        marker = {"swift": "swift/version.py", "twinkle": "docs/source_en/index.rst", "regression": "BASELINE.md"}[name]
        root = next((Path(c) for c in candidates if c and Path(c).exists() and (Path(c) / marker).exists()), None)
        if root is None:
            fail(f'source repo "{name}" not found; set {env} or checkout into .sources/{name}')
        head = git_head(root)
        locked = spec.get("commit")
        if locked and head != locked and not ALLOW_DIRTY:
            fail(
                f"{name} HEAD {head[:9]} != locked {locked[:9]}; "
                f"update content-sources.json or set ALLOW_DIRTY_SOURCES=1"
            )
        dirty = source_dirty(root, name)
        if dirty and not ALLOW_DIRTY:
            fail(f"{name} has uncommitted content; ALLOW_DIRTY_SOURCES=1 is for local iteration only")
        roots[name] = root
        if not locked:
            label = f" ({spec['branch']} head, local working tree)" if dirty else f" ({spec['branch']} head)"
        else:
            label = " (local working tree)" if dirty or head != locked else " (locked baseline)"
        print(f"[prepare-content] {name}: {root} @ {head[:9]}{label}")
    return roots, manifest


# ---------------------------------------------------------------------------
# MDX conversion (markdown -> MDX-safe text)
# ---------------------------------------------------------------------------


def html_grid_to_markdown(text: str) -> str:
    """Convert the styled <div><table> component grids (twinkle Quick-Start)
    into markdown tables: each <td> holds <b>Name</b><sub>description</sub>."""

    def conv(m):
        block = m.group(0)
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", block, re.S)
        md_rows = []
        for row in rows:
            cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
            out_cells = []
            for cell in cells:
                name = re.search(r"<b>(.*?)</b>", cell, re.S)
                desc = re.search(r"<sub>(.*?)</sub>", cell, re.S)
                label = name.group(1).strip() if name else re.sub(r"<[^>]+>", "", cell).strip()
                d = desc.group(1).strip() if desc else ""
                out_cells.append(f"**{label}**" + (f" — {d}" if d else ""))
            if out_cells:
                md_rows.append("| " + " | ".join(out_cells) + " |")
        if not md_rows:
            return block
        header = md_rows[0]
        sep = "|" + "|".join(["---"] * len(re.findall(r"<td[^>]*>", rows[0]))) + "|"
        return "\n" + header + "\n" + sep + "\n" + "\n".join(md_rows[1:]) + "\n"

    return re.sub(r"<div[^>]*>\s*<table.*?</table>\s*</div>", conv, text, flags=re.S)


def mdx_escape(text: str, warnings: list, src: str) -> str:
    """Escape MDX expression/JSX triggers outside code fences and inline code."""
    text = html_grid_to_markdown(text)
    out, in_fence = [], False
    for line in text.splitlines(keepends=True):
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
            out.append(line)
            continue
        if in_fence:
            out.append(line)
            continue
        # Split off inline code spans; escape only the prose parts.
        parts = re.split(r"(`[^`\n]*`)", line)
        for i, part in enumerate(parts):
            if part.startswith("`"):
                continue
            # autolinks <https://...> -> plain URL
            part = re.sub(r"<(https?://[^>]+)>", r"\1", part)
            # known harmless HTML -> markdown equivalents
            part = re.sub(r'<img\s+[^>]*src="([^"]+)"[^>]*/?>', r"![](\1)", part)
            part = re.sub(r"<b>(.*?)</b>", r"**\1**", part)
            part = re.sub(r"<sub>(.*?)</sub>", r"\1", part)
            part = re.sub(r"</?p[^>]*>", "", part)
            part = re.sub(r"<br\s*/?>", "  \n", part)
            # <image>/<video>/<audio> are literal media placeholders in the
            # twinkle data-format docs; escaping them to display as text is intended.
            probe = re.sub(r"</?(image|video|audio)>", "", part)
            if re.search(r"<[a-zA-Z/]", probe):
                warnings.append(f"{src}: unhandled HTML, escaped as text: {part.strip()[:80]}")
            part = part.replace("{", "\\{").replace("}", "\\}")
            part = part.replace("<", "\\<").replace(">", "\\>")
            parts[i] = part
        out.append("".join(parts))
    return "".join(out)


def split_frontmatter(body: str):
    title, desc = "", ""
    lines = body.splitlines()
    for i, line in enumerate(lines):
        m = re.match(r"^#\s+(.+)", line)
        if m:
            title = m.group(1).strip()
            rest = lines[i + 1 :]
            body = "\n".join(rest).lstrip("\n")
            break
    for line in body.splitlines():
        s = line.strip()
        if s and not s.startswith(("#", "```", "!", "|", "-", ">")):
            desc = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", s)[:160]
            break
    return title, desc, body


def yaml_str(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


# ---------------------------------------------------------------------------
# Publishing docs/v5 pages into the site sections
# ---------------------------------------------------------------------------

# section -> (folder under docs/v5/source_<lang>, output directory). The docs
# section is the whole tree minus the section folders; the others are folders.
SECTIONS = {
    "docs": ("", WEB_ROOT / "content" / "docs" / VERSION),
    "blog": ("blog", WEB_ROOT / "content" / "blog"),
    "webui": ("webui", WEB_ROOT / "content" / "webui"),
    "services": ("services", WEB_ROOT / "content" / "services"),
}
# (lang, source folder, output suffix); zh is required, en is skipped if absent.
LANGS = (("zh", "source_zh", ".zh"), ("en", "source_en", ""))
DIAGRAM_RE = re.compile(r'''!\[([^\]]*)\]\((?:\.\./)+assets/([^/)"\s]+)\)''')
VIDEO_RE = re.compile(r"<(/?)video\b[^>]*>")
VIDEO_ASSET_RE = re.compile(r'''\b(src|poster)\s*=\s*(["'])(?:\.\./)+assets/([^/"'\s]+)\2''')
SITE_LINK_RE = re.compile(r"(?<!!)\[([^\]]*)\]\(([^)\s]+)\)")


class Publisher:
    """Copies published docs/v5 pages into the site and rewrites links between sections."""

    def __init__(self, swift: Path, commit: str, release: dict):
        self.swift, self.commit = swift, commit
        self.release = release
        self.catalog = None
        self.cli_params = {"zh": [], "en": []}
        self.scaffolds = None
        self.perf_pages = {}
        self.counts = {}

    def source(self, lang: str, rel: str) -> Path:
        return self.swift / "docs/v5" / dict((l, f) for l, f, _ in LANGS)[lang] / rel

    def url(self, section: str, page: str, lang: str) -> str:
        body = "" if page == "index" else page + "/"
        prefix = f"docs/{VERSION}/" if section == "docs" else f"{section}/"
        return f"/{lang}/{prefix}{body}"

    def map_link(self, target: str, section: str, page: str, lang: str) -> str:
        """Resolve a relative markdown target; same-section targets stay relative."""
        if re.match(r"^[a-z][a-z0-9+.-]*:", target) or target.startswith(("#", "/")):
            return target
        path, _, anchor = target.partition("#")
        path = re.sub(r"\.mdx?$", "", path)
        folder = SECTIONS[section][0]
        page_dir = posixpath.dirname(page) if folder == "" else ""
        rel = posixpath.normpath(posixpath.join(page_dir, path))
        target_section = section if not rel.startswith("..") else "docs"
        target_page = rel if target_section == section else rel[3:]
        suffix = f"#{anchor}" if anchor else ""
        unpublished = f"https://github.com/modelscope/ms-swift/blob/{self.commit}/"
        if target_section == section:
            # Same section: fumadocs resolves the published .mdx link at render time.
            return target if (section, target_page) in self.published else unpublished + (
                self.source(lang, self.rel(section, target_page)).relative_to(self.swift).as_posix() + suffix)
        published = (target_section, target_page) in self.published and self.source(
            lang, self.rel(target_section, target_page)).is_file()
        if published:
            return self.url(target_section, target_page, lang) + suffix
        # Unpublished or untranslated target: point at the source file on GitHub.
        return unpublished + self.source(lang, self.rel(target_section, target_page)).relative_to(self.swift).as_posix() + suffix

    def rel(self, section: str, page: str) -> str:
        folder = SECTIONS[section][0]
        return f"{folder}/{page}.mdx" if folder else f"{page}.mdx"

    def rewrite_links(self, text: str, section: str, page: str, lang: str) -> str:
        return SITE_LINK_RE.sub(
            lambda m: f"[{m.group(1)}]({self.map_link(m.group(2), section, page, lang)})", text
        )

    def publish_page(self, section: str, page: str):
        folder, out_dir = SECTIONS[section]
        written = []
        for lang, _, suffix in LANGS:
            src = self.source(lang, self.rel(section, page))
            if not src.is_file():
                if lang == "zh":
                    fail(f"release page missing: {src}")
                continue
            text = src.read_text()
            # Source pages use standard markdown image syntax with a path relative to the mdx
            # file, so IDE markdown previews render them. The site serves the same files from
            # public/images/v5 (copy_assets); rewrite to the site component here. Every diagram
            # URL carries a content fingerprint so an updated svg/gif busts the browser cache.
            text = DIAGRAM_RE.sub(
                lambda m: (
                    f'<ArchitectureDiagram src="/images/v5/{m.group(2)}'
                    f'?v={fingerprint(self.swift, m.group(2))}" alt="{m.group(1)}" />'
                ), text
            )
            # 视频与封面复用图片资源的发布目录和内容指纹。
            text = VIDEO_RE.sub(
                lambda video: VIDEO_ASSET_RE.sub(
                    lambda attr: (
                        f'{attr.group(1)}={attr.group(2)}/images/v5/{attr.group(3)}'
                        f'?v={fingerprint(self.swift, attr.group(3))}{attr.group(2)}'
                    ), video.group(0).replace(
                        f'<{video.group(1)}video', f'<{video.group(1)}DocumentationVideo', 1
                    )
                ), text
            )
            text = self.rewrite_links(text, section, page, lang)
            if (section, page) == ("docs", "get-started/models-and-datasets"):
                text = self.transform_catalog(text, lang)
            if (section, page) == ("docs", "get-started/scaffolds"):
                text = self.transform_scaffolds(text)
            if (section, page) == ("docs", "interfaces/cli"):
                text = self.transform_cli(text, lang, section, page)
            if (section, page) == ("docs", "get-started/performance"):
                text = self.transform_perf_page(text, lang)
            if "editUrl:" not in text:
                url = f"https://github.com/modelscope/ms-swift/blob/{self.commit}/{src.relative_to(self.swift)}"
                text = re.sub(r"^---\n", f"---\neditUrl: {url}\n", text, count=1)
            dest = out_dir / (page + suffix + ".mdx")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(text)
            written.append(dest)
        return written

    def publish_meta(self, section: str, folder: str):
        """Folder navigation order; each language gets its own meta.<lang>.json (en as the default)."""
        rel = f"{folder}/meta.json" if folder else "meta.json"
        written = False
        for lang, _, suffix in LANGS:
            src = self.source(lang, f"{SECTIONS[section][0]}/{rel}" if SECTIONS[section][0] else rel)
            if not src.is_file():
                # The root meta.json is shared (authored once under source_en); folders need both.
                if lang == "zh" and folder:
                    fail(f"meta.json missing: {src}")
                continue
            # fumadocs i18n convention: meta.json is the default locale, meta.<lang>.json overrides it.
            out = SECTIONS[section][1] / rel.replace(".json", f"{suffix}.json")
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, out)
            written = True
        return written

    def run(self):
        self.published = {(s, p) for s in SECTIONS for p in self.release[s]}
        # Clean previous output; every section is regenerated from docs/v5.
        shutil.rmtree(DOCS_OUT, ignore_errors=True)
        DOCS_OUT.mkdir(parents=True)
        for section in ("webui", "services", "blog"):
            shutil.rmtree(SECTIONS[section][1], ignore_errors=True)
        for section, pages in self.release.items():
            if section in ("version", "twinkle"):
                continue
            written = [p for page in pages for p in self.publish_page(section, page)]
            folders = sorted({posixpath.dirname(page) for page in pages})
            if section == "docs" and "" not in folders:
                # The root meta orders the top-level folders even when no root page is released.
                folders.append("")
            missing_meta = [f for f in folders if not self.publish_meta(section, f)]
            self.counts[section] = len(written)
            print(f"[prepare-content] {section}: {len(written)} files" + (
                f" (meta.json missing for {', '.join(missing_meta)})" if missing_meta else ""))
        (WEB_ROOT / "content" / "catalog.json").write_text(json.dumps(self.catalog, ensure_ascii=False))
        cli = {lang: groups for lang, groups in self.cli_params.items() if groups}
        (WEB_ROOT / "content" / "cli-params.json").write_text(json.dumps(cli, ensure_ascii=False))
        if self.scaffolds is not None:
            (WEB_ROOT / "content" / "scaffolds.json").write_text(json.dumps(self.scaffolds, ensure_ascii=False))
            print(f"[prepare-content] scaffolds: {len(self.scaffolds)} commands")
        if self.perf_pages:
            (WEB_ROOT / "content" / "perf-page.json").write_text(json.dumps(self.perf_pages, ensure_ascii=False))
            for lang, perf in self.perf_pages.items():
                print(f"[prepare-content] perf page charts ({lang}): {len(perf['speed'])} speed rows, "
                      f"{len(perf['deviation'])} deviation pairs, reward {'yes' if perf['reward'] else 'no'}, "
                      f"grpo {len(perf['grpo'] or [])} arms, async {'yes' if perf['async'] else 'no'}")
        total = sum(len(g["items"]) for g in cli.get("zh", []))
        print(f"[prepare-content] catalog: {len(self.catalog['models'])} models, "
              f"{len(self.catalog['datasets'])} datasets; cli params (zh): {len(cli.get('zh', []))} groups, {total} items")

    # -- models / datasets page -------------------------------------------------

    AUTO_BLOCK = r"\{\/\* BEGIN AUTO-GENERATED: %s \*\/\}(.*?)\{\/\* END AUTO-GENERATED: %s \*\/\}"
    CELL_LINK = re.compile(r"\[([^\]]*)\]\(([^)]+)\)")

    def transform_catalog(self, text: str, lang: str) -> str:
        if self.catalog is None:
            self.catalog = {"models": self.parse_table("models"), "datasets": self.parse_table("datasets")}
        for kind, tag in (("models", "ModelCatalog"), ("datasets", "DatasetCatalog")):
            m = re.search(self.AUTO_BLOCK % (kind, kind), text, re.S)
            if not m:
                fail(f"AUTO-GENERATED block missing: {kind}")
            lines = m.group(1).split("\n")
            first = next(i for i, l in enumerate(lines) if l.startswith("#### " if kind == "models" else "|"))
            last = max(i for i, l in enumerate(lines) if l.startswith("|"))
            lines[first : last + 1] = [f"<{tag} />"]
            text = text[: m.start(1)] + "\n".join(lines) + text[m.end(1) :]
        # The two catalogs are one tabbed surface, placed where the dataset list used to sit (after
        # both prose sections): the model list is the first tab, the dataset list the second. The
        # legends stay inside their own tab; the AUTO-GENERATED markers go with the blocks.
        models_label, datasets_label = ("模型", "数据集") if lang == "zh" else ("Models", "Datasets")
        blocks = {kind: re.search(self.AUTO_BLOCK % (kind, kind), text, re.S) for kind in ("models", "datasets")}
        models = blocks["models"].group(1).strip("\n")
        datasets = blocks["datasets"].group(1).strip("\n")
        text = text[: blocks["models"].start()] + text[blocks["models"].end() :]
        m = re.search(self.AUTO_BLOCK % ("datasets", "datasets"), text, re.S)
        tabs = (
            '<Tabs defaultValue="models" className="swift-catalog-tabs">\n\n'
            f'<TabsList>\n<TabsTrigger value="models">{models_label}</TabsTrigger>\n'
            f'<TabsTrigger value="datasets">{datasets_label}</TabsTrigger>\n</TabsList>\n\n'
            f'<Tab value="models">\n\n{models}\n\n</Tab>\n\n'
            f'<Tab value="datasets">\n\n{datasets}\n\n</Tab>\n\n'
            '</Tabs>\n'
        )
        return text[: m.start()] + tabs + text[m.end() :]

    def parse_table(self, kind: str):
        src = self.source("zh", self.rel("docs", "get-started/models-and-datasets"))
        m = re.search(self.AUTO_BLOCK % (kind, kind), src.read_text(), re.S)
        rows, group = [], "llm"
        columns = None
        for line in m.group(1).splitlines():
            if line.startswith("#### ") and re.search(r"多模态|Multimodal", line):
                group = "multimodal"
            # Header and separator rows have no identifier in the first cell.
            parts = line.split("|")
            if len(parts) < 3 or not re.search(r"[\w.]", parts[1]) or parts[1].strip().endswith(" ID"):
                if len(parts) > 1 and parts[1].strip() == ("Model ID" if kind == "models" else "Dataset ID"):
                    # Column names come from the header so a inserted column cannot shift the fields.
                    columns = {c.strip(): i for i, c in enumerate(line.strip()[1:-1].split("|"))}
                continue
            cells = [c.strip().replace("<br/>", ", ") for c in line.strip()[1:-1].split("|")]

            def cell(name):
                if columns is None:
                    fail(f"{kind} table header not found")
                return cells[columns[name]]

            def linked(name):
                value = cell(name)
                link = self.CELL_LINK.search(value)
                return (link.group(1), link.group(2)) if link else (value, None)

            def tag_list(name):
                value = cell(name)
                return [] if value == "-" else [t.strip() for t in value.split(",")]

            if kind == "models":
                entry_id, entry_url = linked("Model ID")
                entry = {"id": entry_id, "ms": entry_url}
                entry.update(
                    type=cell("Model Type"), template=cell("Default Template"),
                    task_type=cell("Task Type"),
                    # A bare encoder backbone lists several heads (`seq_cls / embedding`).
                    task_types=[t.strip() for t in cell("Task Type").split("/")],
                    requires=[] if cell("Requires") == "-" else re.findall(r"`([^`]+)`", cell("Requires")),
                    megatron="2714" in cell("Support Megatron"),
                    tags=tag_list("Tags"),
                    hf=linked("HF Model ID")[1], group=group,
                )
            else:
                entry_id, entry_url = linked("Dataset ID")
                entry = {"id": entry_id, "ms": entry_url}
                entry.update(subset=cell("Subset Name"), size=cell("Dataset Size"), tokens=cell("Statistic (token)"),
                             tags=tag_list("Tags"),
                             hf=linked("HF Dataset ID")[1])
            rows.append(entry)
        return rows

    # -- scaffolds page ----------------------------------------------------------

    BOARD_BEGIN = "{/* BEGIN SCAFFOLD BOARD */}"
    BOARD_END = "{/* END SCAFFOLD BOARD */}"
    # One ```bash template and one ```python template per row, under the same ``#### <command> <variant>`` heading.
    TEMPLATE_RE = re.compile(r"^#### ([^\n]+)\n\n```bash\n(.*?)```\n\n```python\n(.*?)```", re.S | re.M)

    def transform_scaffolds(self, text: str) -> str:
        """Replace the scaffold table + templates with the command board, keeping their data in JSON.

        The source page stays plain markdown for GitHub: one table row per (command, variant) with the
        allowed task types, the dataset tags, the default dataset and the remote flag, followed by one
        CLI template and one code-style template per row (the examples/v5 component script: Config
        objects, the recipe assembly, the exposed training loop; recipe-call form where no script exists).
        """
        begin, end = text.find(self.BOARD_BEGIN), text.find(self.BOARD_END)
        if begin < 0 or end < 0:
            fail("scaffold board markers missing")
        block = text[begin + len(self.BOARD_BEGIN) : end]
        templates = {m.group(1).strip(): (m.group(2).rstrip("\n"), m.group(3).rstrip("\n")) for m in self.TEMPLATE_RE.finditer(block)}
        entries = []
        for line in block.splitlines():
            if not line.startswith("|"):
                continue
            cells = [c.strip() for c in line.strip()[1:-1].split("|")]
            if len(cells) != 8 or cells[0] in ("功能", "Feature", "---"):
                continue
            label, command, variant, tasks, tags, default_dataset, remote, example = cells
            command = command.strip("`")
            variant = None if variant == "—" else variant.strip("`")
            key = f"{command} {variant}" if variant else command
            if key not in templates:
                fail(f"scaffold template missing for: {key}")
            cli, code = templates[key]
            link = self.CELL_LINK.search(example)
            entries.append({
                "id": re.sub(r"[^a-z0-9]+", "-", key.lower()).strip("-"),
                "label": label, "command": command, "variant": variant,
                "task_types": re.findall(r"`([^`]+)`", tasks),
                "dataset_tags": re.findall(r"`([^`]+)`", tags),
                "default_dataset": None if default_dataset in ("", "—") else default_dataset.strip("`"),
                # ✓ marks a command that takes --mode remote (twinkle-server holds the model).
                "remote": "✓" in remote,
                "has_model": "<model>" in cli or "<model>" in code, "has_dataset": "<dataset>" in cli or "<dataset>" in code,
                "example": {"label": link.group(1) if link else example, "href": link.group(2) if link else None},
                "template": cli,
                "template_py": code,
            })
        if not entries:
            fail("scaffold table has no rows")
        self.scaffolds = entries
        return text[: begin + len(self.BOARD_BEGIN)] + "\n<CommandBoard />\n" + text[end:]

    # -- performance page --------------------------------------------------------

    def transform_perf_page(self, text: str, lang: str):
        """Put a chart component before each data table: charts lead, tables stay as detail.

        Data is kept per language so the en pass no longer overwrites the zh chart labels.
        """
        lines = text.split("\n")
        speed, deviation, reward, grpo, async_idle = [], [], None, [], None

        def cells(line):
            return [c.strip().replace("**", "") for c in line.strip()[1:-1].split("|")]

        def number(value):
            m = re.match(r"\s*(?:约\s*|[Aa]bout\s*|~\s*)?([0-9]+(?:\.[0-9]+)?)", value)
            return float(m.group(1)) if m else None

        def table_after(pred):
            for i, line in enumerate(lines):
                if line.startswith("|") and pred(line):
                    j = i
                    while j < len(lines) and lines[j].startswith("|"):
                        j += 1
                    return i, j
            return None

        def insert(pos, tag):
            lines[pos:pos] = ["", f"<{tag} />", ""]

        block = table_after(lambda l: l.startswith(("| 任务 | v4 |", "| Task | v4 |")))
        if block:
            rows = [cells(l) for l in lines[block[0] + 2 : block[1]]]
            speed = [{"task": r[0], "v4": number(r[1]), "ray": number(r[2]), "remote": number(r[3])} for r in rows]
            insert(block[0], "SpeedChart")
        block = table_after(lambda l: l.startswith(("| 模型 | 对比 |", "| Model | Comparison |")))
        if block:
            rows = [cells(l) for l in lines[block[0] + 2 : block[1]]]
            deviation = [{"model": r[0], "pair": r[1], "median": number(r[2]), "max": number(r[3]), "endpoint": number(r[4])} for r in rows]
            insert(block[0], "DeviationChart")
        block = table_after(lambda l: l.startswith(("| 形态 | 稳态步时", "| Mode | Steady step time")))
        if block:
            for line in lines[block[0] + 2 : block[1]]:
                r = cells(line)
                m = re.match(r"([0-9]+(?:\.[0-9]+)?)(?:\s*±\s*([0-9]+(?:\.[0-9]+)?))?", r[1])
                if m is None:
                    fail(f"invalid GRPO step time: {r[1]}")
                grpo.append({"mode": r[0], "seconds": float(m.group(1)),
                             "std": float(m.group(2)) if m.group(2) else None,
                             "tokens": number(r[2]), "length": number(r[3]),
                             "accuracy": number(r[4]) if len(r) > 4 else None})
            insert(block[0], "GrpoSpeedChart")
        block = table_after(lambda l: l.startswith(("| 指标 | v5 同步 |", "| Metric | v5 sync |")))
        if block:
            r = cells(lines[block[0] + 2])
            async_idle = {"sync": number(r[1]), "async": number(r[2])}
            insert(block[0], "AsyncOverlapChart")
        block = table_after(lambda l: l.startswith("| steps |"))
        if block:
            labels = cells(lines[block[0]])[1:]
            values = cells(lines[block[0] + 2])[1:]
            reward = [{"label": a, "value": float(b)} for a, b in zip(labels, values)]
            insert(block[0], "RewardTrajectory")
        if speed:
            self.perf_pages[lang] = {"speed": speed, "deviation": deviation, "reward": reward,
                                     "grpo": grpo or None, "async": async_idle}
        return "\n".join(lines)

    # -- cli page ----------------------------------------------------------------

    ITEM_RE = re.compile(r"^- (🔥)?(`?)([A-Za-z0-9_][A-Za-z0-9_.\[\]/ ,\-`]*)\2[:：]\s+(.*)$")
    INLINE_RE = re.compile(r"`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)")
    DEFAULT_RE = {
        "zh": re.compile(r"(?:^|(?<=[。；，,;]))\s*默认为([^，。；]+)[。；]"),
        "en": re.compile(r"(?:^|(?<=[.,;:]))\s*[Dd]efaults?\s+(?:to\s+|is\s+)?([^,.;]+?)[.;]"),
    }

    def inline_tokens(self, text: str, map_link) -> list:
        """Markdown inline text -> flat token list (text / code / b / link)."""
        tokens, pos = [], 0
        for m in self.INLINE_RE.finditer(text):
            if m.start() > pos:
                tokens.append({"t": "text", "v": text[pos : m.start()]})
            if m.group(1) is not None:
                tokens.append({"t": "code", "v": m.group(1)})
            elif m.group(2) is not None:
                tokens.append({"t": "b", "v": m.group(2).replace("`", "")})
            else:
                tokens.append({"t": "link", "v": re.sub(r"[`*]", "", m.group(3)), "href": map_link(m.group(4))})
            pos = m.end()
        if pos < len(text):
            tokens.append({"t": "text", "v": text[pos:]})
        return tokens

    def parse_items(self, block: list, lang: str, map_link) -> list:
        items, default_re = [], self.DEFAULT_RE[lang]
        for line in block:
            if line.startswith("  - "):
                items[-1]["notes"].append(self.inline_tokens(line[4:].strip(), map_link))
                continue
            m = self.ITEM_RE.match(line)
            important = bool(m.group(1))
            name = m.group(3).replace("`", "").strip()
            desc = m.group(4).strip()
            v5 = bool(re.match(r"^\[v5\]\s*", desc))
            desc = re.sub(r"^\[v5\]\s*", "", desc)
            default, tokens = None, None
            dm = default_re.search(desc)
            if dm:
                default = self.inline_tokens(dm.group(1).strip(), map_link)
                head = re.sub(r"[，,;；\s]+$", "", desc[: dm.start()])
                tail = desc[dm.end() :].lstrip()
                if tail and lang == "en" and head and not head.endswith((".", "!", "?", ":")):
                    head += "."
                rest = head + (" " if tail and lang == "en" else "") + tail
                tokens = self.inline_tokens(rest, map_link) if rest else []
            else:
                tokens = self.inline_tokens(desc, map_link)
            items.append({"name": name, "important": important, "v5": v5,
                          "default": default, "tokens": tokens, "notes": []})
        return items

    def transform_cli(self, text: str, lang: str, section: str, page: str) -> str:
        map_link = lambda target: self.map_link(target, section, page, lang)  # noqa: E731
        lines = text.split("\n")
        out, groups, h2, h3 = [], [], "", ""
        first_heading = last_h2 = None
        i = 0
        while i < len(lines):
            line = lines[i]
            if line.startswith("## "):
                h2, h3, last_h2 = line[3:].strip(), "", len(out)
            elif line.startswith("### "):
                h3 = line[4:].strip()
            if self.ITEM_RE.match(line):
                block = []
                while i < len(lines):
                    nxt = lines[i]
                    if (self.ITEM_RE.match(nxt) and not nxt.startswith("  ")) or nxt.startswith("  - "):
                        block.append(nxt)
                    elif not nxt.strip() and i + 1 < len(lines) and (
                        self.ITEM_RE.match(lines[i + 1]) or lines[i + 1].startswith("  - ")
                    ):
                        block.append(nxt)
                    else:
                        break
                    i += 1
                group = {"id": f"g{len(groups)}", "title": h3 or h2, "subtitle": h2 if h3 else None,
                         "items": self.parse_items(block, lang, map_link)}
                groups.append(group)
                if first_heading is None:
                    first_heading = last_h2
                out.append(f'<CliParams group="{group["id"]}" />')
                continue
            out.append(line)
            i += 1
        if groups:
            # One provider around every parameter group; the search box sits before the first one.
            out.insert(first_heading, "<CliReference>\n\n<CliSearch />\n")
            last = max(i for i, l in enumerate(out) if l.startswith('<CliParams'))
            out.insert(last + 1, "</CliReference>")
        self.cli_params[lang].extend(groups)
        return "\n".join(out)


# ---------------------------------------------------------------------------
# twinkle docs: toctree-paired EN/ZH import with slug mapping
# ---------------------------------------------------------------------------

EN_ZH_DIR_MAP = {
    "Usage Guide": "使用指引",
    "Components": "组件",
    "Server and Client": "服务端和客户端",
    "Dataset": "数据集",
    "Data Format": "数据格式",
    "Data Loading": "数据加载",
    "Template": "模板",
    "Preprocessor and Filter": "预处理器和过滤器",
    "Task Processor": "任务处理器",
    "Model": "模型",
    "Sampler": "采样器",
    "Reward": "奖励",
    "Advantage": "优势",
    "Gym": "Gym",
    "Hub": "Hub",
    "Checkpoint Engine": "检查点引擎",
    "Metrics": "指标",
    "Loss": "损失",
    "Loss Scale": "损失缩放",
    "LRScheduler": "LRScheduler",
    "Optimizer": "优化器",
    "Profiling": "性能分析",
    "Patch": "补丁",
    "Plugin": "组件化",
    "Kernel": "内核",
    "Training Middleware": "训练中间件",
    "CLI": "CLI",
    "Notifier": "通知器",
    "Agentic Preprocessor": "Agentic预处理器",
    "Protocol": "协议",
    "Env": "环境",
    "Tool": "工具",
    "Rollout": "Rollout",
    "Harness": "Harness",
    "Verifier": "验证器",
    "Evaluator": "评测器",
    "Challenger": "Challenger",
    "Summarizer": "Summarizer",
    "Async RL": "异步RL",
    "Auto": "Auto",
    "TUI": "TUI",
}
ZH_EN_DIR_MAP = {v: k for k, v in EN_ZH_DIR_MAP.items()}


def slugify(name: str) -> str:
    s = unquote(name).lower().strip()
    s = re.sub(r"[_ ]+", "-", s)
    s = re.sub(r"[^a-z0-9\-.]", "", s)
    s = re.sub(r"-{2,}", "-", s)
    return s.strip("-")


def seg_slug(name: str) -> str:
    return slugify(ZH_EN_DIR_MAP.get(unquote(name), name))


def parse_toctrees(rst: Path):
    """Return [(caption, [entries])] for EVERY toctree block in the file."""
    if not rst.exists():
        return []
    lines = rst.read_text().splitlines()
    blocks, caption, entries, in_tree = [], "", [], False
    # 末尾空行复用块结束逻辑，确保没有尾随换行的文件也能输出最后一个块。
    for line in [*lines, ""]:
        if line.strip().startswith(".. toctree::"):
            if entries:
                blocks.append((caption, entries))
            caption, entries, in_tree = "", [], True
            continue
        if in_tree:
            m = re.match(r"\s+:caption:\s*(.+)", line)
            if m:
                caption = m.group(1).strip()
                continue
            if re.match(r"\s+:", line):
                continue
            if line.strip():
                entries.append(line.strip())
            elif entries:
                blocks.append((caption, entries))
                caption, entries, in_tree = "", [], False
    return blocks


def parse_toctree(rst: Path):
    blocks = parse_toctrees(rst)
    return blocks[0] if blocks else ("", [])


def build_pairs(en_root: Path, zh_root: Path):
    """Walk paired toctrees; yield (en_file, zh_file, out_rel_dir, order)."""
    pairs, registry = [], {}

    def walk(en_rst: Path, zh_rst: Path, out_dir: str):
        en_blocks = parse_toctrees(en_rst)
        zh_blocks = parse_toctrees(zh_rst)
        for bi, (_, en_entries) in enumerate(en_blocks):
            zh_entries = zh_blocks[bi][1] if bi < len(zh_blocks) else []
            if len(en_entries) != len(zh_entries):
                print(
                    f"[prepare-content] WARN toctree length mismatch: {en_rst} ({len(en_entries)} vs {len(zh_entries)})"
                )
            for idx, en_entry in enumerate(en_entries):
                zh_entry = zh_entries[idx] if idx < len(zh_entries) else None
                en_path = (en_rst.parent / en_entry).resolve()
                zh_path = (zh_rst.parent / zh_entry).resolve() if zh_entry else None
                if en_entry.endswith(".rst"):
                    sub = slugify(en_path.parent.name) if en_path.name == "index.rst" else slugify(en_path.stem)
                    walk(en_path, zh_path or en_path, f"{out_dir}/{sub}" if out_dir else sub)
                    continue
                stem = slugify(en_path.stem)
                page = f"{out_dir}/{stem}" if out_dir else stem
                pairs.append((en_path, zh_path, out_dir, page))
                registry[en_path] = page
                if zh_path:
                    registry[zh_path] = page

    walk(en_root / "index.rst", zh_root / "index.rst", "twinkle")
    return pairs, registry


def rewrite_links(text: str, src: Path, page: str, registry: dict) -> str:
    def repl(m):
        label, target = m.group(1), m.group(2)
        decoded = unquote(target)
        if decoded.startswith(("http://", "https://", "mailto:", "#", "/")):
            return m.group(0)
        path, _, anchor = decoded.partition("#")
        if not path.endswith(".md"):
            return m.group(0)
        resolved = (src.parent / path).resolve()
        dest = registry.get(resolved)
        suffix = f"#{anchor}" if anchor else ""
        if dest:
            rel = posixpath.relpath(dest, page)
            return f"[{label}]({rel}/{suffix})"
        # Unsynced target: point at the source file on GitHub instead of a dead link.
        return f"[{label}](https://github.com/modelscope/twinkle/blob/main/docs/{path})"

    return re.sub(r"\[([^\]]*)\]\(([^)]+)\)", repl, text)


def import_twinkle(twinkle: Path, commit: str):
    en_root, zh_root = twinkle / "docs" / "source_en", twinkle / "docs" / "source_zh"
    pairs, registry = build_pairs(en_root, zh_root)
    warnings, count = [], 0
    folders = {}
    for en_path, zh_path, out_dir, page in pairs:
        for src, suffix in ((en_path, ""), (zh_path, ".zh")):
            if src is None or not src.exists():
                if suffix == "":
                    fail(f"twinkle EN doc missing: {en_path}")
                continue
            body = src.read_text()
            title, desc, body = split_frontmatter(body)
            body = rewrite_links(body, src, page, registry)
            body = mdx_escape(body, warnings, str(src))
            rel_src = src.relative_to(twinkle)
            fm = ["---", f"title: {yaml_str(title or src.stem)}"]
            if desc:
                fm.append(f"description: {yaml_str(desc)}")
            fm.append(f"editUrl: https://github.com/modelscope/twinkle/blob/{commit}/{rel_src}")
            fm.append("---")
            dest = DOCS_OUT / (page + suffix + ".mdx")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text("\n".join(fm) + "\n\n" + body)
            count += 1
        folders.setdefault(out_dir, []).append(posixpath.basename(page))

    # Folder ordering + bilingual folder landing pages from toctree captions.
    for folder, pages in folders.items():
        meta = {"pages": pages}
        (DOCS_OUT / folder / "meta.json").write_text(json.dumps(meta, indent=2))
    write_folder_indexes(en_root, zh_root, "twinkle")
    for w in warnings:
        print(f"[prepare-content] WARN {w}")
    print(f"[prepare-content] twinkle docs: {count} files, {len(warnings)} warnings")


def write_folder_indexes(en_root: Path, zh_root: Path, out_prefix: str):
    """Give every folder a bilingual index page so sidebar labels localize."""

    def walk(en_rst: Path, zh_rst: Path, out_dir: str):
        en_blocks = parse_toctrees(en_rst)
        zh_blocks = parse_toctrees(zh_rst)
        for bi, (en_cap, en_entries) in enumerate(en_blocks):
            zh_cap = zh_blocks[bi][0] if bi < len(zh_blocks) else ""
            if out_dir:
                for cap, suffix in ((en_cap or en_rst.parent.name, ""), (zh_cap or en_cap, ".zh")):
                    dest = DOCS_OUT / out_dir / f"index{suffix}.mdx"
                    if not dest.exists():
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_text(f"---\ntitle: {yaml_str(cap)}\n---\n")
            for entry in en_entries:
                if entry.endswith(".rst"):
                    en_path = (en_rst.parent / entry).resolve()
                    zh_path = (zh_rst.parent / entry).resolve()
                    sub = slugify(en_path.parent.name) if en_path.name == "index.rst" else slugify(en_path.stem)
                    walk(en_path, zh_path if zh_path.exists() else en_path, f"{out_dir}/{sub}" if out_dir else sub)

    walk(en_root / "index.rst", zh_root / "index.rst", out_prefix)


# ---------------------------------------------------------------------------
# twinkle component reference (docs/source_{zh,en}/Components -> content/components)
# ---------------------------------------------------------------------------

COMPONENTS_OUT = WEB_ROOT / "content" / "components"
COMPONENTS_ROOT = "组件"

# Sidebar order of the component reference on the site. The 组件 toctree keeps twinkle's own
# layout; the site surfaces what a swift user touches first (data/model/loss, then RL, then
# agentic, then extensions and infra) and leaves toctree order for anything unlisted.
COMPONENT_PRIORITY = [
    "模型", "采样器", "数据集", "数据格式", "模板", "预处理器和过滤器", "数据加载", "任务处理器",
    "损失", "损失缩放", "指标", "LRScheduler", "优化器",
    "奖励", "优势", "检查点引擎",
    "Rollout", "环境", "工具", "Harness", "Agentic预处理器", "验证器", "评测器", "异步RL",
    "组件化", "协议",
    "Hub", "补丁", "内核", "训练中间件", "性能分析", "通知器", "Challenger", "Summarizer", "Auto",
]


def component_categories(zh_root: Path) -> list:
    """Ordered zh category folders under 组件/: COMPONENT_PRIORITY first, then the 组件 toctree of
    docs/source_zh/index.rst; folders missing from it (or when the toctree is absent) go last by name."""
    ordered = []
    for caption, entries in parse_toctrees(zh_root / "index.rst"):
        if caption != COMPONENTS_ROOT:
            continue
        for entry in entries:
            parts = entry.split("/")
            if len(parts) == 3 and parts[0] == COMPONENTS_ROOT and parts[2] == "index.rst" and parts[1] not in ordered:
                ordered.append(parts[1])
    present = sorted(p.name for p in (zh_root / COMPONENTS_ROOT).iterdir() if p.is_dir() and (p / "index.rst").is_file())
    categories = ordered + [name for name in present if name not in ordered]
    return [name for name in COMPONENT_PRIORITY if name in categories] + [
        name for name in categories if name not in COMPONENT_PRIORITY]


def rewrite_component_links(text: str, src: Path, docs_root: Path, commit: str) -> str:
    """Component docs link siblings with plain relative .md targets. A sibling in the same
    folder becomes a same-folder site link; anything else goes to the source file on GitHub
    instead of a dead link."""
    def repl(m):
        label, target = m.group(1), m.group(2)
        decoded = unquote(target)
        if decoded.startswith(("http://", "https://", "mailto:", "#", "/")):
            return m.group(0)
        path, _, anchor = decoded.partition("#")
        resolved = (src.parent / path).resolve()
        if path.endswith(".md") and resolved.is_file() and resolved.parent == src.parent:
            return f"[{label}]({slugify(resolved.stem)}/{f'#{anchor}' if anchor else ''})"
        rel = posixpath.normpath(posixpath.join(src.relative_to(docs_root).as_posix(), path))
        return f"[{label}](https://github.com/modelscope/twinkle/blob/{commit}/docs/{rel}{f'#{anchor}' if anchor else ''})"
    return re.sub(r"\[([^\]]*)\]\(([^)\s]+)\)", repl, text)


def import_components(twinkle: Path, commit: str):
    """Publish the twinkle component reference as its own, version-less section.

    Source is docs/source_zh/组件 (zh) with docs/source_en/Components as the en translation
    where a same-named file exists. Folder order follows the 组件 toctree, page order follows
    each folder's index.rst. URLs are ASCII: folder slugs come from the en folder name
    (EN_ZH_DIR_MAP), page slugs from the file stem.
    """
    zh_root, en_root = twinkle / "docs" / "source_zh" / COMPONENTS_ROOT, twinkle / "docs" / "source_en" / "Components"
    shutil.rmtree(COMPONENTS_OUT, ignore_errors=True)
    COMPONENTS_OUT.mkdir(parents=True)
    warnings, count, categories = [], 0, []
    for category in component_categories(zh_root.parent):
        zh_dir = zh_root / category
        en_dir_name = ZH_EN_DIR_MAP.get(category)
        en_dir = en_root / en_dir_name if en_dir_name and (en_root / en_dir_name).is_dir() else None
        if en_dir is None:
            warnings.append(f"components: no en folder for {category}, zh only")
        folder_slug = slugify(en_dir_name or category)
        _, zh_entries = parse_toctree(zh_dir / "index.rst")
        pages = []
        for entry in zh_entries:
            if not entry.endswith(".md"):
                continue
            stem = slugify(Path(entry).stem)
            page = f"{folder_slug}/{stem}"
            for src, suffix in ((zh_dir / entry, ".zh"), (en_dir / entry if en_dir else None, "")):
                if src is None or not src.is_file():
                    if suffix == ".zh":
                        fail(f"twinkle component doc missing: {src}")
                    continue
                title, desc, body = split_frontmatter(src.read_text())
                body = rewrite_component_links(body, src, twinkle / "docs", commit)
                body = mdx_escape(body, warnings, str(src))
                fm = ["---", f"title: {yaml_str(title or src.stem)}"]
                if desc:
                    fm.append(f"description: {yaml_str(desc)}")
                fm.append(f"editUrl: https://github.com/modelscope/twinkle/blob/{commit}/{src.relative_to(twinkle).as_posix()}")
                fm.append("---")
                dest = COMPONENTS_OUT / (page + suffix + ".mdx")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_text("\n".join(fm) + "\n\n" + body)
                count += 1
            pages.append(stem)
        # Per-language navigation meta: fumadocs reads a folder's sidebar label from its meta
        # title (meta.<lang>.json overrides). Folders are navigation only, no landing page.
        zh_cap = (zh_dir / "index.rst").read_text().splitlines()[0].strip() if (zh_dir / "index.rst").is_file() else category
        for cap, suffix in ((en_dir_name or zh_cap, ""), (zh_cap, ".zh")):
            (COMPONENTS_OUT / folder_slug / f"meta{suffix}.json").write_text(json.dumps(
                {"title": cap, "pages": pages}, ensure_ascii=False, indent=2))
        categories.append((folder_slug, zh_cap, en_dir_name or zh_cap))
    (COMPONENTS_OUT / "meta.json").write_text(json.dumps({"pages": [c[0] for c in categories]}, indent=2))
    (COMPONENTS_OUT / "meta.zh.json").write_text(json.dumps({"pages": [c[0] for c in categories]}, indent=2))
    for w in warnings:
        print(f"[prepare-content] WARN {w}")
    print(f"[prepare-content] components: {count} files in {len(categories)} categories")


# ---------------------------------------------------------------------------
# News / site data / assets / perf
# ---------------------------------------------------------------------------


def extract_news(swift: Path):
    news = {}
    for lang, readme, heading in (("en", "README.md", r"##\s+.*News"), ("zh", "README_CN.md", r"##\s+.*新闻")):
        text = (swift / readme).read_text()
        m = re.search(heading, text)
        if not m:
            fail(f"News heading not found in {readme}")
        for line in text[m.end() :].splitlines():
            s = line.strip()
            if s.startswith("- "):
                dm = re.match(r"-\s*[🔥🎁🎉]*\s*([\d.]+):\s*(.+)", s)
                if dm:
                    news[lang] = {
                        "date": dm.group(1),
                        "markdown": dm.group(2),
                        "source": f"https://github.com/modelscope/ms-swift/blob/main/{readme}",
                    }
                break
            if s.startswith("#"):
                break
    if len(news) != 2:
        fail(f"could not extract news for both languages: {list(news)}")
    (WEB_ROOT / "content" / "news.json").write_text(json.dumps(news, ensure_ascii=False, indent=2))
    print(f"[prepare-content] news: en={news['en']['date']} zh={news['zh']['date']}")


def fingerprint(swift: Path, name: str) -> str:
    """文档资源的 SHA-256 前 12 位，用于发布 URL 的缓存更新。"""
    path = swift / "docs/v5/assets" / name
    if not path.is_file():
        fail(f"documentation asset missing: {path}")
    return sha256(path.read_bytes()).hexdigest()[:12]


def site_data(swift: Path, roots):
    count = 0
    for py in (swift / "swift" / "dev" / "model" / "loader").glob("*.py"):
        count += len(re.findall(r"^@register_model\b", py.read_text(), re.M))
    # The home page quotes the number of listed models (the catalog table), not the loader count.
    models = len(json.loads((WEB_ROOT / "content" / "catalog.json").read_text())["models"])
    # Home-page images are diagram assets like any other; every URL carries the same fingerprint.
    def published(name):
        return f"/images/v5/{name}?v={fingerprint(swift, name)}"
    data = {"modelLoaderCount": count, "modelCount": models,
            "agenticFlowImage": published("agentic-rollout-flow.zh.gif"),
            "agenticFlowImageEn": published("agentic-rollout-flow.en.gif"),
            "serverArchImage": published("twinkle-server.zh.svg"),
            "serverArchImageEn": published("twinkle-server.en.svg"),
            "commits": {name: git_head(root) for name, root in roots.items()}}
    (WEB_ROOT / "content" / "site-data.json").write_text(json.dumps(data, indent=2))
    print(f"[prepare-content] site-data: {count} registered model loaders, {models} listed models")


def copy_assets(swift: Path):
    dest = WEB_ROOT / "public" / "images"
    dest.mkdir(parents=True, exist_ok=True)
    # hero-feather webp: generated by ms-swift scripts/utils/draw_hero_feather.py.
    for name in ("wechat.png", "discord_qr.jpg", "banner.png", "hero-feather.light.webp", "hero-feather.dark.webp"):
        src = swift / "asset" / name
        if not src.exists():
            fail(f"asset missing: {src}")
        shutil.copy2(src, dest / name)
    # Brand: the v5 logo set under asset/logo (see asset/logo/MANIFEST.txt). The
    # horizontal lockup is the preferred form; the white variant serves dark mode.
    logo = swift / "asset" / "logo"
    for src, target in (
        (logo / "svg" / "ms-swift-horizontal.svg", dest / "logo.svg"),
        (logo / "svg" / "ms-swift-horizontal-white.svg", dest / "logo-white.svg"),
    ):
        if not src.exists():
            fail(f"asset missing: {src}")
        shutil.copy2(src, target)
    for name in ("favicon.ico", "favicon.svg", "apple-touch-icon.png"):
        src = logo / "web-icons" / name
        if not src.exists():
            fail(f"asset missing: {src}")
        shutil.copy2(src, WEB_ROOT / "public" / name)
    for shot in ("web-ui.jpg", "web-ui-en.jpg"):
        src = swift / "docs" / "resources" / shot
        if src.exists():
            shutil.copy2(src, dest / shot)
    diagrams = dest / "v5"
    diagrams.mkdir(parents=True, exist_ok=True)
    # Every svg under docs/v5/assets is a site diagram; pages reference them via
    # ../../assets/<name> (rewritten to /images/v5/<name> in Publisher.publish_page).
    # GIF、PNG 截图和 MP4 录屏共用此发布目录。
    assets = swift / "docs/v5/assets"
    copied = 0
    for pattern in ("*.svg", "*.gif", "*.png", "*.mp4"):
        for src in sorted(assets.glob(pattern)):
            shutil.copy2(src, diagrams / src.name)
            copied += 1
    if not copied:
        fail(f"no architecture diagrams under {assets}")
    print(f"[prepare-content] assets copied ({copied} diagrams)")


# 每条曲线固定到已完成的运行；不混入 ga8 或 premerge 对照。
PERF_CHAINS = {
    ("Qwen3.5-4B", "sft"): {
        "v4": "B4_sft_v4_full.metrics.jsonl", "v5-ray": "B4_sft_v5_ray_full.metrics.jsonl",
        "v5-remote": "B4_sft_v5_remote_ga16.metrics.jsonl",
    },
    ("Qwen3.5-35B-A3B", "sft"): {
        "v4": "B35_sft_v4.metrics.jsonl", "v5-ray": "B35_sft_v5_ray.metrics.jsonl",
        "v5-remote": "B35_sft_v5_remote.metrics.jsonl",
    },
    ("Qwen3.5-4B", "grpo"): {
        "v4": "B4_grpo_v4_colocate.metrics.jsonl", "v5-ray": "B4_grpo_v5_ray.metrics.jsonl",
        "v5-remote": "B4_grpo_v5_remote.metrics.jsonl",
    },
    ("Qwen3.5-35B-A3B", "grpo"): {
        "v4": "B35_grpo_v4_colocate.metrics.jsonl", "v5-ray": "B35_grpo_v5_ray.metrics.jsonl",
        "v5-remote": "B35_grpo_v5_remote.metrics.jsonl",
    },
    ("Qwen3.5-35B-A3B", "router_replay_R2"): {"v5-ray": "B35_router_replay_v5_ray.metrics.jsonl"},
    ("Qwen3.5-35B-A3B", "router_replay_R3"): {"v5-remote": "B35_router_replay_v5_remote_R3.metrics.jsonl"},
    ("autotrust/JEV-9B", "decision"): {
        "v4": "JEV_decision_v4.logging.jsonl", "v5-ray": "JEV_decision_v5_ray.metrics.jsonl",
        "v5-remote": "JEV_decision_v5_remote.metrics.jsonl",
    },
}


class PerfSnapshot:
    """将实验仓的现有表格、分任务 JSON 和逐步记录整理为站点数据。"""

    def __init__(self, regression):
        self.root = regression
        self.batch = regression / "perf_bench_20261124"
        self.results = self.batch / "results"
        self.commit = git_head(regression)

    def source(self, path):
        return f"https://github.com/tastelikefeet/swift5-regression-exps/blob/{self.commit}/{path.relative_to(self.root)}"

    def read_json(self, name):
        return json.loads((self.results / name).read_text())

    @staticmethod
    def number(text):
        match = re.search(r"[0-9]+(?:\.[0-9]+)?", text)
        return float(match.group()) if match else None

    def speed_rows(self):
        path = self.results / "speed_table.md"
        sections = {
            "4B-sft": ("Qwen3.5-4B", "sft"), "35B-A3B-sft": ("Qwen3.5-35B-A3B", "sft"),
            "4B-grpo": ("Qwen3.5-4B", "grpo"), "35B-A3B-grpo": ("Qwen3.5-35B-A3B", "grpo"),
            "35B-A3B-router_replay": ("Qwen3.5-35B-A3B", "router_replay"),
            "JEV-decision": ("autotrust/JEV-9B", "decision"),
        }
        rows = []
        for block in re.split(r"(?m)^## ", path.read_text())[1:]:
            heading, _, body = block.partition("\n")
            key = next((v for prefix, v in sections.items() if heading.startswith(prefix + "（")), None)
            if key is None:
                continue
            model, task = key
            for line in body.splitlines():
                if not line.startswith("| v"):
                    continue
                cells = [c.strip().replace("**", "") for c in line.strip().strip("|").split("|")]
                mode = next((m for m in ("v5-remote", "v5-ray", "v4") if cells[0].startswith(m)), None)
                if mode is None or len(cells) < 3:
                    fail(f"invalid performance table row: {line}")
                row_task = task
                timing = "steady_step" if task == "sft" else "recorded_step"
                if task == "grpo":
                    timing = "full_cycle_mean" if mode == "v4" else (
                        "trainer_compute" if model == "Qwen3.5-4B" else "recorded_step")
                if task == "router_replay":
                    row_task += "_R3" if mode == "v5-remote" else "_R2"
                    timing = "server_compute" if mode == "v5-remote" else "recorded_step"
                step, wall = self.number(cells[1]), None
                if task == "decision":
                    timing = "full_cycle_mean" if mode == "v4" else "steady_step"
                    if mode == "v5-remote":
                        step, wall, timing = None, self.number(cells[1]), "total_only"
                if task == "sft":
                    wall = self.number(cells[2])
                runtime_match = re.search(r"runtime\s*([0-9.]+)", cells[1])
                if runtime_match:
                    wall = float(runtime_match.group(1))
                std_match = re.search(r"±\s*([0-9.]+)", cells[1])
                rows.append({
                    "model": model, "task": row_task, "mode": mode,
                    "step_wall_clock_s": step, "tokens_per_s": None, "wall_time_s": wall,
                    "std_s": float(std_match.group(1)) if std_match else None,
                    "timing": timing, "timing_note": " · ".join(cells[1:]),
                    "source_log": self.source(path), "config": heading,
                    "window": "steps 6–30" if task == "sft" else "source-specific window",
                })
        speed = self.read_json("speed_4B_sft.json")
        remote = self.read_json("curve_data/B35_grpo_v5_remote_summary.json")
        for row in rows:
            if row["model"] == "Qwen3.5-4B" and row["task"] == "sft" and row["mode"] != "v5-remote":
                prefix = "v4" if row["mode"] == "v4" else "v5_ray"
                row["step_wall_clock_s"] = speed[f"{prefix}_steady_s_it"]
                row["std_s"] = speed[f"{prefix}_steady_std"]
                if row["mode"] == "v5-ray":
                    row["tokens_per_s"] = speed["v5_tokens_per_s"]
            if (row["model"], row["task"], row["mode"]) == ("Qwen3.5-35B-A3B", "grpo", "v5-remote"):
                row.update(step_wall_clock_s=remote["steady_s_per_it_mean"], std_s=remote["steady_s_per_it_std"],
                           first_step_s=remote["step1_elapse_s"], elapsed_s=remote["total_elapse_s"],
                           source_log=self.source(self.results / "curve_data/B35_grpo_v5_remote_summary.json"))
            if row["task"] == "grpo" and row["model"] == "Qwen3.5-4B" and row["mode"] == "v5-remote":
                # 表格计时不绑定到最新奖励重跑；只展示来源，不推断最新运行时延。
                row["timing_note"] += " · timing record differs from the latest reward rerun"
        if not rows:
            fail("completed speed_table.md contains no recognized rows")
        return rows

    def curve_records(self):
        import math

        curves, stability = [], []
        for (model, task), chains in PERF_CHAINS.items():
            metrics = {m: [] for m in ("loss", "reward", "grad_norm", "approx_kl", "ratio_oob_low")}
            for mode, filename in chains.items():
                path = self.results / "curve_data" / filename
                records = {}
                for line in path.read_text().splitlines():
                    if not line.strip():
                        continue
                    record = json.loads(line)
                    if "train_runtime" in record or "log_history" in record:
                        continue
                    # 归档中同时有精简行和原始 trainer 行，统一明确的指标别名。
                    for metric, source in (("reward", "train/total_reward"),
                                           ("approx_kl", "train/approx_kl"),
                                           ("ratio_oob_low", "train/ratio_oob_low")):
                        if metric not in record and source in record:
                            record[metric] = record[source]
                    step = record.get("step")
                    if step is None and "global_step/max_steps" in record:
                        step = int(record["global_step/max_steps"].split("/")[0])
                    if step is None:
                        continue  # 汇总行不是额外更新。
                    if isinstance(step, bool) or not isinstance(step, (int, float)) or not math.isfinite(step) or step <= 0:
                        fail(f"invalid optimizer step in {path}")
                    if step in records:
                        fail(f"duplicate optimizer step {step} in {path}")
                    records[step] = record
                if not records:
                    fail(f"empty performance curve: {path}")
                summary = {"model": model, "task": task, "mode": mode, "steps": len(records),
                           "source": self.source(path)}
                for metric in metrics:
                    points = []
                    for step, record in sorted(records.items()):
                        value = record.get(metric)
                        if value is None:
                            continue
                        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                            fail(f"non-finite {metric} at step {step} in {path}")
                        points.append([step, value])
                    if points:
                        metrics[metric].append({"mode": mode, "points": points, "source": self.source(path)})
                        summary[metric] = {"first": points[0][1], "last": points[-1][1],
                                           "min": min(p[1] for p in points), "max": max(p[1] for p in points)}
                        if metric == "reward":
                            summary[metric].update(early_mean=sum(p[1] for p in points[:5]) / len(points[:5]),
                                                   late_mean=sum(p[1] for p in points[-5:]) / len(points[-5:]))
                stability.append(summary)
            curves.extend({"model": model, "task": task, "metric": metric, "series": series}
                          for metric, series in metrics.items() if series)
        return curves, stability

    def verdicts(self):
        import math

        pairs = []
        verdict_file = self.results / "regression_verdict.md"
        b4_section = next((block for block in re.split(r"(?m)^## ", verdict_file.read_text())[1:]
                           if block.startswith("4B-sft（")), None)
        if b4_section is None:
            fail("missing 4B SFT verdict section")

        def table_verdict(label):
            matches = []
            for line in b4_section.splitlines():
                if not line.startswith("|"):
                    continue
                cells = [c.strip().replace("**", "") for c in line.strip().strip("|").split("|")]
                if cells[0] == label:
                    matches.append(cells)
            if len(matches) != 1 or len(matches[0]) != 6:
                fail(f"missing or ambiguous SFT verdict: {label}")
            cells = matches[0]
            verdict = re.match(r"^(PASS|FAIL)(?:\b|（)", cells[5])
            endpoint = self.number(cells[4])
            if verdict is None or endpoint is None:
                fail(f"incomplete SFT verdict: {label}")
            return endpoint, verdict.group(1)

        def add(model, a, b, median, endpoint, name, verdict, verdict_source=None):
            if verdict not in ("PASS", "FAIL"):
                fail(f"missing completed SFT verdict in {name}")
            for value in (median, endpoint):
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
                    fail(f"invalid SFT deviation in {name}")
            source = self.source(self.results / "curve_data" / name)
            pairs.append({"model": model, "task": "sft", "a": a, "b": b,
                          "median_rel_dev": median / 100, "endpoint_rel_dev": endpoint / 100,
                          "verdict": verdict, "source": source, "verdict_source": verdict_source or source})

        b4 = self.read_json("curve_data/B4_sft_full_deviation.json")
        _, verdict = table_verdict("v4 vs v5-ray")
        add("Qwen3.5-4B", "v4", "v5-ray", b4["median_rel_dev_pct"], b4["endpoint_rel_diff_pct"],
            "B4_sft_full_deviation.json", verdict, self.source(verdict_file))
        align = self.read_json("curve_data/B4_sft_remote_ga16_align.json")
        # 终点百分比和判词采用原记录定义，不在站点重新选择 denominator 或推断 PASS。
        for mode, prefix in (("v4", "v4"), ("v5-ray", "ray")):
            deviation, verdict = table_verdict(f"{mode} vs v5-remote(ga16)")
            add("Qwen3.5-4B", mode, "v5-remote", align[f"{prefix}_vs_ga16_median_pct"], deviation,
                "B4_sft_remote_ga16_align.json", verdict, self.source(verdict_file))
            pairs[-1]["endpoint_source"] = self.source(verdict_file)
        b35 = self.read_json("curve_data/B35_sft_v4_vs_v5ray_deviation.json")
        add("Qwen3.5-35B-A3B", "v4", "v5-ray", b35["median_dev_pct"], b35["endpoint_dev_pct"],
            "B35_sft_v4_vs_v5ray_deviation.json", b35.get("verdict"))
        remote = self.read_json("curve_data/B35_sft_v5_remote_deviation.json")
        for mode, key in (("v4", "remote_vs_v4"), ("v5-ray", "remote_vs_v5ray")):
            stats = remote[key]
            add("Qwen3.5-35B-A3B", mode, "v5-remote", stats["median"], stats["endpoint"],
                "B35_sft_v5_remote_deviation.json", remote.get("verdict"))
        return pairs

    def build(self):
        rows = self.speed_rows()
        curves, stability = self.curve_records()
        lock = json.loads((self.batch / "version_lock.json").read_text())
        return {
            "status": "ready", "table": {"rows": rows, "commit": self.commit},
            "curve_data": {"curves": curves}, "stability": stability,
            "regression_verdict": {"pairs": self.verdicts()},
            "self_control": self.read_json("curve_data/B4_sft_v5_self_control.json"),
            "protocol": {"gpu": lock["gpu"], "baseline_commits": {
                name: lock[name] for name in ("ms_swift", "twinkle", "mcore_bridge")},
                "sources": [self.source(self.root / "PERF_BENCH_20261124.md"),
                            self.source(self.batch / "version_lock.json"),
                            self.source(self.results / "regression_verdict.md")]},
        }


# The experiment repository is private: the public site publishes the numbers, never
# the file links or commit hashes that point back into it.
PRIVATE_KEYS = {"source", "source_log", "verdict_source", "endpoint_source", "commit", "baseline_commits", "sources"}


def strip_private(value):
    if isinstance(value, dict):
        return {k: strip_private(v) for k, v in value.items() if k not in PRIVATE_KEYS}
    if isinstance(value, list):
        return [strip_private(v) for v in value]
    if isinstance(value, str):
        # 保留网络存储对加载时间的影响，不发布内部挂载名称。
        return value.replace("nas3", "network storage")
    return value


def prepare_perf(regression: Path):
    out = strip_private(PerfSnapshot(regression).build())
    text = json.dumps(out, ensure_ascii=False, indent=2, allow_nan=False)
    assert "swift5-regression-exps" not in text, "private experiment paths leaked into perf.json"
    (WEB_ROOT / "content/perf.json").write_text(text)
    print(f"[prepare-content] perf: {out['status']}")


def main():
    roots, manifest = resolve_sources()
    release = manifest["release"]
    if release["version"] != VERSION:
        fail("release version does not match the configured docs version")
    if release["twinkle"]:
        fail("this release publishes authored SWIFT pages, not automatic twinkle reference imports")
    publisher = Publisher(roots["swift"], git_head(roots["swift"]), release)
    publisher.run()
    # The component reference is version-less: every docs version links to the same section,
    # so it lives outside content/docs/<version>.
    import_components(roots["twinkle"], git_head(roots["twinkle"]))
    extract_news(roots["swift"])
    site_data(roots["swift"], roots)
    copy_assets(roots["swift"])
    prepare_perf(roots["regression"])
    print("[prepare-content] done")


if __name__ == "__main__":
    main()
