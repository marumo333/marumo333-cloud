#!/usr/bin/env node
/** アーキテクチャ図を中心の円で描き、条件の破線だけを GIF で流す。GitHub の README は図の plugin を実行しない。 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'docs/architecture');
const BG = '#f4f1ea';
const INK = '#1c2430';
const CARD = '#fffefb';
const DASH = '#b85a32';

const figures = [
	{
		name: 'self-improve-flow',
		w: 880,
		h: 640,
		frames: 8,
		scenes: [
			{
				cx: 440,
				cy: 320,
				orbit: 214,
				hub: ['人間がマージ'],
				nodes: [
					{ id: 'dc', lines: ['docs/decisions'] },
					{ id: 'bh', lines: ['features/slug'] },
					{ id: 'stop', lines: ['エージェントは', '自動起動しない'] },
					{ id: 'nofeat', lines: ['Feature 票は', '作らない'] },
					{ id: 'learn', lines: ['docs/learnings.md'] }
				],
				edges: [
					['hub', 'dc'],
					['hub', 'bh'],
					['hub', 'stop'],
					['hub', 'nofeat'],
					['hub', 'learn', { dash: true, label: '必要なとき' }]
				]
			}
		]
	},
	{
		name: 'audit-overview',
		w: 880,
		h: 680,
		frames: 1,
		scenes: [
			{
				cx: 440,
				cy: 340,
				orbit: 228,
				hub: ['監査', '親'],
				nodes: [
					{ id: 'in', lines: ['人間の依頼', 'features/slug'] },
					{ id: 'cm', lines: ['token効率化'] },
					{ id: 'pk', lines: ['packet'] },
					{ id: 'ct', lines: ['契約と', 'feature-gate'] },
					{ id: 'hk', lines: ['hooks'] },
					{ id: 'pr', lines: ['PR'] },
					{ id: 'hm', lines: ['人間マージ'] },
					{ id: 'wh', lines: ['正本'] }
				],
				edges: [
					['in', 'hub'],
					['hub', 'cm'],
					['hub', 'pk'],
					['hub', 'ct'],
					['hub', 'hk'],
					['hub', 'pr'],
					['pr', 'hm'],
					['hm', 'wh']
				]
			}
		]
	},
	{
		name: 'runtime-overview',
		w: 900,
		h: 780,
		frames: 8,
		scenes: [
			{
				cx: 450,
				cy: 390,
				orbit: 270,
				hub: ['親', 'grok-4.7-xhigh'],
				nodes: [
					{ id: 'imp', lines: ['検証は親', '重なるファイルも親'] },
					{ id: 'hook', lines: ['git hooks'] },
					{ id: 'par', lines: ['重ならないスライス', 'grok-4.7-xhigh'] },
					{ id: 'qry', lines: ['harness-query'] },
					{ id: 'pkt', lines: ['packet.canon deny'] },
					{ id: 'gate', lines: ['feature-gate'] },
					{ id: 'pol', lines: ['Rego'] },
					{ id: 'hm', lines: ['人間マージ', 'features/slug', 'docs/decisions'] }
				],
				edges: [
					['imp', 'hook'],
					['qry', 'pkt'],
					['gate', 'pol', { dash: true, label: '判定のみ' }],
					['hub', 'imp'],
					['hub', 'par'],
					['hub', 'qry'],
					['hub', 'gate'],
					['hub', 'hm']
				]
			}
		]
	},
	{
		name: 'review-overview',
		w: 900,
		h: 760,
		frames: 8,
		scenes: [
			{
				cx: 450,
				cy: 380,
				orbit: 220,
				hub: ['親', 'grok-4.7-xhigh'],
				nodes: [
					{ id: 'ask', lines: ['人間の依頼'], angle: -140 },
					{ id: 'impl', lines: ['実装'], angle: -100 },
					{ id: 'tsc', lines: ['tsc --noEmit'], angle: -55 },
					{ id: 'cls', lines: ['直す', '検討', '記録', '却下'], angle: 0 },
					{ id: 'stop', lines: ['停止'], angle: 55 },
					{ id: 'fg', lines: ['feature-gate'], angle: 105 },
					{ id: 'opa', lines: ['OPA判定'], angle: 155 },
					{ id: 'hm', lines: ['人間マージ'], angle: 200 },
					{ id: 'plan', lines: ['計画確認'], angle: -90, radius: 118 },
					{ id: 'extra', lines: ['追加席'], angle: 125, radius: 118 }
				],
				edges: [
					['ask', 'impl'],
					['impl', 'tsc'],
					['tsc', 'cls', { label: '緑' }],
					['tsc', 'impl', { label: '赤' }],
					['cls', 'stop'],
					['stop', 'fg'],
					['fg', 'opa'],
					['opa', 'hm'],
					['hub', 'impl'],
					['hub', 'plan', { dash: true }],
					['hub', 'extra', { dash: true }]
				]
			}
		]
	},
	{
		name: 'host-entry-as-is-to-be',
		w: 900,
		h: 640,
		frames: 8,
		scenes: [
			{
				kind: 'list',
				cx: 220,
				cy: 320,
				r: 190,
				title: '以前',
				items: ['clone', 'git hook', '.cursor/hooks.json', 'yaml が製品スラッグを名指し', '実行モデルは契約が指定']
			},
			{
				kind: 'list',
				cx: 680,
				cy: 320,
				r: 190,
				title: 'いま',
				items: ['クラウド起動', 'git clone', '起動時に初期化', 'cycle と docs', '実行モデルは grok-4.7-xhigh'],
				dashed: ['クラウドも手元も質問しない', '共有 yaml は grok-4.7-xhigh', 'CLAUDE.md は置かない']
			}
		]
	}
];

function measure(line, size) {
	let w = 0;
	for (const ch of line) w += ch.codePointAt(0) > 0xff ? size : size * 0.62;
	return w;
}

function cardAt(cx, cy, lines) {
	const size = 14;
	const w = Math.max(92, Math.ceil(Math.max(...lines.map((line) => measure(line, size))) + 28));
	const h = lines.length * 18 + 16;
	return { cx, cy, x: cx - w / 2, y: cy - h / 2, w, h, lines, kind: 'card' };
}

function place(scene) {
	const ring = scene.nodes.filter((node) => node.angle == null);
	const boxes = new Map();
	boxes.set('hub', { cx: scene.cx, cy: scene.cy, r: 58, lines: scene.hub, kind: 'hub' });
	ring.forEach((node, index) => {
		const a = -Math.PI / 2 + (index * 2 * Math.PI) / ring.length;
		boxes.set(node.id, cardAt(scene.cx + scene.orbit * Math.cos(a), scene.cy + scene.orbit * Math.sin(a), node.lines));
	});
	for (const node of scene.nodes) {
		if (node.angle == null) continue;
		const a = (node.angle * Math.PI) / 180;
		const r = node.radius ?? scene.orbit;
		boxes.set(node.id, cardAt(scene.cx + r * Math.cos(a), scene.cy + r * Math.sin(a), node.lines));
	}
	return boxes;
}

function inflate(box, pad) {
	if (box.kind === 'hub') {
		return { x: box.cx - box.r - pad, y: box.cy - box.r - pad, w: (box.r + pad) * 2, h: (box.r + pad) * 2 };
	}
	return { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
}

function hits(a, b) {
	return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function assertFit(name, w, h, boxes) {
	const ids = [...boxes.keys()];
	for (const id of ids) {
		const box = inflate(boxes.get(id), 4);
		if (box.x < 8 || box.y < 8 || box.x + box.w > w - 8 || box.y + box.h > h - 8) {
			throw new Error(`${name} の ${id} が枠の外`);
		}
	}
	for (let i = 0; i < ids.length; i += 1) {
		for (let j = i + 1; j < ids.length; j += 1) {
			if (hits(inflate(boxes.get(ids[i]), 6), inflate(boxes.get(ids[j]), 6))) {
				throw new Error(`${name} で ${ids[i]} と ${ids[j]} が重なる`);
			}
		}
	}
}

function boundary(box, toward) {
	const dx = toward.cx - box.cx;
	const dy = toward.cy - box.cy;
	if (box.kind === 'hub') {
		const len = Math.hypot(dx, dy) || 1;
		return { x: box.cx + (dx / len) * box.r, y: box.cy + (dy / len) * box.r };
	}
	const scale = Math.min(box.w / 2 / Math.abs(dx || 1e-6), box.h / 2 / Math.abs(dy || 1e-6));
	return { x: box.cx + dx * scale, y: box.cy + dy * scale };
}

function shorten(from, to, dist) {
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const len = Math.hypot(dx, dy) || 1;
	return { x: to.x - (dx / len) * dist, y: to.y - (dy / len) * dist };
}

function sceneOps(scene, boxes, frame, frames) {
	const ops = [{ op: 'orbit', cx: scene.cx, cy: scene.cy, r: scene.orbit }];
	for (const [fromId, toId, opt] of scene.edges) {
		const from = boxes.get(fromId);
		const to = boxes.get(toId);
		const start = boundary(from, to);
		const end = shorten(start, boundary(to, from), 9);
		const ang = Math.atan2(end.y - start.y, end.x - start.x);
		const tip = boundary(to, from);
		const a1 = ang + Math.PI - 0.42;
		const a2 = ang + Math.PI + 0.42;
		ops.push({
			op: 'edge',
			x1: start.x,
			y1: start.y,
			x2: end.x,
			y2: end.y,
			color: opt?.dash ? DASH : INK,
			dash: Boolean(opt?.dash),
			offset: opt?.dash ? frame * (15 / frames) : 0,
			head: [
				[tip.x, tip.y],
				[tip.x + Math.cos(a1) * 8, tip.y + Math.sin(a1) * 8],
				[tip.x + Math.cos(a2) * 8, tip.y + Math.sin(a2) * 8]
			]
		});
		if (opt?.label) {
			ops.push({
				op: 'text',
				x: (start.x + end.x) / 2 + Math.cos(ang + Math.PI / 2) * 12,
				y: (start.y + end.y) / 2 + Math.sin(ang + Math.PI / 2) * 12,
				size: 12,
				fill: DASH,
				line: opt.label
			});
		}
	}
	for (const box of boxes.values()) {
		if (box.kind === 'hub') {
			ops.push({ op: 'hub', cx: box.cx, cy: box.cy, r: box.r, lines: box.lines });
			continue;
		}
		ops.push({ op: 'card', x: box.x, y: box.y, w: box.w, h: box.h, lines: box.lines });
	}
	return ops;
}

const PAINTER = String.raw`
import json, sys
from PIL import Image, ImageDraw, ImageFont
job = json.load(sys.stdin)
font = {
    12: ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-microhei.ttc", 12),
    13: ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-microhei.ttc", 13),
    14: ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-microhei.ttc", 14),
}
def rgb(value):
    return tuple(int(value[i:i+2], 16) for i in (1, 3, 5))
def dashed(draw, x1, y1, x2, y2, color, offset):
    length = ((x2-x1)**2 + (y2-y1)**2) ** 0.5 or 1
    ux, uy = (x2-x1)/length, (y2-y1)/length
    pos = -offset
    on = True
    while pos < length:
        nxt = min(length, pos + (8 if on else 7))
        if on and nxt > 0 and pos < length:
            a = max(0, pos)
            b = max(0, nxt)
            draw.line([(x1+ux*a, y1+uy*a), (x1+ux*b, y1+uy*b)], fill=color, width=2)
        pos = nxt
        on = not on
frames = []
for frame in job["frames"]:
    im = Image.new("RGB", (job["w"], job["h"]), rgb(job["bg"]))
    draw = ImageDraw.Draw(im)
    for op in frame:
        if op["op"] == "orbit":
            r = op["r"]
            draw.ellipse([op["cx"]-r, op["cy"]-r, op["cx"]+r, op["cy"]+r], outline=rgb("#e3dcd0"), width=2)
        elif op["op"] == "edge":
            color = rgb(op["color"])
            if op["dash"]:
                dashed(draw, op["x1"], op["y1"], op["x2"], op["y2"], color, op["offset"])
            else:
                draw.line([(op["x1"], op["y1"]), (op["x2"], op["y2"])], fill=color, width=2)
            draw.polygon([tuple(p) for p in op["head"]], fill=color)
        elif op["op"] == "text":
            draw.text((op["x"], op["y"]), op["line"], font=font[op["size"]], fill=rgb(op["fill"]), anchor="mm")
        elif op["op"] == "hub":
            r = op["r"]
            draw.ellipse([op["cx"]-r, op["cy"]-r, op["cx"]+r, op["cy"]+r], fill=rgb("#1c2430"))
            top = op["cy"] - (len(op["lines"]) - 1) * 8
            for i, line in enumerate(op["lines"]):
                draw.text((op["cx"], top + i * 16), line, font=font[13], fill=rgb(job["bg"]), anchor="mm")
        elif op["op"] == "card":
            draw.rounded_rectangle([op["x"], op["y"], op["x"]+op["w"], op["y"]+op["h"]], radius=12, fill=rgb("#fffefb"), outline=rgb("#1c2430"), width=2)
            top = op["y"] + op["h"] / 2 - (len(op["lines"]) - 1) * 9
            for i, line in enumerate(op["lines"]):
                draw.text((op["x"] + op["w"] / 2, top + i * 18), line, font=font[14], fill=rgb("#1c2430"), anchor="mm")
    frames.append(im)
frames[0].save(job["dest"], save_all=True, append_images=frames[1:], duration=200, loop=0, disposal=2)
`;

function listOps(scene, frame, frames) {
	const ops = [{ op: 'orbit', cx: scene.cx, cy: scene.cy, r: scene.r }];
	ops.push({ op: 'text', x: scene.cx, y: scene.cy - scene.r + 42, size: 14, fill: INK, line: scene.title });
	const rows = [...scene.items.map((line) => ({ line, dash: false })), ...(scene.dashed ?? []).map((line) => ({ line, dash: true }))];
	const top = scene.cy - ((rows.length - 1) * 28) / 2 + 8;
	rows.forEach((row, index) => {
		const y = top + index * 28;
		if (row.dash) {
			ops.push({
				op: 'edge',
				x1: scene.cx - 108,
				y1: y,
				x2: scene.cx - 78,
				y2: y,
				color: DASH,
				dash: true,
				offset: frame * (15 / frames),
				head: [
					[scene.cx - 78, y],
					[scene.cx - 86, y - 4],
					[scene.cx - 86, y + 4]
				]
			});
		}
		ops.push({ op: 'text', x: scene.cx + (row.dash ? 8 : 0), y, size: 14, fill: row.dash ? DASH : INK, line: row.line });
	});
	return ops;
}

function assertAll(fig) {
	const all = [];
	for (const scene of fig.scenes) {
		if (scene.kind === 'list') {
			const box = { kind: 'hub', cx: scene.cx, cy: scene.cy, r: scene.r, lines: [scene.title] };
			assertFit(fig.name, fig.w, fig.h, new Map([[scene.title, box]]));
			all.push([scene.title, box]);
			continue;
		}
		const boxes = place(scene);
		assertFit(fig.name, fig.w, fig.h, boxes);
		for (const [id, box] of boxes) all.push([`${id}@${scene.cx}`, box]);
	}
	for (let i = 0; i < all.length; i += 1) {
		for (let j = i + 1; j < all.length; j += 1) {
			if (hits(inflate(all[i][1], 6), inflate(all[j][1], 6))) {
				throw new Error(`${fig.name} で ${all[i][0]} と ${all[j][0]} が重なる`);
			}
		}
	}
}

function paint(fig) {
	assertAll(fig);
	const frames = [];
	for (let frame = 0; frame < fig.frames; frame += 1) {
		frames.push(
			fig.scenes.flatMap((scene) =>
				scene.kind === 'list' ? listOps(scene, frame, fig.frames) : sceneOps(scene, place(scene), frame, fig.frames)
			)
		);
	}
	execFileSync('python3', ['-c', PAINTER], {
		input: JSON.stringify({ w: fig.w, h: fig.h, bg: BG, dest: join(OUT, `${fig.name}.gif`), frames }),
		stdio: ['pipe', 'inherit', 'inherit']
	});
}

mkdirSync(OUT, { recursive: true });
for (const fig of figures) {
	paint(fig);
	console.log(fig.name);
}
