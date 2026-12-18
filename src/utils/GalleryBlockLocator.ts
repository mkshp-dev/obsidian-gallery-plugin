/**
 * Finds the gallery code block to edit in a note's lines, and writes new content into it.
 * Works on plain lines, so the same code serves the editor and a note read from the vault.
 * Blocks are found the same way as for burning (see burnText).
 */
import { findGalleryBlocks, locateGalleryBlock, type GalleryBlockLocation } from '../services/burn/burnText';

/** A gallery block in a note: its fences' lines, its prefix ("> " in a callout) and its content */
export type GalleryBlock = GalleryBlockLocation & { body: string };

/** The gallery block that contains `line` (its fences included), if any */
export function findGalleryBlockAt(lines: string[], line: number): GalleryBlock | null {
    return findGalleryBlocks(lines).find(block => block.start <= line && line <= block.end) ?? null;
}

/**
 * The block a rendered gallery came from: the one with its source, nearest the line where
 * Obsidian says the gallery's section starts.
 */
export function findRenderedGalleryBlock(lines: string[], source: string, hintLine?: number): GalleryBlock | null {
    const found = locateGalleryBlock(lines, source, hintLine);
    return found ? findGalleryBlocks(lines).find(block => block.start === found.start) ?? null : null;
}

/**
 * Where `block` is now. The note may have changed since it was read: the block is found at the
 * same line, or else as the only block with the same content. Null when it was changed or removed,
 * or when identical blocks make it impossible to tell which one it was.
 */
export function relocateGalleryBlock(lines: string[], block: GalleryBlock): GalleryBlock | null {
    const same = (other: GalleryBlock) => other.prefix === block.prefix && other.body === block.body;
    const blocks = findGalleryBlocks(lines);
    const inPlace = blocks.find(other => other.start === block.start && same(other));
    if (inPlace) return inPlace;
    const matches = blocks.filter(same);
    return matches.length === 1 ? matches[0] : null;
}

/** New content for a block: each line of `body` with the block's prefix */
export function prefixBody(body: string, prefix: string): string[] {
    return body.replace(/\n$/, '').split('\n').map(line => prefix + line);
}

/** The note's lines with the content of `block` replaced by `body` (the fences stay as they are) */
export function replaceGalleryBlockBody(lines: string[], block: GalleryBlockLocation, body: string): string[] {
    return [
        ...lines.slice(0, block.start + 1),
        ...prefixBody(body, block.prefix),
        ...lines.slice(block.end)
    ];
}
