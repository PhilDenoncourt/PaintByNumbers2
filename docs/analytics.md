# Understanding feature usage in GA4

Open **Explore → Paint by Numbers | Feature usage and exports** in the PaintByNumbers
property with the account that created the exploration. It is private by default.
The landing page and editor share a URL. Use the event reports below to follow
what happens after a visitor loads a photo.

## Weekly review

Start with the last 28 complete days. For newly instrumented features, start on
the first full day after release. Compare equivalent periods and check the
number of people behind each rate, especially on tablets.

The expanded tracking went live on December 7, 2026. Use December 8 onward
for full days of coverage. On release day, GA4 Realtime showed editor actions,
affiliate impressions, generation timings and manual run counts on exports.
Visitors who kept an older tab open can still send events without the new fields.

| Tab | Question to answer |
| --- | --- |
| Visit to export | Where do active users leave the ordered journey from page view to loaded photo, generated template and export request? Compare desktop and mobile. |
| Activity by device | How many active users performed each action? Event count shows how often they did it. |
| Editor tools | Which settings changed and which edits succeeded? Rank by active users. A difficulty preset may change several settings together. |
| Exports | Which combinations of format and variant do people request? Add PDF page size and PDF tile paper for printing questions. |
| Editor panels | How many people reached Adjust, Refine or Export? Palette is normally the initial panel. |
| Generation | Separate manual and automatic runs. Compare starts, completions and errors by palette mode and paint set. Use Palette size on completions for the actual number of colors. |
| Paint set links | Compare people who saw and clicked each offer by placement. The advertised set may be a fallback for automatic or custom palettes. Clicks do not establish sales. |
| Paint Mode | How many people opened the tool, marked a region and eventually marked every region? |
| Projects | How often do people enter through upload, resume or import? How many manually save or download a backup? |

The main funnel is closed. Its steps are `page_view` → `image_upload` →
`pipeline_complete` → `export`, with intervening events allowed. It counts
active users in order over the selected period. A person can span sessions and
projects. A resumed template can bypass upload or generation. This explains why
the export total in Activity can exceed the last funnel step.

For the mobile investigation, keep that historical funnel intact. Once new data
arrives, duplicate the funnel tab and insert `panel_view` with **Editor panel**
equal to `export` just before the export step. A gap before the panel suggests
checking discoverability. A gap after the panel suggests checking format choices
and mobile file handling. Compare a separate `template_ready` → `paint_open` →
`paint_start` funnel to see who continues inside the app.

For tool adoption, divide active users of each tool by active users of
`editor_open` in the same period and device group. For tools that require a
template, use `template_ready` as the denominator. These are approximate shares.
Use an ordered funnel for a strict sequence. Avoid adding unique users across rows.
For affiliate click-through, use an ordered impression → click funnel with the
same placement on both steps. Multiple clicks can follow one impression.

## What the app records

| Event | Meaning |
| --- | --- |
| `image_upload` | Image decoded locally. Includes MIME type, byte size and dimensions. |
| `editor_open` | A successful upload, resume or import starts a fresh editor visit and resets in-memory counters. |
| `panel_view`, `preview_changed` | Initial panel and subsequent panel changes. Preview events count changes only. Selecting the current value again does nothing. |
| `feature_used` | Each changed setting at most once per opening, so a slider drag stays quiet. Also counts successful merge, split, recolor, palette reorder, number move, undo, redo and automatic regeneration toggles as they happen. |
| `palette_selected` | A change of palette mode or catalog set. Compare with generation to distinguish selection from actual use. |
| `pipeline_start` | Includes trigger, settings profile, palette context, algorithm and selected settings. The size here is the configured slider value, which a fixed paint set can override. |
| `pipeline_complete`, `pipeline_error` | Elapsed milliseconds and run context. Completions include actual palette size, region count and dimensions. Errors report the last processing stage. Superseded runs and closed tabs may have no terminal event. |
| `template_ready` | A generation completed or a restored project already contained a template. Count users for eligibility. |
| `paint_open`, `paint_start`, `paint_complete` | Once each per Paint Mode opening, including bulk marking. Completion means all regions were marked in the app. |
| `project_saved`, `project_download` | Manual save with a saved browser state, including an already current save, or a project backup requested. Background autosaves are excluded. |
| `export` | Template, laser or guide export initiated. Includes format, variant, result palette context and manual runs since opening. Template PDFs include paper and tiling. The browser cannot confirm a file was saved. |
| `affiliate_impression`, `affiliate_click` | At least half the link intersected the viewport, once per mounted offer until the set changes, or the link was clicked. Both carry placement and advertised catalog set. |

The app sends no photo pixels, input filenames, custom color lists, project
identifiers, region coordinates or raw processing errors in these usage events.
GA also receives ordinary page and browser context. Blocking or declining
analytics can affect coverage. Keep personal data out of URLs.

## Property setup

The PaintByNumbers property already has the definitions below. For another
property use **Admin → Custom definitions**. Create event-scoped dimensions
with the exact case shown. Check existing definitions first. Older data can
show **(not set)**. Registration does not backfill historical breakdowns.

| Display name | Event parameter |
| --- | --- |
| Editor feature | `feature` |
| Editor panel | `panel` |
| Preview mode | `view_mode` |
| Project entry | `entry_method` |
| Generation trigger | `run_trigger` |
| Generation algorithm | `algorithm` |
| Settings profile | `settings_profile` |
| Processing stage | `failure_stage` |
| Palette mode | `palette_mode` |
| Palette size | `palette_size` |
| Paint brand | `brand` |
| Paint set | `set_id` |
| Affiliate placement | `placement` |
| Export format | `format` |
| Export variant | `variant` |
| PDF page size | `pageSize` |
| PDF tile paper | `tileOnto` |

Settings profile and Processing stage are registered at property level. To use
them in this exploration, remove unused variables such as Gender and Country
to make room, then import the two dimensions. Settings profile compares the
current settings with the app defaults, including rendering settings.

The Generation tab includes **Processing time** (`processing_ms`, milliseconds).
The Exports tab includes **Manual runs before export** (`manual_runs`, standard).
These metrics sum observations. Divide total processing time by the event
count on the completion row for the mean successful run time. Divide manual
runs by export count for the mean at export. Repeated exports of one template
each contribute an observation.

## Release verification

1. Run `npm test -- --run`, `npm run lint` and `npm run build`. Use a test
   stream for local end-to-end checks. An empty measurement ID disables the tag.
2. After deployment, connect Tag Assistant for your device and open
   [GA4 DebugView](https://support.google.com/analytics/answer/7201382).
   Use a sample photo. Check for one page view, an upload, an editor opening
   and the initial panel. Verify no photo data or filenames in the payload.
3. Generate manually, drag brightness several times and let regeneration finish.
   Check both trigger values, one brightness event and a nonnegative duration.
   Open Refine and complete an edit. Check that opening the panel alone did
   not count as an edit.
4. Open Paint Mode, mark and unmark a region, then export a tiled PDF.
   Expect one start milestone and the selected paper values. Resume a saved
   template and confirm the new entry and eligibility events without an upload.
   Check affiliate visibility without clicking live commercial links.
5. Record the deployment date. Allow normal reporting time before reviewing
   [custom definitions](https://support.google.com/analytics/answer/14240153)
   and [funnel explorations](https://support.google.com/analytics/answer/9327974).
