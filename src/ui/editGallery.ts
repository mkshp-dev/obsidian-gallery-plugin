import { App, Editor, MarkdownPostProcessorContext, MarkdownView, Notice, TFile } from 'obsidian';
import type GalleryPlugin from '../main';
import { GalleryBuilderModal } from './GalleryBuilderModal';
import { readGalleryBlock } from '../utils/GalleryBlockReader';
import {
    GalleryBlock,
    findGalleryBlockAt,
    findRenderedGalleryBlock,
    prefixBody,
    relocateGalleryBlock,
    replaceGalleryBlockBody
} from '../utils/GalleryBlockLocator';

const BLOCK_CHANGED = 'The gallery block changed while the builder was open, so it was not updated. Open the builder again to edit it.';
const CANT_FIND = 'Couldn\'t find this gallery\'s block in its note. Right-click inside the block and choose "Edit gallery".';

function editorLines(editor: Editor): string[] {
    return editor.getValue().split('\n');
}

/** The gallery block under the editor's cursor, if any */
export function galleryBlockAtCursor(editor: Editor): GalleryBlock | null {
    return findGalleryBlockAt(editorLines(editor), editor.getCursor().line);
}

/** Opens the builder on `block`, or says why the block can't be edited there */
function openBuilder(app: App, plugin: GalleryPlugin, block: GalleryBlock, save: (body: string) => Promise<boolean>): void {
    let read;
    try {
        read = readGalleryBlock(block.body);
    } catch (e) {
        new Notice(`This gallery block has an error, so the builder can't open it. Fix it in the note first: ${e instanceof Error ? e.message : String(e)}`);
        return;
    }
    new GalleryBuilderModal(app, plugin, null, { ...read, save }).open();
}

/** Writes through the editor, so the change can be undone like typing */
function saveInEditor(editor: Editor, block: GalleryBlock, body: string): boolean {
    const current = relocateGalleryBlock(editorLines(editor), block);
    if (!current) {
        new Notice(BLOCK_CHANGED);
        return false;
    }
    editor.replaceRange(
        prefixBody(body, current.prefix).join('\n') + '\n',
        { line: current.start + 1, ch: 0 },
        { line: current.end, ch: 0 }
    );
    return true;
}

/** Writes to the note's file, for a note that is not open in an editor (Reading view, an embedded note) */
async function saveInFile(app: App, file: TFile, block: GalleryBlock, body: string): Promise<boolean> {
    let saved = false;
    await app.vault.process(file, text => {
        const eol = text.includes('\r\n') ? '\r\n' : '\n';
        const lines = text.split(/\r?\n/);
        const current = relocateGalleryBlock(lines, block);
        if (!current) return text;
        saved = true;
        return replaceGalleryBlockBody(lines, current, body).join(eol);
    });
    if (!saved) new Notice(BLOCK_CHANGED);
    return saved;
}

/** "Edit gallery" in a note's editor: opens the builder on the block under the cursor */
export function editGalleryAtCursor(app: App, plugin: GalleryPlugin, editor: Editor): void {
    const block = galleryBlockAtCursor(editor);
    if (!block) {
        new Notice('Click inside a gallery block to edit it.');
        return;
    }
    openBuilder(app, plugin, block, body => Promise.resolve(saveInEditor(editor, block, body)));
}

/** The edit button on a rendered gallery: opens the builder on the block it was rendered from */
export function editRenderedGallery(app: App, plugin: GalleryPlugin, el: HTMLElement, ctx: MarkdownPostProcessorContext, source: string): void {
    const info = ctx.getSectionInfo(el);
    const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
    const block = file instanceof TFile && info
        ? findRenderedGalleryBlock(info.text.split(/\r?\n/), source, info.lineStart)
        : null;
    if (!block || !(file instanceof TFile)) {
        new Notice(CANT_FIND);
        return;
    }

    // Edit through the note's editor when it is open for editing (Live Preview or Source mode),
    // preferring the one this gallery is shown in
    const editing = app.workspace.getLeavesOfType('markdown')
        .map(leaf => leaf.view)
        .filter((view): view is MarkdownView => view instanceof MarkdownView && view.file?.path === file.path && view.getMode() === 'source')
        .sort((a, b) => Number(b.containerEl.contains(el)) - Number(a.containerEl.contains(el)));
    const editor = editing[0]?.editor;

    openBuilder(app, plugin, block, editor
        ? body => Promise.resolve(saveInEditor(editor, block, body))
        : body => saveInFile(app, file, block, body));
}
