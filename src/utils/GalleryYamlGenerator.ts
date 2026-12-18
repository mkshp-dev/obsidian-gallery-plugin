import { ISourceConfig } from '../models/interfaces';
import { VIEW_OPTIONS, ViewBlockOptions } from '../models/viewOptions';
import { resolveViewType } from '../models/viewTypes';

/** Order the view options are written in */
const VIEW_OPTION_ORDER: (keyof ViewBlockOptions)[] = ['captions', 'frame', 'rowHeight', 'columnWidth', 'height', 'pattern', 'fit', 'gap', 'pagination', 'itemsPerPage', 'paginationPosition'];

/** Plain words YAML would read as something other than text */
const NON_STRING_WORDS = /^(true|false|yes|no|on|off|y|n|null|~)$/i;
const NUMBER_LIKE = /^[-+]?(\d[\d_]*(\.\d*)?|\.\d+)([eE][-+]?\d+)?$|^0x[0-9a-f]+$|^0o[0-7]+$|^[-+]?\.(inf|nan)$/i;

/**
 * A string as a YAML value: as it is when YAML reads it back unchanged, in double quotes otherwise
 * (a filename filter like `*.jpg` would be read as an alias, and `Trips: 2024` as a mapping).
 */
export function yamlString(value: string): string {
    const needsQuotes = value === ''
        || value !== value.trim()
        || /^[-?:,[\]{}#&*!|>'"%@`]/.test(value)
        || /: |:$| #|[\n\r\t]/.test(value)
        || NON_STRING_WORDS.test(value)
        || NUMBER_LIKE.test(value);
    // JSON strings are valid YAML double-quoted strings
    return needsQuotes ? JSON.stringify(value) : value;
}

/** A date filter as written in the block. YAML parsers that read dates as Date objects get the day back. */
function dateString(value: unknown): string {
    return value instanceof Date ? value.toISOString().slice(0, 10) : yamlString(String(value));
}

/** Collects the lines of one indented mapping, and writes its key only when it has any */
class Section {
    readonly lines: string[] = [];
    constructor(private readonly indent: string) {}

    value(key: string, value: string | number | boolean | undefined): void {
        if (value === undefined) return;
        this.lines.push(`${this.indent}${key}: ${typeof value === 'string' ? yamlString(value) : value}`);
    }

    date(key: string, value: unknown): void {
        if (value === undefined || value === null || value === '') return;
        this.lines.push(`${this.indent}${key}: ${dateString(value)}`);
    }

    list(key: string, values: unknown[] | undefined): void {
        if (!values || values.length === 0) return;
        this.lines.push(`${this.indent}${key}:`);
        for (const item of values) this.lines.push(`${this.indent}  - ${yamlString(String(item))}`);
    }

    sort(sort: { by?: string; order?: string } | undefined): void {
        if (!sort || (!sort.by && !sort.order)) return;
        this.lines.push(`${this.indent}sort:`);
        if (sort.by) this.lines.push(`${this.indent}  by: ${yamlString(sort.by)}`);
        if (sort.order) this.lines.push(`${this.indent}  order: ${yamlString(sort.order)}`);
    }

    nested(key: string, child: Section): void {
        if (child.lines.length === 0) return;
        this.lines.push(`${this.indent}${key}:`, ...child.lines);
    }
}

export class GalleryYamlGenerator {
    /** A whole gallery code block, with a blank line before it, ready to insert into a note */
    static generateYaml(
        sources: Partial<ISourceConfig>[],
        viewType: string,
        viewOptions: ViewBlockOptions = {}
    ): string {
        return '\n```obs-gallery\n' + this.generateBody(sources, viewType, viewOptions) + '```\n';
    }

    /** The lines inside a gallery code block, each ending in a newline */
    static generateBody(
        sources: Partial<ISourceConfig>[],
        viewType: string,
        viewOptions: ViewBlockOptions = {}
    ): string {
        if (!sources || sources.length === 0) {
            throw new Error('At least one source is required.');
        }

        const lines: string[] = ['sources:'];
        for (const source of sources) {
            if (!source.type) continue;
            lines.push(`  - type: ${source.type}`);
            lines.push(...this.sourceLines(source));
        }

        lines.push('view:', `  type: ${viewType}`);
        // Only options the view uses; others would be ignored with a warning under the gallery
        const type = resolveViewType(viewType);
        for (const key of VIEW_OPTION_ORDER) {
            const value = viewOptions[key];
            if (value === undefined || !VIEW_OPTIONS[key].views.includes(type)) continue;
            // itemsPerPage and paginationPosition only matter with pagination on. `pagination: false`
            // is kept, since it turns pagination off when the plugin setting turns it on.
            if ((key === 'itemsPerPage' || key === 'paginationPosition') && !viewOptions.pagination) continue;
            // A pattern is text; quoting keeps its `/` and spaces as written (JSON strings are valid YAML)
            lines.push(`  ${key}: ${key === 'pattern' ? JSON.stringify(value) : value}`);
        }

        return lines.map(line => line + '\n').join('');
    }

    /** The lines of one source after its `type:` line */
    private static sourceLines(source: Partial<ISourceConfig>): string[] {
        const out = new Section('    ');
        const filters = new Section('      ');

        switch (source.type) {
            case 'local':
                if (!source.path) throw new Error('Local source requires a path.');
                out.value('path', source.path);
                out.value('recursive', source.recursive);
                out.value('filenameFilter', source.filenameFilter || undefined);
                filters.date('modifiedAfter', source.filters?.modifiedAfter);
                filters.date('modifiedBefore', source.filters?.modifiedBefore);
                filters.value('maxSizeKb', source.filters?.maxSizeKb);
                filters.value('minSizeKb', source.filters?.minSizeKb);
                out.nested('filters', filters);
                out.value('limit', source.limit || undefined);
                out.sort(source.sort);
                break;
            case 'external': {
                const urls = (source.urls ?? []).filter(item =>
                    typeof item === 'string' ? item.trim() : item && typeof item.url === 'string' && item.url.trim());
                if (urls.length === 0) {
                    throw new Error('External source requires at least one URL.');
                }
                out.lines.push('    urls:');
                for (const item of urls) {
                    if (typeof item === 'string') {
                        out.lines.push(`      - ${yamlString(item.trim())}`);
                        continue;
                    }
                    out.lines.push(`      - url: ${yamlString(item.url.trim())}`);
                    if (item.caption && item.caption.trim()) {
                        out.lines.push(`        caption: ${JSON.stringify(item.caption.trim())}`);
                    }
                    if (item.video !== undefined) {
                        out.lines.push(`        video: ${item.video}`);
                    }
                }
                break;
            }
            case 'immich-share':
                if (!source.url) throw new Error('Immich share source requires a URL.');
                out.value('url', source.url.trim());
                out.value('password', source.password?.trim() || undefined);
                break;
            case 'immich':
                if (!source.connection) throw new Error('Immich authenticated source requires a connection.');
                out.value('connection', source.connection);
                if (source.filters?.isFavorite !== undefined) filters.value('isFavorite', source.filters.isFavorite);
                filters.list('albumIds', source.filters?.albumIds);
                filters.date('createdAfter', source.filters?.createdAfter);
                filters.date('createdBefore', source.filters?.createdBefore);
                filters.date('takenAfter', source.filters?.takenAfter);
                filters.date('takenBefore', source.filters?.takenBefore);
                filters.value('assetType', source.filters?.assetType);
                filters.list('tagIds', source.filters?.tagIds);
                filters.list('tags', source.filters?.tags);
                filters.list('personIds', source.filters?.personIds);
                filters.list('people', source.filters?.people);
                out.nested('filters', filters);
                out.value('limit', source.limit || undefined);
                out.sort(source.sort);
                break;
            case 'nextcloud':
                if (!source.connection) throw new Error('Nextcloud source requires a connection.');
                out.value('connection', source.connection);
                out.value('path', source.path || undefined);
                out.value('recursive', source.recursive);
                out.value('filenameFilter', source.filenameFilter || undefined);
                filters.date('modifiedAfter', source.filters?.modifiedAfter);
                filters.date('modifiedBefore', source.filters?.modifiedBefore);
                filters.value('maxSizeKb', source.filters?.maxSizeKb);
                filters.value('minSizeKb', source.filters?.minSizeKb);
                filters.list('mimeTypes', source.filters?.mimeTypes);
                out.nested('filters', filters);
                out.value('limit', source.limit || undefined);
                out.sort(source.sort);
                break;
            case 'nextcloud-share':
                if (!source.url) throw new Error('Nextcloud share source requires a URL.');
                out.value('url', source.url.trim());
                out.value('password', source.password?.trim() || undefined);
                out.value('recursive', source.recursive);
                out.value('filenameFilter', source.filenameFilter || undefined);
                filters.list('mimeTypes', source.filters?.mimeTypes);
                filters.value('minSizeKb', source.filters?.minSizeKb);
                filters.value('maxSizeKb', source.filters?.maxSizeKb);
                out.nested('filters', filters);
                out.value('limit', source.limit || undefined);
                out.sort(source.sort);
                break;
        }
        return out.lines;
    }
}
