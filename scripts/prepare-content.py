#!/usr/bin/env python3
# Copyright (c) ModelScope Contributors. All rights reserved.

"""Generate static site content from the public repositories in content-sources.json.

Outputs (regenerated on every run, never hand-edited):
  content/docs/<version>/**  docs section, one directory per published version (ms-swift docs/v5/source_{zh,en})
  content/versions.json       published docs versions: latest + every release tag >= 5.0.0
  content/{blog,webui,services}/**  other site sections, same source tree
  content/components/**       twinkle component reference, version-less
  content/catalog.json        model / dataset registry parsed from the models page
  content/cli-params.json     parameter entries parsed from the cli page
  content/scaffolds.json      command / variant / template entries from the scaffolds page
  content/news.json           first News item of each README
  content/site-data.json      model counts + source commits
  public/images/**            brand assets and documentation media from ms-swift

Sources follow the branch heads configured in content-sources.json. Local runs read
sibling checkouts (override with SWIFT_REPO_DIR / TWINKLE_REPO_DIR); CI checks out
.sources/ first. ALLOW_DIRTY_SOURCES=1 allows uncommitted local content.

The docs versions are `latest` plus every ms-swift release tag >= 5.0.0. `latest` follows
main once main reaches 5.0; until then the development branch named in content-sources.json.
A tag, and a main the local checkout does not have, is read through git archive or a
shallow clone under .temp/sources; the checkout's refs and working tree are never touched.
"""

import io
import os
import posixpath
import re
import shutil
import subprocess
import sys
import tarfile
from hashlib import sha256
from pathlib import Path
from urllib.parse import unquote

import json

WEB_ROOT = Path(__file__).resolve().parent.parent
DOCS_ROOT = WEB_ROOT / "content" / "docs"
ALLOW_DIRTY = os.environ.get("ALLOW_DIRTY_SOURCES") == "1"

LATEST_ID = "latest"
# Neither a release tag below this version nor a main below it is published as a docs version.
MIN_DOCS_VERSION = (5, 0, 0)
# One fumadocs collection per docs version: source.config.ts exports exactly this many slots.
MAX_DOCS_VERSIONS = 12
# Besides docs/v5, the newest version feeds the assets, the README news and the loader count.
LATEST_PATHS = ("docs/v5", "asset", "docs/resources", "README.md", "README_CN.md",
                "swift/version.py", "swift/dev/model/loader")
# Shallow clones of refs the local checkout lacks; kept across runs while their head matches.
EXPORT_ROOT = WEB_ROOT / ".temp" / "sources"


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
    }[name]
    return bool(subprocess.run(
        ["git", "-C", str(repo), "status", "--porcelain", "--untracked-files=all", "--", *paths],
        capture_output=True, text=True, check=True,
    ).stdout.strip())


def check_source(name, root: Path, spec: dict):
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
    if not locked:
        label = f" ({spec['branch']} head, local working tree)" if dirty else f" ({spec['branch']} head)"
    else:
        label = " (local working tree)" if dirty or head != locked else " (locked baseline)"
    print(f"[prepare-content] {name}: {root} @ {head[:9]}{label}")


def locate_sources():
    manifest = json.loads((WEB_ROOT / "content-sources.json").read_text())
    roots = {}
    for name, spec in manifest["sources"].items():
        env = {"swift": "SWIFT_REPO_DIR", "twinkle": "TWINKLE_REPO_DIR"}[name]
        # A source without a commit follows its branch head; `.sources/<name>` (a clone of that
        # branch, CI or local) wins over a sibling checkout that may sit on a feature branch.
        candidates = [os.environ.get(env), WEB_ROOT / ".sources" / name]
        if name == "swift":
            # ms-swift-space either sits inside the ms-swift checkout or next to it (sibling layout)
            candidates += [WEB_ROOT.parent, WEB_ROOT.parent / "ms-swift"]
        else:
            sibling = {"twinkle": "twinkle"}[name]
            candidates += [WEB_ROOT.parent / sibling, WEB_ROOT.parent / name]
        marker = {"swift": "swift/version.py", "twinkle": "docs/source_en/index.rst"}[name]
        root = next((Path(c) for c in candidates if c and Path(c).exists() and (Path(c) / marker).exists()), None)
        if root is None:
            fail(f'source repo "{name}" not found; set {env} or checkout into .sources/{name}')
        roots[name] = root
    return roots, manifest


def remote_refs(url: str, *patterns: str) -> dict:
    """ref name -> commit on the remote for every ref matching `patterns`; an annotated
    tag maps to the commit it points at."""
    out = subprocess.run(
        ["git", "ls-remote", url, *patterns], capture_output=True, text=True, check=True
    ).stdout
    refs = {}
    for line in out.splitlines():
        commit, _, ref = line.partition("\t")
        if ref.endswith("^{}"):
            refs[ref[:-3]] = commit
        else:
            refs.setdefault(ref, commit)
    return refs


def release_tree(swift: Path, url: str, ref: str, commit: str, paths) -> Path:
    """Directory holding `paths` of ms-swift `ref` at `commit`. The local checkout serves
    them through git archive when it has the commit; otherwise a shallow clone is cached
    under .temp/sources. Neither step changes the checkout's refs or working tree."""
    cache = EXPORT_ROOT / ref.removeprefix("refs/").replace("/", "-")
    if (cache / ".git").exists() and git_head(cache) == commit:
        return cache
    shutil.rmtree(cache, ignore_errors=True)
    present = subprocess.run(
        ["git", "-C", str(swift), "cat-file", "-e", f"{commit}^{{commit}}"], capture_output=True
    ).returncode == 0
    if present:
        cache.mkdir(parents=True)
        for path in paths:
            # A path missing from this tree (e.g. docs/resources) is judged by its consumer.
            archive = subprocess.run(["git", "-C", str(swift), "archive", commit, path], capture_output=True)
            if archive.returncode == 0:
                with tarfile.open(fileobj=io.BytesIO(archive.stdout)) as tar:
                    tar.extractall(cache, filter="data")
        return cache
    subprocess.run(
        ["git", "-c", "advice.detachedHead=false", "clone", "--quiet", "--depth", "1", "--branch",
                    ref.split("/", 2)[2], url, str(cache)],
        check=True,
    )
    if git_head(cache) != commit:
        fail(f"{ref} moved during the build ({git_head(cache)[:9]} != {commit[:9]}); run again")
    return cache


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

# section -> folder under docs/v5/source_<lang>. The docs section is the whole tree
# minus the section folders; the others are folders.
SECTIONS = {"docs": "", "blog": "blog", "webui": "webui", "services": "services"}
# (lang, source folder, output suffix); zh is required, en is skipped if absent.
LANGS = (("zh", "source_zh", ".zh"), ("en", "source_en", ""))
DIAGRAM_RE = re.compile(r'''!\[([^\]]*)\]\((?:\.\./)+assets/([^/)"\s]+)\)''')
VIDEO_RE = re.compile(r"<(/?)video\b[^>]*>")
VIDEO_ASSET_RE = re.compile(r'''\b(src|poster)\s*=\s*(["'])(?:\.\./)+assets/([^/"'\s]+)\2''')
SITE_LINK_RE = re.compile(r"(?<!!)\[([^\]]*)\]\(([^)\s]+)\)")


class Publisher:
    """Copies published docs/v5 pages into the site and rewrites links between sections."""

    def __init__(self, swift: Path, commit: str, release: dict, version: str, latest: bool):
        self.swift, self.commit = swift, commit
        self.release = release
        # `latest` also carries the version-less sections, the page-derived JSON files and
        # the site components; a tag renders its pages from its own source tree as authored.
        self.version, self.latest = version, latest
        self.dir = DOCS_ROOT / version
        self.catalog = None
        self.cli_params = {"zh": [], "en": []}
        self.scaffolds = None
        self.counts = {}

    def source(self, lang: str, rel: str) -> Path:
        return self.swift / "docs/v5" / dict((l, f) for l, f, _ in LANGS)[lang] / rel

    def url(self, section: str, page: str, lang: str) -> str:
        body = "" if page == "index" else page + "/"
        prefix = f"docs/{self.version}/" if section == "docs" else f"{section}/"
        return f"/{lang}/{prefix}{body}"

    def map_link(self, target: str, section: str, page: str, lang: str) -> str:
        """Resolve a relative markdown target; same-section targets stay relative."""
        if re.match(r"^[a-z][a-z0-9+.-]*:", target) or target.startswith(("#", "/")):
            return target
        path, _, anchor = target.partition("#")
        path = re.sub(r"\.mdx?$", "", path)
        folder = SECTIONS[section]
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
        folder = SECTIONS[section]
        return f"{folder}/{page}.mdx" if folder else f"{page}.mdx"

    def out_dir(self, section: str) -> Path:
        return self.dir if section == "docs" else WEB_ROOT / "content" / section

    def rewrite_links(self, text: str, section: str, page: str, lang: str) -> str:
        return SITE_LINK_RE.sub(
            lambda m: f"[{m.group(1)}]({self.map_link(m.group(2), section, page, lang)})", text
        )

    def publish_page(self, section: str, page: str):
        folder, out_dir = SECTIONS[section], self.out_dir(section)
        written = []
        for lang, _, suffix in LANGS:
            src = self.source(lang, self.rel(section, page))
            if not src.is_file():
                if lang == "zh":
                    fail(f"release page missing: {src}")
                continue
            text = src.read_text()
            # Source pages use relative markdown images so IDE previews render them; the site
            # serves the same files from public/images/v5 with a content fingerprint for cache busting.
            text = DIAGRAM_RE.sub(
                lambda m: (
                    f'<ArchitectureDiagram src="/images/v5/{m.group(2)}'
                    f'?v={fingerprint(self.swift, m.group(2))}" alt="{m.group(1)}" />'
                ), text
            )
            # Videos and posters reuse the same asset directory and fingerprint.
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
            if self.latest and (section, page) == ("docs", "get-started/models-and-datasets"):
                text = self.transform_catalog(text, lang)
            if self.latest and (section, page) == ("docs", "get-started/scaffolds"):
                text = self.transform_scaffolds(text)
            if self.latest and (section, page) == ("docs", "interfaces/cli"):
                text = self.transform_cli(text, lang, section, page)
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
        src_folder = SECTIONS[section]
        written = False
        for lang, _, suffix in LANGS:
            src = self.source(lang, f"{src_folder}/{rel}" if src_folder else rel)
            if not src.is_file():
                # The root meta.json is shared (authored once under source_en); folders of the
                # newest version need both.
                if lang == "zh" and folder and self.latest:
                    fail(f"meta.json missing: {src}")
                continue
            # fumadocs i18n convention: meta.json is the default locale, meta.<lang>.json overrides it.
            out = self.out_dir(section) / rel.replace(".json", f"{suffix}.json")
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, out)
            written = True
        return written

    def in_release(self, section: str, page: str) -> bool:
        """A release tag may predate a page of the published list; latest must have every page."""
        if self.latest or self.source("zh", self.rel(section, page)).is_file():
            return True
        print(f"[prepare-content] {self.version}: {section}/{page} is not in this release, skipped")
        return False

    def run(self):
        pages = {s: list(self.release[s]) for s in SECTIONS}
        pages["docs"] = [p for p in pages["docs"] if self.in_release("docs", p)]
        # blog / webui / services are version-less and link targets of every docs version,
        # but only latest publishes them.
        self.published = {(s, p) for s, ps in pages.items() for p in ps}
        for section in SECTIONS:
            if section != "docs" and not self.latest:
                continue
            written = [f for page in pages[section] for f in self.publish_page(section, page)]
            folders = sorted({posixpath.dirname(page) for page in pages[section]})
            if section == "docs" and "" not in folders:
                # The root meta orders the top-level folders even when no root page is released.
                folders.append("")
            missing_meta = [f for f in folders if not self.publish_meta(section, f)]
            self.counts[section] = len(written)
            print(f"[prepare-content] {self.version}: {section}: {len(written)} files" + (
                f" (meta.json missing for {', '.join(missing_meta)})" if missing_meta else ""))
        if not self.latest:
            return
        (WEB_ROOT / "content" / "catalog.json").write_text(json.dumps(self.catalog, ensure_ascii=False))
        cli = {lang: groups for lang, groups in self.cli_params.items() if groups}
        (WEB_ROOT / "content" / "cli-params.json").write_text(json.dumps(cli, ensure_ascii=False))
        if self.scaffolds is not None:
            (WEB_ROOT / "content" / "scaffolds.json").write_text(json.dumps(self.scaffolds, ensure_ascii=False))
            print(f"[prepare-content] scaffolds: {len(self.scaffolds)} commands")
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
        # The source page carries its own count line, written by a different generator than the table
        # it summarises, so the two drift (260 families against the 259 parsed here). Rewrite it from
        # the parsed catalog so the prose and the interactive list cannot disagree.
        parsed = self.catalog["models"]
        series = len({m["type"] for m in parsed})
        megatron = sum(1 for m in parsed if m["megatron"])
        if lang == "zh":
            count_line = f"共 {series} 个模型系列、{len(parsed)} 个模型，其中 {megatron} 个支持 Megatron 训练。"
            count_re = r"共 \d+ 个模型系列、\d+ 个模型，其中 \d+ 个支持 Megatron 训练。"
        else:
            count_line = (
                f"{series} model families and {len(parsed)} models in total, "
                f"{megatron} of which support Megatron training."
            )
            count_re = r"\d+ model families and \d+ models in total, \d+ of which support Megatron training\."
        text, hits = re.subn(count_re, count_line, text)
        if hits != 1:
            fail(f"model count line not found ({lang}); did the upstream wording change?")
        # Merge both catalogs into one tabbed surface: models first, datasets second.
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
                    # Column names come from the header so an inserted column cannot shift the fields.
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
    # The Python block may be wrapped in a <details> disclosure, so parse both fences within each heading.
    TEMPLATE_HEADING_RE = re.compile(r"^#### ([^\n]+)\n(.*?)(?=^#### |\Z)", re.S | re.M)
    BASH_TEMPLATE_RE = re.compile(r"```bash\n(.*?)```", re.S)
    PYTHON_TEMPLATE_RE = re.compile(r"```python\n(.*?)```", re.S)

    def transform_scaffolds(self, text: str) -> str:
        """Replace the scaffold table and templates with the command board, keeping data in JSON.

        The source page stays plain markdown: one row per (command, variant) plus one CLI
        template and one Python template per row.
        """
        begin, end = text.find(self.BOARD_BEGIN), text.find(self.BOARD_END)
        if begin < 0 or end < 0:
            fail("scaffold board markers missing")
        block = text[begin + len(self.BOARD_BEGIN) : end]
        templates = {}
        for m in self.TEMPLATE_HEADING_RE.finditer(block):
            body = m.group(2)
            bash = self.BASH_TEMPLATE_RE.search(body)
            python = self.PYTHON_TEMPLATE_RE.search(body)
            if bash and python:
                templates[m.group(1).strip()] = (bash.group(1).rstrip("\n"), python.group(1).rstrip("\n"))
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
        # cli-reference.tsx renders item links as plain anchors, so a same-section target that
        # map_link leaves as a relative `.mdx` path (for the MDX renderer to resolve) needs its URL.
        def map_link(target: str) -> str:
            href = self.map_link(target, section, page, lang)
            if href != target or re.match(r"^[a-z][a-z0-9+.-]*:", target) or target.startswith(("#", "/")):
                return href
            path, _, anchor = target.partition("#")
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(page), re.sub(r"\.mdx?$", "", path)))
            return self.url(section, resolved, lang) + (f"#{anchor}" if anchor else "")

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
# twinkle component reference: folder-name mapping and toctree parsing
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
    # The trailing empty line flushes the last block even without a final newline.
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


# ---------------------------------------------------------------------------
# twinkle component reference (docs/source_{zh,en}/Components -> content/components)
# ---------------------------------------------------------------------------

COMPONENTS_OUT = WEB_ROOT / "content" / "components"
COMPONENTS_ROOT = "组件"

# Site sidebar order: what a swift user touches first; unlisted folders keep toctree order.
COMPONENT_PRIORITY = [
    "模型", "采样器", "数据集", "数据格式", "模板", "预处理器和过滤器", "数据加载", "任务处理器",
    "损失", "损失缩放", "指标", "LRScheduler", "优化器",
    "奖励", "优势", "检查点引擎",
    "Rollout", "环境", "工具", "Harness", "Agentic预处理器", "验证器", "评测器", "异步RL",
    "组件化", "协议",
    "Hub", "补丁", "内核", "训练中间件", "性能分析", "通知器", "Challenger", "Summarizer", "Auto",
]


def component_categories(zh_root: Path) -> list:
    """Ordered category folders: COMPONENT_PRIORITY first, then the Components toctree
    order; remaining folders go last by name."""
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


_PUBLISHED_STEMS: dict = {}


def component_page_for(target: Path, docs_root: Path) -> str | None:
    """Site page of a twinkle component doc, or None when the site does not publish it."""
    try:
        parts = target.resolve().relative_to(docs_root.resolve()).parts
    except ValueError:
        return None
    if len(parts) != 4:
        return None
    if parts[0] == "source_zh" and parts[1] == COMPONENTS_ROOT:
        lang, category = "zh", parts[2]
    elif parts[0] == "source_en" and parts[1] == "Components" and EN_ZH_DIR_MAP.get(parts[2]):
        lang, category = "en", EN_ZH_DIR_MAP[parts[2]]
    else:
        return None
    zh_dir = docs_root / "source_zh" / COMPONENTS_ROOT / category
    stems = _PUBLISHED_STEMS.get(zh_dir)
    if stems is None:
        stems = _PUBLISHED_STEMS[zh_dir] = {e for e in parse_toctree(zh_dir / "index.rst")[1] if e.endswith(".md")}
    if target.name not in stems:
        return None
    return f"/{lang}/components/{slugify(ZH_EN_DIR_MAP.get(category) or category)}/{slugify(target.stem)}/"


def rewrite_component_links(text: str, src: Path, docs_root: Path, commit: str) -> str:
    """Component docs link other component docs with plain relative .md targets. A target the
    site publishes becomes a link to its page; anything else goes to the source file on GitHub
    instead of a dead link."""

    def repl(m):
        label, target = m.group(1), m.group(2)
        decoded = unquote(target)
        if decoded.startswith(("http://", "https://", "mailto:", "#", "/")):
            return m.group(0)
        path, _, anchor = decoded.partition("#")
        resolved = (src.parent / path).resolve()
        suffix = f"#{anchor}" if anchor else ""
        page = component_page_for(resolved, docs_root) if path.endswith(".md") else None
        if page:
            return f"[{label}]({page}{suffix})"
        rel = posixpath.normpath(
            posixpath.join(posixpath.dirname(src.relative_to(docs_root).as_posix()), path))
        return f"[{label}](https://github.com/modelscope/twinkle/blob/{commit}/docs/{rel}{suffix})"

    return re.sub(r"\[([^\]]*)\]\(([^)\s]+)\)", repl, text)


def import_components(twinkle: Path, commit: str):
    """Publish the twinkle component reference as a version-less section.

    zh source is docs/source_zh/组件, en is docs/source_en/Components where a same-named
    file exists. URL slugs come from the en folder names (EN_ZH_DIR_MAP) and file stems.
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
# News / site data / assets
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
    """First 12 hex chars of the asset SHA-256, used for cache busting."""
    path = swift / "docs/v5/assets" / name
    if not path.is_file():
        fail(f"documentation asset missing: {path}")
    return sha256(path.read_bytes()).hexdigest()[:12]


def site_data(swift: Path, roots, commit: str):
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
            "commits": {"swift": commit, "twinkle": git_head(roots["twinkle"])}}
    (WEB_ROOT / "content" / "site-data.json").write_text(json.dumps(data, indent=2))
    print(f"[prepare-content] site-data: {count} registered model loaders, {models} listed models")


def copy_assets(swift: Path):
    dest = WEB_ROOT / "public" / "images"
    dest.mkdir(parents=True, exist_ok=True)
    # hero-feather webp variants are tracked in this repo (see .gitignore); do not
    # overwrite them from ms-swift.
    for name in ("wechat.png", "discord_qr.jpg", "banner.png"):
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
    # Documentation media (svg/gif/png/mp4) share this publish directory.
    assets = swift / "docs/v5/assets"
    copied = 0
    for pattern in ("*.svg", "*.gif", "*.png", "*.mp4"):
        for src in sorted(assets.glob(pattern)):
            shutil.copy2(src, diagrams / src.name)
            copied += 1
    if not copied:
        fail(f"no architecture diagrams under {assets}")
    print(f"[prepare-content] assets copied ({copied} diagrams)")


def version_tuple(version: str):
    """(major, minor, patch) of a version string such as 5.0.0.dev, or of a release tag."""
    m = re.match(r"(\d+)\.(\d+)\.(\d+)", version.removeprefix("v"))
    return tuple(map(int, m.groups())) if m else None


def package_version(tree: Path) -> str:
    m = re.search(r"__version__\s*=\s*['\"]([^'\"]+)['\"]", (tree / "swift" / "version.py").read_text())
    if not m:
        fail(f"__version__ not found in {tree / 'swift' / 'version.py'}")
    return m.group(1)


def docs_versions(swift: Path, spec: dict) -> list:
    """The published docs versions, newest first: `latest`, then every plain release tag
    >= MIN_DOCS_VERSION. `latest` follows main once main reaches that version; until then
    the development branch, read from the local working tree (ALLOW_DIRTY_SOURCES applies)."""
    url = spec["repo"]
    refs = remote_refs(url, "refs/heads/main", "refs/tags/*")
    main = refs.get("refs/heads/main")
    if not main:
        fail("ms-swift has no main branch")
    main_tree = release_tree(swift, url, "refs/heads/main", main, LATEST_PATHS)
    main_version = package_version(main_tree)
    if version_tuple(main_version) >= MIN_DOCS_VERSION:
        latest = {"id": LATEST_ID, "label": main_version, "ref": "main", "commit": main, "dir": main_tree,
                  "note": {"en": "Main branch", "zh": "main 分支"}}
    else:
        latest = {"id": LATEST_ID, "label": package_version(swift), "ref": spec["branch"], "commit": git_head(swift),
                  "dir": swift, "note": {"en": "Development version", "zh": "开发版本"}}
    releases = []
    for ref in refs:
        m = re.fullmatch(r"refs/tags/(v?(\d+)\.\d+\.\d+)", ref)
        if m and int(m.group(2)) >= MIN_DOCS_VERSION[0]:
            releases.append((version_tuple(m.group(1)), m.group(1), ref))
    releases.sort(reverse=True)
    tags = [
        {"id": name, "label": name, "ref": ref, "commit": refs[ref],
         "dir": release_tree(swift, url, ref, refs[ref], ("docs/v5",)),
         "note": {"en": "Release", "zh": "正式版"}}
        for _, name, ref in releases
    ]
    return [latest, *tags]


def publish(versions: list, release: dict):
    """Every docs version from its own source tree; the output is regenerated wholesale."""
    shutil.rmtree(DOCS_ROOT, ignore_errors=True)
    DOCS_ROOT.mkdir(parents=True)
    for section in ("webui", "services", "blog"):
        shutil.rmtree(WEB_ROOT / "content" / section, ignore_errors=True)
    for v in versions:
        Publisher(v["dir"], v["commit"], release, v["id"], v["id"] == LATEST_ID).run()


def main():
    roots, manifest = locate_sources()
    check_source("twinkle", roots["twinkle"], manifest["sources"]["twinkle"])
    release = manifest["release"]
    if release["twinkle"]:
        fail("this release publishes authored SWIFT pages, not automatic twinkle reference imports")
    versions = docs_versions(roots["swift"], manifest["sources"]["swift"])
    if len(versions) > MAX_DOCS_VERSIONS:
        fail(f"{len(versions)} docs versions exceed the {MAX_DOCS_VERSIONS} collection slots in source.config.ts")
    # Only the development branch is read from the working tree; main and tags are exported by commit.
    if versions[0]["dir"] == roots["swift"]:
        check_source("swift", roots["swift"], manifest["sources"]["swift"])
    for v in versions:
        print(f"[prepare-content] docs version {v['id']} ({v['ref']} @ {v['commit'][:9]}): {v['label']}")
    # content/ is generated, so a fresh CI checkout has no directory to write into yet.
    (WEB_ROOT / "content").mkdir(parents=True, exist_ok=True)
    (WEB_ROOT / "content" / "versions.json").write_text(
        json.dumps([{k: v for k, v in ver.items() if k != "dir"} for ver in versions], indent=2, ensure_ascii=False) + "\n"
    )
    publish(versions, release)
    latest = versions[0]
    # The component reference is version-less: every docs version links to the same section,
    # so it lives outside content/docs/<version>.
    import_components(roots["twinkle"], git_head(roots["twinkle"]))
    extract_news(latest["dir"])
    site_data(latest["dir"], roots, latest["commit"])
    copy_assets(latest["dir"])
    print("[prepare-content] done")


if __name__ == "__main__":
    main()
