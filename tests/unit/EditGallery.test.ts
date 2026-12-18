import { parse } from 'yaml';
import {
    findGalleryBlockAt, findRenderedGalleryBlock, relocateGalleryBlock, replaceGalleryBlockBody
} from '../../src/utils/GalleryBlockLocator';
import { readGalleryBlock } from '../../src/utils/GalleryBlockReader';
import { GalleryYamlGenerator, yamlString } from '../../src/utils/GalleryYamlGenerator';
import { GalleryBuilderModal } from '../../src/ui/GalleryBuilderModal';
import type GalleryPlugin from '../../src/main';
import type { App } from 'obsidian';

const note = (text: string) => text.split('\n');

/** Reads a block and writes it straight back, as saving the builder without changes does */
const roundTrip = (body: string) => {
    const { state } = readGalleryBlock(body);
    return GalleryYamlGenerator.generateBody(state.sources, state.viewType, state.viewOptions);
};

describe('edit gallery: finding the block', () => {
    const lines = note([
        '# Trip',                      // 0
        '```obs-gallery',              // 1
        'sources:',                    // 2
        '  - type: local',             // 3
        '    path: A',                 // 4
        '```',                         // 5
        'text',                        // 6
        '> [!note]',                   // 7
        '> ```obs-gallery',            // 8
        '> sources:',                  // 9
        '>   - type: local',           // 10
        '>     path: B',               // 11
        '> ```'                        // 12
    ].join('\n'));

    test('finds the block under the cursor, fences included', () => {
        expect(findGalleryBlockAt(lines, 1)?.start).toBe(1);
        expect(findGalleryBlockAt(lines, 4)?.start).toBe(1);
        expect(findGalleryBlockAt(lines, 5)?.end).toBe(5);
        expect(findGalleryBlockAt(lines, 0)).toBeNull();
        expect(findGalleryBlockAt(lines, 6)).toBeNull();
    });

    test('finds a block in a callout without its "> " prefix', () => {
        const block = findGalleryBlockAt(lines, 10);
        expect(block?.prefix).toBe('> ');
        expect(block?.body).toBe('sources:\n  - type: local\n    path: B');
    });

    test('finds a rendered gallery by its source, inside a larger section', () => {
        const block = findRenderedGalleryBlock(lines, 'sources:\n  - type: local\n    path: B\n', 7);
        expect(block?.start).toBe(8);
    });

    test('writes new content between the fences, keeping a callout\'s prefix', () => {
        const block = findGalleryBlockAt(lines, 10)!;
        const out = replaceGalleryBlockBody(lines, block, 'sources:\n  - type: local\n    path: C\n');
        expect(out.slice(7)).toEqual(['> [!note]', '> ```obs-gallery', '> sources:', '>   - type: local', '>     path: C', '> ```']);
        expect(out.slice(0, 7)).toEqual(lines.slice(0, 7));
    });

    test('finds the block again after lines are added above it', () => {
        const block = findGalleryBlockAt(lines, 3)!;
        const moved = relocateGalleryBlock(['new line', 'another', ...lines], block);
        expect(moved?.start).toBe(3);
    });

    test('gives up when the block was changed, or identical blocks make it ambiguous', () => {
        const block = findGalleryBlockAt(lines, 3)!;
        const changed = [...lines];
        changed[4] = '    path: Z';
        expect(relocateGalleryBlock(changed, block)).toBeNull();

        const twice = note('```obs-gallery\npath: A\n```\n```obs-gallery\npath: A\n```');
        const first = findGalleryBlockAt(twice, 0)!;
        // In place it is still found...
        expect(relocateGalleryBlock(twice, first)?.start).toBe(0);
        // ...but once it moved, either copy could be it
        expect(relocateGalleryBlock(['x', ...twice], first)).toBeNull();
    });
});

describe('edit gallery: reading a block', () => {
    test('reads sources, view type and view options', () => {
        const { state, rewritten } = readGalleryBlock([
            'sources:',
            '  - type: local',
            '    path: Photos',
            '    recursive: false',
            'view:',
            '  type: justified',
            '  rowHeight: 180',
            '  captions: false'
        ].join('\n'));
        expect(state.sources).toEqual([{ type: 'local', path: 'Photos', recursive: false }]);
        expect(state.viewType).toBe('justified');
        expect(state.viewOptions).toEqual({ rowHeight: 180, captions: false });
        expect(rewritten).toBe(false);
    });

    test('a block the builder wrote reads back unchanged', () => {
        const body = GalleryYamlGenerator.generateBody([
            { type: 'local', path: 'Trips: 2024', filenameFilter: '*.jpg', filters: { modifiedAfter: '2025-01-01', minSizeKb: 10 }, sort: { by: 'modified', order: 'desc' }, limit: 5 },
            { type: 'external', urls: ['https://example.com/a.jpg', { url: 'https://example.com/b.mp4', caption: 'Say "hi"', video: true }] },
            { type: 'immich', connection: 'home', filters: { albumIds: ['a1'], tagIds: ['t1'], people: ['Ann'], isFavorite: true }, sort: { by: 'createdAt', order: 'asc' } },
            { type: 'nextcloud-share', url: 'https://cloud.example.com/s/T', recursive: false, filters: { mimeTypes: ['image/png'] } }
        ], 'masonry', { columnWidth: 200, pagination: false });
        const { state, rewritten } = readGalleryBlock(body);
        expect(rewritten).toBe(false);
        expect(GalleryYamlGenerator.generateBody(state.sources, state.viewType, state.viewOptions)).toBe(body);
    });

    test('values YAML would misread are quoted, and parse back as written', () => {
        for (const value of ['*.jpg', 'Trips: 2024', 'Photos #2', 'true', '42', '', ' padded', '- dash', 'plain/path', 'https://x.org/a.jpg']) {
            expect(parse(`key: ${yamlString(value)}`)).toEqual({ key: value });
        }
        expect(yamlString('plain/path')).toBe('plain/path');
    });

    test('keeps what the builder has no field for: video flags, share recursion, pagination off', () => {
        const body = [
            'sources:',
            '  - type: external',
            '    urls:',
            '      - url: https://example.com/clip',
            '        video: true',
            '  - type: nextcloud-share',
            '    url: https://cloud.example.com/s/T',
            '    recursive: false',
            'view:',
            '  type: thumbnail',
            '  pagination: false'
        ].join('\n');
        expect(readGalleryBlock(body).rewritten).toBe(false);
        expect(parse(roundTrip(body))).toEqual(parse(body));
    });

    test('an Immich source without filters gets no empty filters key', () => {
        const out = GalleryYamlGenerator.generateBody([{ type: 'immich', connection: 'home', filters: {} }], 'masonry');
        expect(out).not.toContain('filters');
    });

    test('says the block is rewritten when saving would drop comments or unknown keys', () => {
        expect(readGalleryBlock('# my trip\nsources:\n  - type: local\n    path: A').rewritten).toBe(true);
        expect(readGalleryBlock('sources:\n  - type: local\n    path: A  # main folder').rewritten).toBe(true);
        expect(readGalleryBlock('sources:\n  - type: local\n    path: A\n    pth: typo').rewritten).toBe(true);
        expect(readGalleryBlock('sources:\n  - type: local\n    path: A\nview:\n  type: masonry\n  itemPerPage: 3').rewritten).toBe(true);
    });

    test('reads the older path: form as a local source', () => {
        const { state, rewritten } = readGalleryBlock('path: Images/Screens\nview: grid');
        expect(state.sources).toEqual([{ type: 'local', path: 'Images/Screens', recursive: true }]);
        // grid is an alias of masonry
        expect(state.viewType).toBe('masonry');
        expect(rewritten).toBe(true);
    });

    test('a block with an error cannot be read', () => {
        expect(() => readGalleryBlock('view: thumbnail')).toThrow();
        expect(() => readGalleryBlock('')).toThrow();
    });
});

describe('edit gallery: the builder', () => {
    const app = { vault: { getAllLoadedFiles: () => [] }, workspace: { getActiveFile: () => null } } as unknown as App;
    const plugin = { settings: { mosaicPatterns: [], immichConnections: [], nextcloudConnections: [] } } as unknown as GalleryPlugin;

    test('starts from the block and saves its new content instead of inserting', async () => {
        const { state, rewritten } = readGalleryBlock('sources:\n  - type: local\n    path: A\nview:\n  type: justified\n  gap: 4');
        const save = jest.fn().mockResolvedValue(true);
        const modal = new GalleryBuilderModal(app, plugin, null, { state, rewritten, save });
        const close = jest.spyOn(modal, 'close');

        expect((modal as any).viewType).toBe('justified');
        expect((modal as any).viewOptions).toEqual({ gap: 4 });
        (modal as any).sources[0].path = 'B';
        await (modal as any).insertGallery();

        expect(save).toHaveBeenCalledWith('sources:\n  - type: local\n    path: B\nview:\n  type: justified\n  gap: 4\n');
        expect(close).toHaveBeenCalled();
    });

    test('stays open when the block could not be saved', async () => {
        const { state, rewritten } = readGalleryBlock('sources:\n  - type: local\n    path: A');
        const modal = new GalleryBuilderModal(app, plugin, null, { state, rewritten, save: jest.fn().mockResolvedValue(false) });
        const close = jest.spyOn(modal, 'close');
        await (modal as any).insertGallery();
        expect(close).not.toHaveBeenCalled();
    });

    test('keeps a connection that is no longer in the settings', () => {
        const { state, rewritten } = readGalleryBlock('sources:\n  - type: nextcloud\n    connection: old-cloud');
        const modal = new GalleryBuilderModal(app, plugin, null, { state, rewritten, save: jest.fn() });
        const options: Record<string, string> = { home: 'home' };
        (modal as any).keepUnknownConnection(state.sources[0], options);
        expect(options['old-cloud']).toBe('old-cloud (not in settings)');
    });
});
