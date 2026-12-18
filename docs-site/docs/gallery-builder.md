---
sidebar_position: 4
---

# Gallery Builder

Gallery View includes an interactive **Gallery Builder** modal that lets you compose `obs-gallery` blocks visually — no YAML writing required.

## Opening the Builder

From the Obsidian command palette (**Ctrl+P** / **Cmd+P**), run:

> **Gallery View: Insert gallery**

![The gallery builder with a local folder source and the generated block](Builder.png)

The builder opens as a modal. When you click **Insert gallery** at the bottom, the generated YAML is inserted at your cursor position in the editor.

---

## Using the Builder

### 1. Choose a View Type

Select the gallery layout from the **View type** dropdown:

| Option | Description |
|--------|-------------|
| **Masonry** | Equal-width columns, each image at its natural height (Pinterest-style). |
| **Justified** | Equal-height rows that fill the width, images uncropped (like Immich or Google Photos). |
| **Mosaic** | Square tiles with a repeating pattern of large ones, images cropped to fill. |
| **Thumbnail** | Fixed-size thumbnail grid. Clicking an image opens the full-size modal viewer. |
| **Carousel** | Horizontally scrolling view with previous/next navigation. |
| **Embed** | Continuous, borderless vertical stack at natural image size — feels like part of the note, similar to a native `![[image]]` embed. |

#### View options (optional)

Below the view type, the builder shows the [view options](./gallery-block-syntax) that apply to the chosen view. Options left at their default are not written to the block, so the gallery follows the plugin settings.

| Option | Views | Description |
|--------|-------|-------------|
| **Captions** | All | **Under images** (`captions: true`) or **On hover only** (`captions: false`). |
| **Frame** | All but Embed | **Show** or **Hide** the gallery's frame (`frame:`). |
| **Row height** | Justified | Target row height in pixels (`rowHeight:`). |
| **Column width** | Masonry | Minimum column width in pixels (`columnWidth:`). |
| **Carousel height** | Carousel | Height of the slide area in pixels (`height:`). |
| **Pattern** | Mosaic | **Built-in**, one of your saved patterns (`pattern:`), or **New pattern…** to draw one with the [mosaic editor](./views/mosaic.md#your-own-pattern). |
| **Fit** | Mosaic | **Crop to fill** (the default, not written) or **Show whole image** (`fit: contain`). |
| **Gap** | Masonry, Justified, Mosaic | Space between images in pixels (`gap:`). |
| **Enable pagination** | All but Carousel | Page through large collections with Prev/Next controls instead of lazy-loading everything into one continuous scroll. Once enabled, an **Images per page** field and a **Page controls** dropdown appear. **Page controls** puts the Prev/Next controls above or below the gallery, or leaves it to the **Page controls position** setting. |

Sizes outside an option's range are left out of the block. Values are kept when you switch view types, so switching back restores them.

### 2. Add Sources

Click the **Add source** dropdown and select a source type. You can add as many sources as you need — the gallery will load images from all of them:

| Source Type | Description |
|-------------|-------------|
| **Local Vault** | Images from a folder or file in your vault. |
| **External URLs** | Remotely hosted images (requires **Allow remote images** to be enabled in Settings). |
| **Immich Share Link** | Images from a public Immich share URL. |
| **Immich Authenticated** | Albums, favorites, or filtered assets from your personal Immich library. |

Each source type shows its own configuration fields after being added.

#### Local Vault source options

| Field | Description |
|-------|-------------|
| **Path** | Pick a vault folder, or choose **"📍 Current note's folder"** to point at wherever this note lives. |
| **Keep relative to this note** | Shown when a note is open. Stores the path relative to the current note (e.g. `../Sibling`) instead of an absolute vault path, so the gallery keeps working if the note or folder is renamed or moved. Toggling it converts whatever folder is currently selected above. |
| **Recursive** | Toggle to include images in subfolders (default: on). |

#### External URLs source options

Enter one or more remote image URLs. Use **Add URL** to add additional entries and **Remove** to delete them.

#### Immich Share Link source options

| Field | Description |
|-------|-------------|
| **Share URL** | The public Immich share link. |
| **Password** | (Optional) password if the share is protected. |

#### Immich Authenticated source options

> [!NOTE]
> You must have at least one Immich connection configured in **Settings → Gallery View → Providers** before this source type becomes available. If no connections are configured, the builder will prompt you to add one first.

| Section | Description |
|---------|-------------|
| **Connection** | Dropdown of your configured Immich connections. Changing the connection refreshes the Albums, Tags, and People lists. |
| **Favorites only** | Toggle to filter to only favorited assets. |
| **Asset type** | Choose `All`, `Image`, or `Video`. |
| **Created after / before** | Date range filters in `YYYY-MM-DD` format. |
| **Albums** | Searchable, multi-select list of your Immich albums. |
| **Tags** | Searchable, multi-select list of your Immich tags (human-readable names). |
| **People** | Searchable, multi-select list of recognized people in your Immich library. |
| **Limit** | Maximum number of assets to fetch. |
| **Sort order** | `Oldest first` (asc), `Newest first` (desc), or default. |

Use the **Refresh metadata** button to clear the builder's cache and re-fetch albums, tags, and people from Immich (useful if you have recently added new content).

### 3. Preview and Insert

The **Live preview** panel at the bottom of the modal shows the YAML that will be inserted. It updates in real time as you change settings.

Once you're happy with the configuration, click **Insert gallery**. The block is inserted at your cursor and the modal closes.

---

## Editing an existing gallery

The builder can also change a gallery that is already in a note. Open it in any of these ways:

- **Hover over the gallery** and click the pencil button in its top-right corner. This works in Live Preview and Reading view, and on phones the button is always shown.
- **Right-click inside the gallery's code block** in Source mode and choose **Edit gallery**.
- Put the cursor in the block and run **Gallery View: Edit gallery** from the command palette.

The builder opens with the gallery's sources, view and view options filled in. Click **Update gallery** to write the changes back into the same block. In the editor, **Ctrl+Z** / **Cmd+Z** undoes it.

Keep in mind:

- **The block is rewritten in the builder's format.** If the block has comments, options the builder doesn't show, typos, or the older `path:` form, the builder says so at the top. Saving removes those comments and unknown options, and turns `path:` into a `sources:` list. Click **Cancel** to leave the block as it is.
- **A block with an error can't be opened.** Fix the YAML in the note first. The pencil button doesn't appear on such a gallery.
- **If the block changes while the builder is open**, for example from sync, nothing is overwritten. Open the builder again to edit the new version.
- **A connection missing from your settings** stays selected, marked *(not in settings)*, so the gallery keeps pointing where it did.

---

## YAML Autocomplete

In addition to the builder modal, Gallery View provides **IntelliSense-style completions** directly inside `obs-gallery` code blocks while you type.

Completions are triggered automatically when your cursor is inside an `obs-gallery` block. The following fields have autocomplete support:

| Field | Suggestions |
|-------|-------------|
| `type:` | `local`, `immich`, `immich-share` |
| `connection:` | Your configured Immich connection keys (with their base URLs shown as descriptions) |
| `view:` | `thumbnail`, `carousel`, `masonry`, `justified`, `mosaic`, `embed` |
| `assetType:` | `IMAGE`, `VIDEO` |
| `sort.order:` | `asc`, `desc` |
| Items in `albumIds:` list | Album names fetched live from Immich (inserts the UUID) |
| Items in `tags:` list | Tag names fetched live from Immich |
| Items in `people:` list | Person names fetched live from Immich |

> [!TIP]
> For `albumIds`, autocomplete shows human-readable album names but inserts the UUID. This makes it easy to find the right album without needing to copy IDs from the Immich web interface.
