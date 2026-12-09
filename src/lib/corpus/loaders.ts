import { parse as parseYaml } from 'yaml';
import { isTsv, isUsfm } from '../burrito/flavors';
import {
  academyEntries,
  academyFile,
  audioEntries,
  bookKeys,
  imageKeys,
  imageStemKeys,
  movementKeys,
  storyHelpsKey,
  storyKeys,
  wordKeys,
  type AcademyEntry,
  type AudioEntry,
} from './layout';
import type { Library } from './library';
import type { BurritoReader } from './source';
import { compareText } from '../order';
import { academyArticleId } from './links';
import { parseStory, type ParsedStory } from './stories';
import type { Entry } from './tables';
import {
  helpsFromIndex,
  indexHelps,
  noteRows,
  touchesChapters,
  type HelpsIndex,
  type HelpsReference,
  questionRows,
  wordLinkRows,
  type NoteRow,
  type QuestionRow,
  type WordLinkRow,
} from './tsv';
import { indexUsfmChapters, parseUsfm, usfmFromIndex, type UsfmBook, type UsfmChapterIndex } from './usfm';
import type { AcademySection, ManualEntry, MovementSectionId } from './types';

export type RawArticle = {
  readonly path: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly body: string;
  readonly related: readonly string[];
};

export type RawMovements = ReadonlyMap<MovementSectionId, string>;

async function readTextBook(reader: BurritoReader, book: string): Promise<UsfmBook | undefined> {
  const key = bookKeys(reader, isUsfm).get(book);
  return key === undefined ? undefined : parseUsfm(await reader.read(key));
}

function chaptersKey(chapters: ReadonlySet<number>): string {
  return [...chapters].sort((left, right) => left - right).join(',');
}

function usfmIndex(library: Library, entry: Entry, book: string): Promise<UsfmChapterIndex | undefined> {
  return library.cached(entry, `usfm:${book}#index`, async (reader) => {
    const key = bookKeys(reader, isUsfm).get(book);
    return key === undefined ? undefined : indexUsfmChapters(await reader.read(key));
  });
}

export function textChapters(
  library: Library,
  entry: Entry,
  book: string,
  chapters: ReadonlySet<number>,
): Promise<UsfmBook | undefined> {
  return library.cached(entry, `usfm:${book}@${chaptersKey(chapters)}`, async () => {
    const index = await usfmIndex(library, entry, book);
    return index === undefined ? undefined : parseUsfm(usfmFromIndex(index, chapters));
  });
}

export async function textBookOnce(
  library: Library,
  entry: Entry,
  book: string,
): Promise<UsfmBook | undefined> {
  return readTextBook(await library.reader(entry), book);
}

async function helpsText(library: Library, entry: Entry, book: string): Promise<string | undefined> {
  const reader = await library.reader(entry);
  const key = bookKeys(reader, isTsv).get(book);
  return key === undefined ? undefined : reader.read(key);
}

export async function bookNotesOnce(
  library: Library,
  entry: Entry,
  book: string,
): Promise<readonly NoteRow[]> {
  return noteRows((await helpsText(library, entry, book)) ?? '');
}

type HelpsKind = 'notes' | 'links' | 'questions';

type HelpsSource = { readonly index: HelpsIndex } | { readonly text: string };

function chapterHelps<Row extends { readonly reference: HelpsReference }>(
  library: Library,
  entry: Entry,
  book: string,
  chapters: ReadonlySet<number>,
  kind: HelpsKind,
  rows: (text: string) => Row[],
): Promise<readonly Row[]> {
  return library.cached(entry, `${kind}:${book}@${chaptersKey(chapters)}`, async () => {
    const source = await library.cached(entry, `${kind}:${book}#index`, async (): Promise<HelpsSource> => {
      const text = (await helpsText(library, entry, book)) ?? '';
      const index = indexHelps(text);
      return index === undefined ? { text } : { index };
    });
    if ('index' in source) {
      return rows(helpsFromIndex(source.index, chapters));
    }
    const whole = await library.cached(entry, `${kind}:${book}`, async () => rows(source.text));
    return whole.filter((row) => touchesChapters(row.reference, chapters));
  });
}

export function chapterNotes(
  library: Library,
  entry: Entry,
  book: string,
  chapters: ReadonlySet<number>,
): Promise<readonly NoteRow[]> {
  return chapterHelps(library, entry, book, chapters, 'notes', noteRows);
}

export function chapterWordLinks(
  library: Library,
  entry: Entry,
  book: string,
  chapters: ReadonlySet<number>,
): Promise<readonly WordLinkRow[]> {
  return chapterHelps(library, entry, book, chapters, 'links', wordLinkRows);
}

export function chapterQuestions(
  library: Library,
  entry: Entry,
  book: string,
  chapters: ReadonlySet<number>,
): Promise<readonly QuestionRow[]> {
  return chapterHelps(library, entry, book, chapters, 'questions', questionRows);
}

async function storyHelpsText(library: Library, entry: Entry): Promise<string> {
  const reader = await library.reader(entry);
  const key = storyHelpsKey(reader);
  return key === undefined ? '' : reader.read(key);
}

export function storyNoteRows(library: Library, entry: Entry): Promise<readonly NoteRow[]> {
  return library.cached(entry, 'story-notes', async () => noteRows(await storyHelpsText(library, entry)));
}

export function storyQuestionRows(library: Library, entry: Entry): Promise<readonly QuestionRow[]> {
  return library.cached(entry, 'story-questions', async () =>
    questionRows(await storyHelpsText(library, entry)),
  );
}

export function storyWordLinkRows(library: Library, entry: Entry): Promise<readonly WordLinkRow[]> {
  return library.cached(entry, 'story-links', async () => wordLinkRows(await storyHelpsText(library, entry)));
}

export function wordArticle(library: Library, entry: Entry, id: string): Promise<RawArticle | undefined> {
  return library.cached(entry, `word:${id}`, async (reader) => {
    const ingredient = wordKeys(reader).get(id);
    if (ingredient === undefined) {
      return undefined;
    }
    const text = await reader.read(ingredient.key);
    const heading = /^#\s+(.+)$/m.exec(text);
    const title = heading?.[1]?.trim() ?? id.split('/').at(-1) ?? id;
    return { path: ingredient.path, title, body: text, related: [] };
  });
}

type AcademyConfig = Readonly<Record<string, readonly string[]>>;

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function academyConfig(library: Library, entry: Entry, manual: string): Promise<AcademyConfig> {
  return library.cached(entry, `config:${manual}`, async (reader) => {
    const key = academyFile(reader, manual, 'config.yaml');
    if (key === undefined) {
      return {};
    }
    let parsed: unknown;
    try {
      parsed = parseYaml(await reader.read(key));
    } catch {
      return {};
    }
    if (typeof parsed !== 'object' || parsed === null) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).map(([slug, value]) => {
        const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
        return [slug, [...stringList(record.dependencies), ...stringList(record.recommended)]];
      }),
    );
  });
}

function academyEntry(library: Library, entry: Entry, id: string): Promise<AcademyEntry | undefined> {
  return library.cached(entry, `academy-entry:${id}`, async (reader) => academyEntries(reader).get(id));
}

export async function academyArticle(
  library: Library,
  entry: Entry,
  id: string,
): Promise<RawArticle | undefined> {
  const found = await academyEntry(library, entry, id);
  if (found === undefined) {
    return undefined;
  }
  const reader = await library.reader(entry);
  const config = await academyConfig(library, entry, found.manual);
  const pages = await Promise.all(found.bodyKeys.map((key) => reader.read(key)));
  const subtitle =
    found.subtitleKey === undefined ? undefined : (await reader.read(found.subtitleKey)).trim();
  const related = [...new Set(config[found.slug] ?? [])].flatMap(
    (slug) => academyArticleId(found.manual, slug) ?? [],
  );
  const article = {
    path: `${found.manual}/${found.slug}/01.md`,
    title: (await reader.read(found.titleKey)).trim(),
    body: pages.join('\n\n'),
    related,
  };
  return subtitle === undefined || subtitle === '' ? article : { ...article, subtitle };
}

type AcademyManual = ManualEntry & { readonly articles: readonly string[] };

const manualOrder: readonly string[] = ['intro', 'process', 'translate', 'checking'];

function manualRank(manual: string): number {
  const rank = manualOrder.indexOf(manual);
  return rank === -1 ? manualOrder.length : rank;
}

function academySection(manual: string, node: unknown, articles: string[]): AcademySection | undefined {
  if (typeof node !== 'object' || node === null) {
    return undefined;
  }
  const record = node as Record<string, unknown>;
  const article = typeof record.link === 'string' ? academyArticleId(manual, record.link) : undefined;
  if (article !== undefined) {
    articles.push(article);
  }
  const sections = academySections(manual, record.sections, articles);
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  return article === undefined ? { title, sections } : { title, article, sections };
}

function academySections(manual: string, nodes: unknown, articles: string[]): AcademySection[] {
  return Array.isArray(nodes)
    ? nodes.flatMap((node: unknown) => academySection(manual, node, articles) ?? [])
    : [];
}

export function academyManuals(library: Library, entry: Entry): Promise<readonly AcademyManual[]> {
  return library.cached(entry, 'academy-manuals', async (reader) => {
    const entries = [...academyEntries(reader).values()];
    const manuals = [...new Set(entries.map((item) => item.manual))];
    const found: AcademyManual[] = [];
    for (const manual of manuals) {
      const key = academyFile(reader, manual, 'toc.yaml');
      let toc: unknown;
      try {
        toc = key === undefined ? undefined : parseYaml(await reader.read(key));
      } catch {
        toc = undefined;
      }
      const root = typeof toc === 'object' && toc !== null ? (toc as Record<string, unknown>) : {};
      const listed: string[] = [];
      const sections = academySections(manual, root.sections, listed);
      const unlisted = entries
        .filter((item) => item.manual === manual && !listed.includes(item.id))
        .map((item) => item.id)
        .sort(compareText);
      const title = typeof root.title === 'string' && root.title.trim() !== '' ? root.title.trim() : manual;
      found.push({ manual, title, sections, articles: [...new Set([...listed, ...unlisted])] });
    }
    return found.sort((left, right) => manualRank(left.manual) - manualRank(right.manual));
  });
}

export function academyOrder(library: Library, entry: Entry): Promise<readonly string[]> {
  return library.cached(entry, 'academy-order', async () =>
    (await academyManuals(library, entry)).flatMap((manual) => manual.articles),
  );
}

export function stories(library: Library, entry: Entry): Promise<ReadonlyMap<number, ParsedStory>> {
  return library.cached(entry, 'stories', async (reader) => {
    const parsed = new Map<number, ParsedStory>();
    for (const [story, key] of storyKeys(reader)) {
      parsed.set(story, parseStory(story, await reader.read(key)));
    }
    return parsed;
  });
}

export function images(library: Library, entry: Entry): Promise<ReadonlyMap<string, string>> {
  return library.cached(entry, 'images', async (reader) => {
    const found = new Map<string, string>();
    for (const [name, key] of imageKeys(reader)) {
      found.set(name, reader.pathOf(key));
    }
    return found;
  });
}

export function imageStems(library: Library, entry: Entry): Promise<ReadonlyMap<string, string>> {
  return library.cached(entry, 'image-stems', async (reader) => {
    const found = new Map<string, string>();
    for (const [stem, key] of imageStemKeys(reader)) {
      found.set(stem, reader.pathOf(key));
    }
    return found;
  });
}

export function audioClips(
  library: Library,
  entry: Entry,
): Promise<readonly (AudioEntry & { path: string })[]> {
  return library.cached(entry, 'audio', async (reader) =>
    audioEntries(reader).map((clip) => ({ ...clip, path: reader.pathOf(clip.key) })),
  );
}

export function movements(library: Library, entry: Entry, story: number): Promise<RawMovements | undefined> {
  return library.cached(entry, `movements:${story}`, async (reader) => {
    const keys = movementKeys(reader).get(story);
    if (keys === undefined) {
      return undefined;
    }
    const sections = new Map<MovementSectionId, string>();
    for (const [section, key] of keys) {
      sections.set(section, await reader.read(key));
    }
    return sections;
  });
}

export function movementStories(library: Library, entry: Entry): Promise<readonly number[]> {
  return library.cached(entry, 'movement-stories', async (reader) => [...movementKeys(reader).keys()]);
}
