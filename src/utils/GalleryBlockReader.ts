import { parseYaml } from 'obsidian';
import { ISourceConfig } from '../models/interfaces';
import { ViewBlockOptions, readViewOptions } from '../models/viewOptions';
import { ViewType } from '../models/viewTypes';
import { ParameterParser } from '../processors/ParameterParser';
import { GalleryYamlGenerator } from './GalleryYamlGenerator';

/** What the gallery builder edits: the sources, the view and its options */
export interface GalleryBuilderState {
    sources: Partial<ISourceConfig>[];
    viewType: ViewType;
    viewOptions: ViewBlockOptions;
}

export interface ReadGalleryBlock {
    state: GalleryBuilderState;
    /**
     * Saving from the builder changes more than the user edits: the block has comments, keys the
     * builder doesn't write, or the older `path:`/`urls:` form, which is saved in the `sources:` form.
     */
    rewritten: boolean;
}

/** A copy of parsed YAML with only plain values: dates (some YAML parsers make Date objects) become their day */
function plainCopy(value: unknown): unknown {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (Array.isArray(value)) return value.map(plainCopy);
    if (typeof value === 'object' && value !== null) {
        const copy: Record<string, unknown> = {};
        for (const [key, item] of Object.entries(value)) {
            if (item !== undefined) copy[key] = plainCopy(item);
        }
        return copy;
    }
    return value;
}

function sameValue(a: unknown, b: unknown): boolean {
    if (Array.isArray(a) || Array.isArray(b)) {
        return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
    }
    if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
        const aKeys = Object.keys(a);
        const bRecord = b as Record<string, unknown>;
        return aKeys.length === Object.keys(b).length
            && aKeys.every(key => key in bRecord && sameValue((a as Record<string, unknown>)[key], bRecord[key]));
    }
    return a === b;
}

/** Whether writing `state` back would change the block beyond what the builder shows */
function rewritesBlock(body: string, state: GalleryBuilderState): boolean {
    // Comments, whole-line or after a value, are lost
    if (/(^|\s)#/m.test(body)) return true;
    try {
        const before = plainCopy(parseYaml(body));
        const after = plainCopy(parseYaml(GalleryYamlGenerator.generateBody(state.sources, state.viewType, state.viewOptions)));
        return !sameValue(before, after);
    } catch {
        return true;
    }
}

/**
 * Reads a gallery block's content into the builder's state. Throws an Error with a message for
 * the user when the block can't be read (the builder can only edit a block that parses).
 */
export function readGalleryBlock(body: string): ReadGalleryBlock {
    const config = ParameterParser.parseYaml(body);
    const { type, options } = readViewOptions(config.view);
    const state: GalleryBuilderState = {
        // A copy, so the builder's changes don't reach the parsed config
        sources: plainCopy(config.sources ?? []) as Partial<ISourceConfig>[],
        viewType: type,
        viewOptions: options
    };
    return { state, rewritten: rewritesBlock(body, state) };
}
