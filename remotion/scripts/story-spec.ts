/**
 * Danh sách hình, kịch bản và dàn cảnh do Claude viết, cùng phần ghép thành project.json.
 * Claude chỉ viết nội dung và quyết định dàn cảnh; toạ độ, id, mã hình và lời thoại do code lắp vào.
 */
import { z } from 'zod'
import { ACTION_PRESETS, CAMERA_PRESETS, projectSchema, TRANSITIONS, type Project } from '../src/schema'
import { slug, type AssetType, type LibraryItem } from './library-lib'

export const NARRATOR = 'ke'
/** Phông giấy luôn dùng được cho cảnh mở đầu / kết. */
export const PAPER = 'paper'

/* ------------------------------------------------- danh sách hình cần có */

export const planSchema = z.object({
  title: z.string(),
  note: z.string().describe('điều người dùng cần biết; không có thì để rỗng'),
  elements: z.array(
    z.object({
      type: z.enum(['character', 'environment', 'prop']),
      key: z.string().describe('mã ngắn không dấu, ví dụ "rua" hoặc "bo-song"'),
      name: z.string().describe('tên tiếng Việt như trong truyện'),
      kind: z.enum(['human', 'creature', 'none']).describe('character: human = người hoặc dáng người, creature = con vật / sinh vật; loại khác: none'),
      description: z.string().describe('mô tả hình để hoạ sĩ vẽ: tuổi, dáng, trang phục, màu, chi tiết nhận dạng'),
      similar: z.string().describe('mã hình trong kho dùng thay được; không có thì rỗng'),
      difference: z.string().describe('hình trong kho đó khác truyện ở đâu; rỗng nếu không có'),
    }),
  ),
})

export type Element = Omit<z.infer<typeof planSchema>['elements'][number], 'type'> & {
  type: AssetType
  /** mã hình được chọn dùng cho truyện này (sau khi duyệt) */
  asset?: string
  /** mã hình đã vẽ mới cho mục này, để chạy lại không vẽ lần hai */
  created?: string
}
export type Plan = { note: string; elements: Element[] }

/** Chuẩn hoá mã, bỏ gợi ý không có thật trong kho, giới hạn số lượng. */
export function cleanPlan(raw: unknown, library: LibraryItem[]) {
  const data = planSchema.parse(raw)
  const taken = new Set([NARRATOR, PAPER])
  const elements: Element[] = []
  for (const e of data.elements) {
    if (e.type === 'environment' && e.similar === PAPER) continue
    let key = slug(e.key) || slug(e.name) || `hinh-${elements.length + 1}`
    while (taken.has(key)) key += '-2'
    taken.add(key)
    const similar = library.some((i) => i.type === e.type && i.id === e.similar) ? e.similar : ''
    const kind = e.type !== 'character' ? 'none' : e.kind === 'creature' ? 'creature' : 'human'
    elements.push({ ...e, key, kind, similar, difference: similar ? e.difference : '' })
  }
  if (!elements.some((e) => e.type === 'character')) throw new Error('Không tìm thấy nhân vật nào trong truyện. Hãy kể rõ hơn.')
  return { title: data.title, plan: { note: data.note, elements } }
}

/* -------------------------------------------------------------- kịch bản */

export type Script = {
  title: string
  note: string
  moral: string
  narratorVoice: string
  characters: { key: string; name: string; voice: string; asset: string }[]
  /** label: nhãn thời gian / địa điểm hiện ở góc trên trái đầu cảnh ("NĂM 1718"); rỗng nếu không có */
  scenes: { setting: string; summary: string; label?: string; props: string[]; lines: { speaker: string; text: string }[] }[]
}

const oneOf = (values: string[]) => (values.length ? z.enum(values as [string, ...string[]]) : z.string())

/** Schema gửi cho Claude: chỉ được chọn đúng những hình đã duyệt. */
export const scriptSchema = (characters: string[], settings: string[], props: string[]) =>
  z.object({
    title: z.string(),
    note: z.string().describe('điều người dùng cần biết; không có thì để rỗng'),
    moral: z.string().describe('bài học một câu; không có thì để rỗng'),
    narratorVoice: z.string(),
    characters: z.array(z.object({ key: oneOf(characters), name: z.string(), voice: z.string() })),
    scenes: z.array(
      z.object({
        setting: oneOf(settings),
        summary: z.string().describe('chuyện gì xảy ra trong cảnh'),
        label: z.string().describe('nhãn ngắn ở góc màn hình khi đổi mốc thời gian hoặc địa điểm, viết HOA, ví dụ "NĂM 1718", "12 NĂM TRƯỚC", "NỘI VỤ PHỦ"; cảnh không đổi mốc thì để rỗng'),
        props: z.array(oneOf(props)),
        lines: z.array(z.object({ speaker: z.string().describe(`key nhân vật, hoặc "${NARRATOR}" là người kể`), text: z.string() })),
      }),
    ),
  })

const looseScript = z.object({
  title: z.string(),
  note: z.string().default(''),
  moral: z.string(),
  narratorVoice: z.string(),
  characters: z.array(z.object({ key: z.string(), name: z.string(), voice: z.string() })),
  scenes: z.array(
    z.object({
      setting: z.string(),
      summary: z.string(),
      label: z.string().default(''),
      props: z.array(z.string()),
      lines: z.array(z.object({ speaker: z.string(), text: z.string() })),
    }),
  ),
})

const assetsOf = (plan: Plan, type: AssetType) => plan.elements.filter((e) => e.type === type).flatMap((e) => (e.asset ? [e.asset] : []))
export const settingsOf = (plan: Plan) => [...new Set([...assetsOf(plan, 'environment'), PAPER])]
export const propsOf = (plan: Plan) => [...new Set(assetsOf(plan, 'prop'))]

/** Nhân vật lấy theo danh sách đã duyệt (Claude / người dùng chỉ đổi tên và giọng); bỏ câu rỗng. */
export function cleanScript(raw: unknown, plan: Plan, defaultVoice: string): Script {
  const script = looseScript.parse(raw)
  const written = new Map(script.characters.map((c) => [c.key, c]))
  const characters = plan.elements
    .filter((e) => e.type === 'character' && e.asset)
    .map((e) => ({ key: e.key, name: written.get(e.key)?.name || e.name, voice: written.get(e.key)?.voice || defaultVoice, asset: e.asset! }))
  const speakers = new Set([NARRATOR, ...characters.map((c) => c.key)])
  const settings = settingsOf(plan)
  const props = propsOf(plan)
  const scenes = script.scenes.map((s) => ({
    setting: settings.includes(s.setting) ? s.setting : PAPER,
    summary: s.summary,
    label: s.label.trim().slice(0, 40),
    props: [...new Set(s.props)].filter((p) => props.includes(p)),
    lines: s.lines.map((l) => ({ speaker: l.speaker, text: l.text.trim() })).filter((l) => l.text && speakers.has(l.speaker)),
  }))
  if (!scenes.length) throw new Error('Kịch bản chưa có cảnh nào')
  return { ...script, characters, scenes }
}

/* --------------------------------------------------------------- dàn cảnh */

export const stagingSchema = (props: string[]) =>
  z.object({
    scenes: z.array(
      z.object({
        transition: z.enum(TRANSITIONS).describe('hiệu ứng khi vào cảnh'),
        shots: z.array(
          z.object({
            preset: z.enum(CAMERA_PRESETS),
            line: z.number().describe('góc máy bắt đầu ở câu thoại thứ mấy (từ 0); -1 = đầu cảnh'),
            target: z.string().describe('key nhân vật hoặc mã đạo cụ cần nhìn; rỗng = toàn cảnh'),
          }),
        ),
        characters: z.array(
          z.object({
            key: z.string(),
            x: z.number().describe('vị trí ngang 150..1770, cách nhau ít nhất 280'),
            facing: z.enum(['left', 'right']),
            mood: z.enum(['neutral', 'happy', 'sad', 'angry', 'surprised', 'confused']),
            enter: z.enum(['none', 'left', 'right']).describe('đi vào từ mép nào'),
            actions: z.array(z.object({ preset: z.enum(ACTION_PRESETS), line: z.number(), duration: z.number() })),
          }),
        ),
        props: z.array(z.object({ asset: oneOf(props), x: z.number() })),
      }),
    ),
  })
export type Staging = z.infer<ReturnType<typeof stagingSchema>>

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min))
const SUBTITLE_COLORS = ['#e0a458', '#a3bd7b', '#e58a70', '#f2c14e', '#8fb8d8', '#c9a0dc']
const BUILTIN_Y: Record<string, number> = {}

/**
 * propHeights: chiều cao đạo cụ trong kho, để biết vật nhỏ (đặt trước nhân vật) hay vật lớn (đặt sau).
 * heights: chiều cao con vật (theo mã hình); con thấp đứng cao hơn trên sân để phụ đề không che.
 */
export function assemble(
  id: string, script: Script, staging: Staging, propHeights: Record<string, number>, heights: Record<string, number> = {},
): Project {
  const cast = {
    [NARRATOR]: { name: 'Người kể', voice: script.narratorVoice, color: '#e9cf9d' },
    ...Object.fromEntries(
      script.characters.map((c, i) => [
        c.key,
        { name: c.name, character: c.asset, voice: c.voice, color: SUBTITLE_COLORS[i % SUBTITLE_COLORS.length] },
      ]),
    ),
  }
  const known = new Set(script.characters.map((c) => c.key))
  const floor = (key: string) => {
    const height = heights[script.characters.find((c) => c.key === key)!.asset]
    return height && height < 300 ? 890 : 960
  }
  const isSmall = (asset: string) => (propHeights[asset] ?? Infinity) < 220

  const scenes = script.scenes.map((scene, s) => {
    const plan = staging.scenes[s]
    const last = scene.lines.length - 1
    const at = (line: number) => (line < 0 || last < 0 ? 0 : { line: Math.round(clamp(line, 0, last)) })

    const actors = [...new Map((plan?.characters ?? []).filter((c) => known.has(c.key)).map((c) => [c.key, c])).values()]
    // ai nói trong cảnh thì phải có mặt
    for (const speaker of new Set(scene.lines.map((l) => l.speaker)))
      if (known.has(speaker) && !actors.some((a) => a.key === speaker))
        actors.push({ key: speaker, x: 300 + actors.length * 320, facing: 'right', mood: 'neutral', enter: 'none', actions: [] })

    const props = scene.props.map((asset) => ({
      id: asset,
      asset,
      position: {
        x: clamp(plan?.props.find((p) => p.asset === asset)?.x ?? 1400, 150, 1770),
        y: BUILTIN_Y[asset] ?? (isSmall(asset) ? 975 : 930),
      },
      ...(isSmall(asset) && { order: 'front' as const }),
    }))
    const targets = new Set<string>([...actors.map((a) => a.key), ...scene.props])
    const shots = (plan?.shots ?? []).map((shot) => ({
      preset: shot.preset,
      at: at(shot.line),
      ...(targets.has(shot.target) && { target: shot.target }),
    }))

    const titles = [
      ...(s === 0 ? [{ kind: 'chapter' as const, text: script.title, at: 0.6, duration: 3 }] : []),
      ...(scene.label ? [{ kind: 'chapter' as const, text: scene.label, at: s === 0 ? 4 : 0.4, duration: 3 }] : []),
      ...(s === script.scenes.length - 1 && script.moral && last >= 0
        ? [{ kind: 'moral' as const, text: script.moral, at: { line: last, edge: 'end' as const }, duration: 3.5 }]
        : []),
    ]

    return {
      id: `canh-${s + 1}`,
      environment: scene.setting,
      ...(s > 0 && { transition: { type: plan?.transition ?? 'paperWipe', duration: 0.9 } }),
      ...(s === script.scenes.length - 1 && script.moral && { tail: 4 }),
      characters: actors.map((a) => {
        const x = clamp(a.x, 150, 1770)
        const y = floor(a.key)
        return {
          id: a.key,
          position: { x, y },
          facing: a.facing,
          mood: a.mood,
          ...(a.enter !== 'none' && { from: { x: a.enter === 'left' ? -300 : 2200, y }, moveDuration: 3 }),
          actions: a.actions.map((x) => ({ preset: x.preset, at: at(x.line), duration: clamp(x.duration, 0.5, 8) })),
        }
      }),
      props,
      shots: shots.length ? shots : [{ preset: 'staticWide' as const }],
      lines: scene.lines,
      titles,
      sfx: [],
    }
  })

  return projectSchema.parse({
    version: 1,
    project: { id, title: script.title },
    cast,
    music: { file: 'assets/audio/music.wav', volume: 0.35 },
    scenes,
  })
}
