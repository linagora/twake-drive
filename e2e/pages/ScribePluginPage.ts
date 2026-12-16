import type { Frame, Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { normalizeModel, type ScribeModel } from '../helpers/scribeModel'

const PLUGIN_URL = /\/sdkjs-plugins\/twake-scribe\//

// A sheet as the cases compare it: the text each cell shows from A1 to the
// last cell used, the formulas by address, and the selected cells
export interface SheetModel {
  sheet: string
  selection: string
  cells: string[][]
  formulas: Record<string, string>
}

export interface SheetChart {
  type: string
  title: string
  // The cells of the values of each series, as Ventes!$C$2:$C$5
  series: string[]
  from: { row: number; col: number }
  to: { row: number; col: number }
}

export interface ScribeContent {
  content: string
  target: string
  canReplace?: boolean
}

export interface ScribeApplied {
  skippedCells: number
}

interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** Where the selection is, in pixels of the editor frame */
export interface Geometry {
  selection: { rect: Box & { corners: number[][] }; hasText: boolean } | null
  viewer: Box | null
  page: Box | null
}

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Runs in the frame of the editor: selects what a spec of the harness names.
 *
 * A spec is one end, or two ends joined by `..`:
 * - `P<n>@<at>`: the n-th paragraph of the body, tables left out (1-based)
 * - `T<n>.C(<r>,<c>)@<at>`: the first paragraph of a cell of the n-th table
 * - `T<n>.C(<r>,<c>).P<m>@<at>`: the m-th paragraph of that cell
 * - `T<n>.full`: the whole table
 *
 * `<at>` is `start`, `end`, `mid`, `space` (after the first space) or an
 * offset in the text of the paragraph. From `start` to `end` of a paragraph,
 * the paragraph is taken whole, with a note or an image after its text; an
 * offset ends the selection at a character. One end alone is the cursor.
 */
export function selectInEditor(spec: string): {
  ok: boolean
  error?: string
} {
  const Api = (window as any).g_asc_plugins.api.getJsApi()
  const doc = Api.GetDocument()

  const parseEnd = (text: string): any => {
    let match = /^P(\d+)@(\w+)$/.exec(text)
    if (match) return { n: Number(match[1]), at: match[2] }
    match = /^T(\d+)\.C\((\d+),(\d+)\)(?:\.P(\d+))?@(\w+)$/.exec(text)
    if (match) {
      return {
        n: Number(match[1]),
        cell: { r: Number(match[2]), c: Number(match[3]) },
        paragraph: match[4] ? Number(match[4]) : null,
        at: match[5]
      }
    }
    match = /^T(\d+)\.full$/.exec(text)
    if (match) return { n: Number(match[1]), isFull: true }
    return null
  }
  const findNth = (type: string, n: number): any => {
    let seen = 0
    for (let i = 0; i < doc.GetElementsCount(); i += 1) {
      const element = doc.GetElement(i)
      if (element.GetClassType() === type) {
        seen += 1
        if (seen === n) return element
      }
    }
    return null
  }
  const getText = (paragraph: any): string =>
    paragraph.GetText({ Numbering: false }).replace(/[\r\n\t]+$/, '')
  const getOffset = (paragraph: any, at: string): number => {
    const text = getText(paragraph)
    if (/^\d+$/.test(at)) return Math.min(Number(at), text.length)
    if (at === 'end') return text.length
    if (at === 'mid') return Math.floor(text.length / 2)
    if (at === 'space') return text.indexOf(' ') + 1
    return 0
  }
  // A collapsed range at an offset of the text: each run gives the ranges of
  // its own characters, the positions of the document count the runs
  const makeCursor = (paragraph: any, offset: number): any => {
    let passed = 0
    for (let i = 0; i < paragraph.GetElementsCount(); i += 1) {
      const element = paragraph.GetElement(i)
      const type = element.GetClassType()
      if (!['run', 'hyperlink'].includes(type)) continue
      // A link has no GetText
      const text =
        type === 'run' ? element.GetText() : element.GetDisplayedText()
      const length = text.replace(/[\r\n]+$/, '').length
      if (offset <= passed + length) {
        return element.GetRange(offset - passed, offset - passed)
      }
      passed += length
    }
    return paragraph.GetRange(0, 0)
  }
  // The elements of a paragraph or a link: the builder gives nothing for an
  // element of a link that is not a run
  const getChildren = (element: any): any[] =>
    Array.from({ length: element.GetElementsCount() }, (_, i) =>
      element.GetElement(i)
    ).filter(Boolean)
  // The runs of a paragraph, those of its links included
  const getRuns = (paragraph: any): any[] =>
    getChildren(paragraph).flatMap(element => {
      const type = element.GetClassType()
      if (type === 'run') return [element]
      return type === 'hyperlink' ? getChildren(element) : []
    })
  // The cursor at an offset of the text, those of its links included: the
  // editor does not move it to a collapsed range it selects
  const placeCursor = (paragraph: any, offset: number): void => {
    let passed = 0
    for (const run of getRuns(paragraph)) {
      const length = run.GetText().replace(/[\r\n]+$/, '').length
      if (offset <= passed + length) {
        run.MoveCursorToPos(offset - passed)
        return
      }
      passed += length
    }
    makeCursor(paragraph, offset).Select()
  }
  const findCellContent = (end: any): any =>
    findNth('table', end.n)?.GetCell(end.cell.r, end.cell.c)?.GetContent() ??
    null

  const [startText, endText = startText] = spec.split('..')
  const start = parseEnd(startText)
  const end = parseEnd(endText)
  if (!start || !end) return { ok: false, error: `bad spec ${spec}` }

  if (start.isFull) {
    const table = findNth('table', start.n)
    if (!table) return { ok: false, error: `no table ${start.n}` }
    table.Select()
    return { ok: true }
  }

  const isSameCell =
    start.cell &&
    end.cell &&
    start.n === end.n &&
    start.cell.r === end.cell.r &&
    start.cell.c === end.cell.c
  // From a cell to another place, the cells are taken whole: the editor
  // stretches such a selection to whole cells anyway
  if (start.cell && !isSameCell) {
    const content = findCellContent(start)
    const startRange = content?.GetElement(0).GetRange()
    const endRange = end.cell
      ? findCellContent(end)
          ?.GetElement(findCellContent(end).GetElementsCount() - 1)
          .GetRange()
      : makeCursor(
          findNth('paragraph', end.n),
          getOffset(findNth('paragraph', end.n), end.at)
        )
    if (!startRange || !endRange)
      return { ok: false, error: `no cell for ${spec}` }
    startRange.ExpandTo(endRange).Select()
    return { ok: true }
  }
  if (!start.cell && end.cell) {
    const paragraph = findNth('paragraph', start.n)
    const content = findCellContent(end)
    if (!paragraph || !content)
      return { ok: false, error: `no end for ${spec}` }
    makeCursor(paragraph, getOffset(paragraph, start.at))
      .ExpandTo(content.GetElement(content.GetElementsCount() - 1).GetRange())
      .Select()
    return { ok: true }
  }

  // In the body, or in one cell: from a paragraph to another, the first
  // paragraph of the cell when the spec names none
  const findParagraph = (end_: any): any => {
    if (!end_.cell) return findNth('paragraph', end_.n)
    return findCellContent(end_)?.GetElement((end_.paragraph ?? 1) - 1) ?? null
  }
  const startParagraph = findParagraph(start)
  const endParagraph = findParagraph(end)
  if (!startParagraph || !endParagraph) {
    return { ok: false, error: `no paragraph for ${spec}` }
  }
  const startOffset = getOffset(startParagraph, start.at)
  const endOffset = getOffset(endParagraph, end.at)
  const isSameParagraph =
    startParagraph.GetInternalId() === endParagraph.GetInternalId()
  // From its start to its end, a paragraph is taken whole, with what follows
  // its text; an offset ends the selection at a character
  const isWholeParagraph =
    isSameParagraph && start.at === 'start' && end.at === 'end' && endOffset > 0
  if (isWholeParagraph) {
    startParagraph.GetRange().Select()
    return { ok: true }
  }
  if (isSameParagraph && startOffset === endOffset) {
    placeCursor(startParagraph, startOffset)
    return { ok: true }
  }
  makeCursor(startParagraph, startOffset)
    .ExpandTo(makeCursor(endParagraph, endOffset))
    .Select()
  return { ok: true }
}

/**
 * Runs in the frame of the editor: the document and its selection, in the
 * form `normalizeModel` makes stable
 */
function readEditor(): ScribeModel {
  const Api = (window as any).g_asc_plugins.api.getJsApi()
  const doc = Api.GetDocument()

  const readFlags = (textPr: any): any => {
    const flags: any = {}
    if (!textPr) return flags
    if (textPr.GetBold()) flags.b = 1
    if (textPr.GetItalic()) flags.i = 1
    if (textPr.GetStrikeout()) flags.s = 1
    if (textPr.GetUnderline()) flags.u = 1
    if (/courier|consolas|mono/i.test(textPr.GetFontFamily() ?? '')) {
      flags.code = 1
    }
    return flags
  }
  const readHyperlink = (hyperlink: any): any => {
    let text = ''
    let first = null
    for (let j = 0; j < hyperlink.GetElementsCount(); j += 1) {
      const run = hyperlink.GetElement(j)
      if (run.GetText() === '') continue
      text += run.GetText()
      first = first ?? run
    }
    if (text === '') return null
    // A link to a place of the document has no address: its anchor is the
    // bookmark it goes to
    const link = hyperlink.GetLinkedText()
    return {
      ...readFlags(first?.GetTextPr()),
      t: text,
      ...(link ? { link } : { anchor: JSON.parse(hyperlink.ToJSON()).anchor })
    }
  }
  const readRun = (element: any): any => {
    const type = element.GetClassType()
    if (type === 'hyperlink') return readHyperlink(element)
    if (type !== 'run' || element.GetText() === '') return null
    return { ...readFlags(element.GetTextPr()), t: element.GetText() }
  }
  const readList = (paragraph: any): any => {
    const numbering = paragraph.GetNumbering()
    if (!numbering) return null
    const label = paragraph.GetText({ Numbering: true }).split('\t')[0]
    return [numbering.GetLevelIndex(), label]
  }
  const readRuns = (paragraph: any): any[] => {
    const runs = []
    for (let i = 0; i < paragraph.GetElementsCount(); i += 1) {
      const run = readRun(paragraph.GetElement(i))
      if (run) runs.push(run)
    }
    return runs
  }
  const count = (json: string, pattern: RegExp): number =>
    json.match(pattern)?.length ?? 0
  interface JsonElement {
    type?: string
    name?: string
    drawingType?: string
    wrapType?: string
    docPr?: { descr?: string }
    content?: (string | JsonElement)[]
    footnotes?: JsonElement[]
  }
  const findElements = (element?: JsonElement): JsonElement[] =>
    (element?.content ?? []).filter(
      (item): item is JsonElement => typeof item === 'object'
    )
  // The plain text of an element of the JSON of a paragraph: a tab or a
  // line break is a space
  const readJsonText = (element?: JsonElement): string =>
    (element?.content ?? [])
      .map(item => {
        if (typeof item === 'string') return item
        if (['tab', 'break'].includes(item.type ?? '')) return ' '
        return ['run', 'hyperlink'].includes(item.type ?? '')
          ? readJsonText(item)
          : ''
      })
      .join('')
  // The images of the runs, those of links included
  const findDrawings = (element?: JsonElement): JsonElement[] =>
    findElements(element).flatMap(item => {
      if (item.type === 'paraDrawing') return [item]
      return ['run', 'hyperlink'].includes(item.type ?? '')
        ? findDrawings(item)
        : []
    })
  // Each image in its order, `inline` or the wrapping of a floating one,
  // when one of them floats
  const readWraps = (element?: JsonElement): string[] => {
    const drawings = findDrawings(element)
    if (drawings.every(({ drawingType }) => drawingType !== 'anchor')) return []
    return drawings.map(({ drawingType, wrapType }) =>
      drawingType === 'anchor' ? (wrapType ?? 'none') : 'inline'
    )
  }
  const readAlts = (element?: JsonElement): string[] => {
    const alts = findDrawings(element).map(({ docPr }) => docPr?.descr ?? '')
    return alts.some(alt => alt !== '') ? alts : []
  }
  // The JSON of a run holds the notes of its references, in their order
  const readNoteTexts = (element?: JsonElement): string[] =>
    findElements(element).flatMap(item => [
      ...(item.footnotes ?? []).map(note =>
        readJsonText(findElements(note)[0]).trim()
      ),
      ...readNoteTexts(item)
    ])
  // `normalizeModel` leaves out what is missing or counts 0
  const readParagraph = (paragraph: any): any => {
    const style = paragraph.GetStyle()?.GetName()
    const level = paragraph.GetOutlineLvl()
    const json = paragraph.ToJSON(false, false)
    const parsed = JSON.parse(json as string) as JsonElement & {
      pPr?: { sectPr?: unknown; shd?: unknown }
    }
    const { pPr } = parsed
    return {
      type: 'p',
      runs: readRuns(paragraph),
      style: style === 'Normal' ? null : style,
      lvl: typeof level === 'number' && level >= 0 ? level : null,
      list: readList(paragraph),
      images: paragraph.GetAllDrawingObjects().length,
      shapes: paragraph.GetAllShapes().length,
      wraps: readWraps(parsed),
      alts: readAlts(parsed),
      notes: count(json, /"type":"footnoteRef"/g),
      noteTexts: readNoteTexts(parsed),
      bookmarks: findElements(parsed)
        .filter(item => item.type === 'bookmarkStart')
        .map(item => item.name),
      pageBreaks: count(json, /"breakType":"page"/g),
      // The section properties of a note are in its own JSON: only the ones
      // of the paragraph tell that it ends a section
      section: pPr?.sectPr ? 1 : null,
      shade: pPr?.shd ? 1 : null
    }
  }
  // The editor gives a width in percent or in twentieths of a point, and a
  // side without a border as `none`
  const readWidth = (width?: { type: string; w: number }): string | null => {
    if (width?.type === 'pct') return `${width.w}%`
    if (width?.type === 'dxa') return `${width.w / 20}pt`
    return null
  }
  const hasBorders = (
    borders: Record<string, { value?: string }> = {}
  ): boolean =>
    Object.values(borders).some(
      ({ value }) => value !== undefined && value !== 'none'
    )
  interface LaidRow {
    trPr?: { gridBefore?: number }
    content: { tcPr?: { gridSpan?: number; vMerge?: string } }[]
  }
  const getStartColumns = (row: LaidRow): number[] => {
    let column = row.trPr?.gridBefore ?? 0
    return row.content.map(laid => {
      const start = column
      column += laid.tcPr?.gridSpan ?? 1
      return start
    })
  }
  const readTable = (table: any): any => {
    const { tblPr, content: layout } = JSON.parse(table.ToJSON() as string) as {
      tblPr?: {
        tblW?: { type: string; w: number }
        tblBorders?: Record<string, { value?: string }>
      }
      content: LaidRow[]
    }
    const columns = layout.map(getStartColumns)
    // A cell starts a merge when the cell under it continues it: the editor
    // marks the cells of a row it adds as starts
    const isContinued = (r: number, c: number): boolean => {
      const index = columns[r + 1]?.indexOf(columns[r][c]) ?? -1
      return layout[r + 1]?.content[index]?.tcPr?.vMerge === 'continue'
    }
    return {
      type: 'table',
      width: readWidth(tblPr?.tblW),
      borders: hasBorders(tblPr?.tblBorders) ? 1 : null,
      grid: layout.map((row, r) =>
        row.content.map((laid, c) => {
          const content = table.GetCell(r, c).GetContent()
          const blocks = []
          for (let i = 0; i < content.GetElementsCount(); i += 1) {
            const element = content.GetElement(i)
            if (element.GetClassType() === 'paragraph') {
              blocks.push(readParagraph(element))
            }
          }
          const cell: any = { blocks }
          const merge = laid.tcPr?.vMerge
          if (merge === 'continue') cell.vmerge = 'cont'
          else if (merge && isContinued(r, c)) cell.vmerge = 'master'
          if ((laid.tcPr?.gridSpan ?? 1) > 1) cell.hspan = laid.tcPr?.gridSpan
          return cell
        })
      )
    }
  }

  // Each paragraph, with where it is: the selection is told by the text it
  // covers, since the positions of the editor count the empty runs
  const located: { at: any; paragraph: any }[] = []
  const blocks = []
  for (let i = 0; i < doc.GetElementsCount(); i += 1) {
    const element = doc.GetElement(i)
    if (element.GetClassType() === 'paragraph') {
      located.push({ at: { block: blocks.length }, paragraph: element })
      blocks.push(readParagraph(element))
    }
    if (element.GetClassType() === 'table') {
      const block = blocks.length
      blocks.push(readTable(element))
      for (let r = 0; r < element.GetRowsCount(); r += 1) {
        for (let c = 0; c < element.GetRow(r).GetCellsCount(); c += 1) {
          const content = element.GetCell(r, c).GetContent()
          for (let p = 0; p < content.GetElementsCount(); p += 1) {
            const paragraph = content.GetElement(p)
            if (paragraph.GetClassType() !== 'paragraph') continue
            located.push({
              at: { block, cell: { r, c }, cellBlock: p },
              paragraph
            })
          }
        }
      }
    }
  }

  const MARK_CAP = 8
  const selection = doc.GetRangeBySelect()
  const selMarkup: any[] = []
  let selMarkupTruncated = false as boolean
  if (selection) {
    const selStart = selection.GetStartPos()
    const selEnd = selection.GetEndPos()
    const mark = (paragraph: any): string => {
      let text = ''
      let isOpen = false
      for (let i = 0; i < paragraph.GetElementsCount(); i += 1) {
        const run = paragraph.GetElement(i)
        if (run.GetClassType() !== 'run') continue
        const runText = run.GetText()
        for (let k = 0; k < runText.length; k += 1) {
          const position = run.GetRange(k, k).GetStartPos()
          const isIn = position >= selStart && position < selEnd
          if (isIn !== isOpen) text += isIn ? '«' : '»'
          isOpen = isIn
          text += runText[k]
        }
      }
      return isOpen ? `${text}»` : text
    }
    located.forEach(({ at, paragraph }) => {
      const range = paragraph.GetRange()
      if (range.GetEndPos() < selStart || range.GetStartPos() > selEnd) return
      if (selMarkup.length >= MARK_CAP) {
        selMarkupTruncated = true
        return
      }
      selMarkup.push({ at, text: mark(paragraph) })
    })
  }
  return {
    blocks,
    selText: selection ? selection.GetText() : null,
    selMarkup,
    ...(selMarkupTruncated && { selMarkupTruncated: true as const })
  }
}

/**
 * Runs in the frame of the editor: selects the cells of a spec in A1
 * notation, on a sheet named before a `!` (`Budget!B2:C5`)
 */
function selectInSheet(spec: string): { ok: boolean; error?: string } {
  const Api = (window as any).g_asc_plugins.api.getJsApi()
  const [name, address] = spec.includes('!') ? spec.split('!') : [null, spec]
  const sheet = name ? Api.GetSheet(name) : Api.GetActiveSheet()
  if (!sheet) return { ok: false, error: `No sheet ${name}` }
  sheet.SetActive()
  const range = sheet.GetRange(address)
  if (!range) return { ok: false, error: `No cells ${address}` }
  range.Select()
  return { ok: true }
}

/** Runs in the frame of the editor: a sheet, the active one by default */
function readSheetInEditor(name: string | null): SheetModel {
  const Api = (window as any).g_asc_plugins.api.getJsApi()
  const sheet = name ? Api.GetSheet(name) : Api.GetActiveSheet()
  const used = sheet.GetUsedRange()
  const rowCount = used.GetRow() - 1 + used.GetRowsCount()
  const columnCount = used.GetCol() - 1 + used.GetColumnsCount()
  const cells: string[][] = []
  const formulas: Record<string, string> = {}
  for (let row = 0; row < rowCount; row += 1) {
    cells.push([])
    for (let col = 0; col < columnCount; col += 1) {
      const cell = sheet.GetRangeByNumber(row, col)
      const formula = cell.GetFormula()
      cells[row].push(String(cell.GetText() ?? ''))
      if (typeof formula === 'string' && formula.startsWith('=')) {
        formulas[cell.GetAddress(false, false)] = formula
      }
    }
  }
  return {
    sheet: sheet.GetName(),
    selection: Api.GetSelection().GetAddress(false, false),
    cells,
    formulas
  }
}

/**
 * Drives the scribe plugin of the Document Server as Drive does, by its
 * messages, and reads the document from the editor
 */
export class ScribePluginPage {
  private lastGeometry: Geometry | null = null

  constructor(private readonly page: Page) {}

  private findPlugin(): Frame | null {
    return (
      this.page.frames().find(frame => PLUGIN_URL.test(frame.url())) ?? null
    )
  }

  private editor(): Frame {
    const editor = this.page.frame({ name: 'frameEditor' })
    if (!editor) throw new Error('No editor frame')
    return editor
  }

  private plugin(): Frame {
    const plugin = this.findPlugin()
    if (!plugin) throw new Error('No frame of the scribe plugin')
    return plugin
  }

  /** Opens a document in OnlyOffice and waits for the plugin */
  async open(appUrl: string, fileId: string): Promise<void> {
    await this.page.goto(`${appUrl}/#/onlyoffice/${fileId}`)
    // What the plugin tells Drive is kept here, and not given to Drive: its
    // panel would open
    await this.page.evaluate(() => {
      const messages: unknown[] = []
      Object.assign(window, { scribeMessages: messages })
      window.addEventListener(
        'message',
        event => {
          const { type } = (event.data ?? {}) as { type?: unknown }
          if (typeof type !== 'string' || !type.startsWith('twake-scribe:')) {
            return
          }
          messages.push(event.data)
          event.stopImmediatePropagation()
        },
        true
      )
    })
    await expect(this.page.locator('iframe[name="frameEditor"]')).toBeVisible({
      timeout: 90_000
    })
    // The editor gives the plugin its API when it starts it, some time after
    // its frame is there: the plugin then tells Drive it is ready
    await expect
      .poll(
        () =>
          this.page.evaluate(() =>
            (
              window as unknown as { scribeMessages: { type: string }[] }
            ).scribeMessages.some(({ type }) => type === 'twake-scribe:ready')
          ),
        { timeout: 90_000 }
      )
      .toBe(true)
    // The document is drawn once the editor has its builder
    await expect
      .poll(
        () =>
          this.editor()
            .evaluate(() => {
              const { api } = (
                window as unknown as {
                  g_asc_plugins: {
                    api: {
                      getJsApi: () => {
                        GetDocument?: () => unknown
                        GetActiveSheet?: () => unknown
                      }
                    }
                  }
                }
              ).g_asc_plugins
              const builder = api.getJsApi()
              return Boolean(
                builder.GetActiveSheet?.() ?? builder.GetDocument?.()
              )
            })
            .catch(() => false),
        { timeout: 60_000 }
      )
      .toBe(true)
  }

  /** Undoes every change made since the document was opened */
  async reset(): Promise<void> {
    await this.editor().evaluate(() => {
      // The editors of text and presentations are `editor`, all of them the
      // API of the plugins
      ;(
        window as unknown as {
          g_asc_plugins: { api: { asc_undoAllChanges: () => void } }
        }
      ).g_asc_plugins.api.asc_undoAllChanges()
    })
    await this.page.waitForTimeout(300)
  }

  /** Undoes the last change, as Ctrl+Z */
  async undo(): Promise<void> {
    await this.editor().evaluate(() => {
      // The editors of text and presentations are `editor`; the one of
      // spreadsheets undoes through the API of the plugins
      const { editor, g_asc_plugins } = window as unknown as {
        editor?: { Undo?: () => void }
        g_asc_plugins: { api: { asc_Undo: () => void } }
      }
      if (editor?.Undo) editor.Undo()
      else g_asc_plugins.api.asc_Undo()
    })
    await this.page.waitForTimeout(300)
  }

  /** Keys the user presses in the document, as Control+z */
  async press(keys: string[]): Promise<void> {
    for (const key of keys) {
      await this.editor().locator('#area_id').press(key)
      await this.page.waitForTimeout(300)
    }
  }

  async select(spec: string): Promise<void> {
    const result = await this.editor().evaluate(selectInEditor, spec)
    if (!result.ok) throw new Error(result.error)
    // The plugin reads a selection once it has settled, as after a user
    await this.page.waitForTimeout(700)
  }

  /** A message of Drive to the plugin, from the window that shows the editor */
  private async send(data: Record<string, unknown>): Promise<void> {
    const origin = new URL(this.page.url()).origin
    await this.plugin().evaluate(
      ({ data, origin }) => {
        window.dispatchEvent(
          new MessageEvent('message', {
            data,
            origin,
            source: window.parent.parent
          })
        )
      },
      { data, origin }
    )
  }

  // The geometries are kept for takeGeometry: the other takes drop them
  private async takeMessages(): Promise<{ type: string }[]> {
    const messages = await this.page.evaluate(() => {
      const holder = window as unknown as {
        scribeMessages: { type: string }[]
      }
      return holder.scribeMessages.splice(0)
    })
    for (const { type, ...geometry } of messages) {
      if (type === 'twake-scribe:geometry') {
        this.lastGeometry = geometry as unknown as Geometry
      }
    }
    return messages
  }

  /** The last geometry the plugin has sent since the previous takeGeometry */
  async takeGeometry(): Promise<Geometry | null> {
    await this.takeMessages()
    const geometry = this.lastGeometry
    this.lastGeometry = null
    return geometry
  }

  /** What the plugin gives Drive to work on, as when its button is clicked */
  async getContent(): Promise<ScribeContent> {
    await this.takeMessages()
    await this.send({ type: 'twake-scribe:getContent' })
    let found: ScribeContent | null = null
    await expect
      .poll(
        async () => {
          const messages = await this.takeMessages()
          const message = messages.find(
            ({ type }) => type === 'twake-scribe:content'
          )
          if (message) {
            const { type: _type, ...content } = message
            found = content as unknown as ScribeContent
          }
          return found !== null
        },
        { timeout: 15_000 }
      )
      .toBe(true)
    return found as unknown as ScribeContent
  }

  async selectCells(spec: string): Promise<void> {
    const result = await this.editor().evaluate(selectInSheet, spec)
    if (!result.ok) throw new Error(result.error)
    await this.page.waitForTimeout(700)
  }

  /**
   * Selects cells of the active sheet as a user does, by their address in
   * the name box: the editor tells the plugins, unlike a selection of its API
   */
  async typeCellName(address: string): Promise<void> {
    const nameBox = this.editor().locator('#ce-cell-name')
    await nameBox.fill(address)
    await nameBox.press('Enter')
    await this.page.waitForTimeout(700)
  }

  async readSheet(name: string | null = null): Promise<SheetModel> {
    return this.editor().evaluate(readSheetInEditor, name)
  }

  /** The cells and formulas of every sheet, without the selection */
  async readSheets(): Promise<Omit<SheetModel, 'selection'>[]> {
    const names = await this.editor().evaluate(() => {
      const Api = (window as any).g_asc_plugins.api.getJsApi()
      return (Api.GetSheets() as { GetName: () => string }[]).map(sheet =>
        sheet.GetName()
      )
    })
    const sheets = []
    for (const name of names) {
      const { selection: _selection, ...sheet } = await this.readSheet(name)
      sheets.push(sheet)
    }
    return sheets
  }

  /**
   * The editor reads the formulas typed in the cells in this language from
   * now on, as a user who chose it in its settings. By default it is the
   * language of the editor.
   */
  async useFormulaLanguage(lang: string): Promise<void> {
    await this.page.addInitScript(lang => {
      if (location.hostname.startsWith('onlyoffice.')) {
        localStorage.setItem('sse-settings-func-locale', lang)
      }
    }, lang)
  }

  /** The editor is busy for a while, as when it saves: it runs no command */
  async holdEditor(duration: number): Promise<void> {
    await this.editor().evaluate(duration => {
      const { api } = (
        window as unknown as {
          g_asc_plugins: {
            api: {
              incrementCounterLongAction: () => void
              decrementCounterLongAction: () => void
            }
          }
        }
      ).g_asc_plugins
      api.incrementCounterLongAction()
      setTimeout(() => api.decrementCounterLongAction(), duration)
    }, duration)
  }

  /** The charts of a sheet: their type, title and top-left cell */
  async readCharts(name: string | null = null): Promise<SheetChart[]> {
    return this.editor().evaluate(name => {
      const Api = (window as any).g_asc_plugins.api.getJsApi()
      const sheet = name ? Api.GetSheet(name) : Api.GetActiveSheet()
      return (sheet.GetAllCharts() as any[]).map(chart => {
        // Its anchor, and the last cell it covers once drawn
        const base = chart.Chart?.drawingBase
        const bounds = base?.boundsFromTo
        return {
          type: chart.GetChartType() as string,
          title: String(chart.GetTitle() ?? '').trim(),
          series: (chart.Chart?.getAllSeries?.() ?? []).map((serie: any) =>
            String(serie.val?.numRef?.f ?? '')
          ),
          from: { row: base?.from.row ?? -1, col: base?.from.col ?? -1 },
          to: { row: bounds?.to.row ?? -1, col: bounds?.to.col ?? -1 }
        }
      })
    }, name)
  }

  /**
   * Asks the plugin for a chart, as Drive does for an `insert_chart` call of
   * the assistant, and waits for it in the active sheet
   */
  async insertChart(chart: {
    chartType: string
    range?: string | null
    title?: string
  }): Promise<void> {
    const count = (await this.readCharts()).length
    await this.send({ type: 'twake-scribe:insertChart', ...chart })
    await expect
      .poll(async () => (await this.readCharts()).length, { timeout: 10_000 })
      .toBe(count + 1)
  }

  /**
   * Another selection the plugin gives Drive while its panel is open, or
   * null when it gives none in that time
   */
  async waitForSelection(timeout = 3_000): Promise<ScribeContent | null> {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const message = (await this.takeMessages()).find(
        ({ type }) => type === 'twake-scribe:selection'
      )
      if (message) {
        const { type: _type, ...content } = message
        return content as unknown as ScribeContent
      }
      await this.page.waitForTimeout(250)
    }
    return null
  }

  /** Asks the plugin to write an answer, without waiting for it */
  async sendAnswer(answerAction: string, text: string): Promise<void> {
    await this.send({
      type: 'twake-scribe:applyAnswer',
      answerAction,
      text,
      format: 'markdown'
    })
  }

  /**
   * Why the plugin tells Drive it wrote nothing or not all of an answer, or
   * null when it tells nothing in that time
   */
  async waitForNotApplied(timeout = 10_000): Promise<string | null> {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const message = (await this.takeMessages()).find(
        ({ type }) => type === 'twake-scribe:notApplied'
      ) as { reason?: string } | undefined
      if (message) return message.reason ?? ''
      await this.page.waitForTimeout(250)
    }
    return null
  }

  /** Merges cells of the active sheet over a text, as a note under data */
  async mergeCells(address: string, text: string): Promise<void> {
    await this.editor().evaluate(
      ({ address, text }) => {
        const Api = (window as any).g_asc_plugins.api.getJsApi()
        const range = Api.GetActiveSheet().GetRange(address)
        range.Merge(false)
        range.SetValue(text)
      },
      { address, text }
    )
  }

  /**
   * Writes an answer, and waits for the plugin to tell it is written: its
   * `twake-scribe:applied` message, null from a plugin that does not send it
   */
  async applyAnswer(
    answerAction: string,
    text: string,
    read: () => Promise<unknown> = () => this.read()
  ): Promise<ScribeApplied | null> {
    const before = JSON.stringify(await read())
    await this.takeMessages()
    await this.send({
      type: 'twake-scribe:applyAnswer',
      answerAction,
      text,
      format: 'markdown'
    })
    // Without the message, the document is read until it changes, then until
    // two reads agree
    let applied: ScribeApplied | null = null
    let last = before
    let isStable = false
    const deadline = Date.now() + 10_000
    while (!applied && !isStable && Date.now() < deadline) {
      await this.page.waitForTimeout(400)
      const message = (await this.takeMessages()).find(
        ({ type }) => type === 'twake-scribe:applied'
      )
      if (message) {
        const { type: _type, ...rest } = message
        applied = rest as unknown as ScribeApplied
      }
      const current = JSON.stringify(await read())
      isStable = current === last && current !== before
      last = current
    }
    return applied
  }

  async read(): Promise<ScribeModel> {
    return normalizeModel(await this.editor().evaluate(readEditor))
  }
}
