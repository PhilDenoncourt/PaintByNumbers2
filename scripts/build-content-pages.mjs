import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');

const env = loadEnv('production', projectRoot, '');
export const SITE = env.VITE_SITE_URL;
if (!SITE) {
  throw new Error('VITE_SITE_URL is not set — check .env.production');
}

const STYLE = `
:root{color-scheme:light dark}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#0f172a;background:#f1f5f9;line-height:1.6}
a{color:#2563eb}
header.site{background:#fff;border-bottom:1px solid #e2e8f0}
header.site .bar{max-width:880px;margin:0 auto;padding:14px 16px;display:flex;align-items:center;gap:10px}
.logo{width:30px;height:30px;border-radius:8px;background:linear-gradient(135deg,#2563eb,#16a34a);color:#fff;font-weight:700;display:grid;place-items:center;text-decoration:none}
.brand{font-weight:700}
.wrap{max-width:880px;margin:0 auto;padding:8px 16px 64px}
h1{font-size:1.9rem;line-height:1.2;margin:28px 0 8px}
h2{font-size:1.25rem;margin:34px 0 8px}
.lead{color:#475569;font-size:1.05rem}
table{width:100%;border-collapse:collapse;margin:18px 0;background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #eef2f7;font-size:.92rem;vertical-align:top}
thead th{background:#f8fafc;font-size:.78rem;text-transform:uppercase;letter-spacing:.03em;color:#64748b}
tbody th{font-weight:600}
td.yes{color:#16a34a;font-weight:600}
td.no{color:#94a3b8}
.cta{display:inline-block;margin-top:22px;background:#16a34a;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700}
.muted{color:#64748b;font-size:.85rem}
ul{padding-left:1.1rem}
footer{margin-top:44px;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-size:.85rem}
@media(prefers-color-scheme:dark){
  body{background:#0f172a;color:#e2e8f0}
  header.site{background:#1e293b;border-color:#334155}
  table{background:#1e293b;border-color:#334155}
  thead th{background:#334155;color:#cbd5e1}
  th,td{border-color:#334155}
  .muted,.lead,footer{color:#94a3b8}
  footer{border-color:#334155}
}`;

function layout({ slug, title, description, bodyHtml, structuredData }) {
  const canonical = `${SITE}/${slug}`;
  const ld = JSON.stringify(structuredData);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${canonical}" />
    <link rel="icon" href="/favicon.ico" />
    <meta name="theme-color" content="#ffffff" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:site_name" content="Paint by Numbers" />
    <meta property="og:image" content="${SITE}/social-preview.svg" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${SITE}/social-preview.svg" />
    <script type="application/ld+json">${ld}</script>
    <style>${STYLE}</style>
  </head>
  <body>
    <header class="site">
      <div class="bar">
        <a class="logo" href="/" aria-label="Paint by Numbers home">P</a>
        <a class="brand" href="/" style="text-decoration:none;color:inherit">Paint by Numbers</a>
      </div>
    </header>
    <main class="wrap">
${bodyHtml}
      <footer>
        <p><a href="/privacy">Privacy policy</a></p>
        <p><a href="/">← Back to the paint-by-numbers editor</a></p>
        <p class="muted">Export true vector SVGs and refine individual regions with manual merge and split controls.</p>
      </footer>
    </main>
  </body>
</html>`;
}

// ---- Page: PBNify alternative / comparison ---------------------------------

const COMPARISON_ROWS = [
  ['Price', ['yes', 'Free'], ['', 'Free preview &amp; printables; paid kits'], ['', 'Paid physical kit']],
  ['Photo processing', ['yes', 'Local in your browser; no photo upload'], ['', 'Uploaded to cloud providers, per privacy policy'], ['', 'Photo supplied to the seller']],
  ['Printable files &amp; delivery', ['yes', 'PDF &amp; PNG downloaded directly'], ['', 'Printable PDF &amp; color guide delivered by email'], ['', 'Physical canvas; digital files vary']],
  ['Vector SVG export', ['yes', 'Yes'], ['', 'Not advertised'], ['', 'Varies by seller']],
  ['Color style controls', ['yes', 'K-Means or Median-Cut'], ['', 'No algorithm selector documented'], ['', 'Varies by seller']],
  ['Match colours to Crayola paints', ['yes', 'Yes'], ['', 'Not advertised'], ['', 'Varies by seller']],
  ['Manual merge &amp; split regions', ['yes', 'Yes'], ['', 'Not advertised'], ['', 'Varies by seller']],
  ['Photo adjustments', ['yes', 'Crop, rotate &amp; colour adjustments'], ['yes', 'Multiple crop options'], ['', 'Varies by seller']],
  ['Automatic background removal', ['no', 'No'], ['yes', 'Yes'], ['', 'Varies by seller']],
  ['Saved designs', ['yes', 'Local browser project &amp; project-file backup'], ['yes', 'My Designs: reopen recent designs'], ['', 'Varies by seller']],
  ['Account or email requirement', ['yes', 'No account or email required'], ['', 'No account to preview; email for free files'], ['', 'Checkout requirements vary']],
  ['Open source', ['no', 'No'], ['', 'Classic version only; see below'], ['', 'Varies by seller']],
  ['Physical kit', ['no', 'No; print your template and supply paints'], ['yes', 'Optional canvas, paints &amp; brushes'], ['yes', 'Yes']],
];

const cell = ([cls, text]) => `<td class="${cls}">${text}</td>`;

// ---- Cross-linking: every content page links to the other three -------------

const GUIDES = [
  {
    slug: 'paint-by-numbers-vs-pbnify',
    title: 'Paint by numbers generator comparison',
    blurb: 'how this editor stacks up against PBNify and custom kit sites.',
  },
  {
    slug: 'paint-by-numbers-generator-no-upload',
    title: 'No-upload processing, and how to verify it',
    blurb: 'check for yourself that your photo never leaves your device.',
  },
  {
    slug: 'photo-to-paint-by-numbers-svg',
    title: 'Photo to paint by numbers SVG',
    blurb: 'export a true vector template for Cricut, lasers, and murals.',
  },
  {
    slug: 'merge-split-paint-by-numbers-regions',
    title: 'Merge & split paint-by-numbers regions',
    blurb: 'manually clean up auto-generated regions.',
  },
];

const relatedGuidesBlock = (currentSlug) => `
      <h2>Related guides</h2>
      <ul>
${GUIDES.filter((g) => g.slug !== currentSlug)
  .map((g) => `        <li><a href="/${g.slug}">${g.title}</a> — ${g.blurb}</li>`)
  .join('\n')}
      </ul>`;

const comparisonTable = `
      <table>
        <thead>
          <tr>
            <th scope="col">Feature</th>
            <th scope="col">paintbynumbers.build</th>
            <th scope="col">PBNify (current service)</th>
            <th scope="col">Other custom kit sites</th>
          </tr>
        </thead>
        <tbody>
${COMPARISON_ROWS.map(
  ([label, a, b, c]) =>
    `          <tr><th scope="row">${label}</th>${cell(a)}${cell(b)}${cell(c)}</tr>`,
).join('\n')}
        </tbody>
      </table>`;

const comparisonBody = `
      <h1>PBNify alternative with SVG export and manual region editing</h1>
      <p class="lead">Need an editable vector template instead of a flat preview? Here's how <strong>paintbynumbers.build</strong> compares with PBNify and custom kit sites on SVG output and direct control over individual regions.</p>
      <p><strong>PBNify has relaunched:</strong> the current <a href="https://pbnify.com/paint-by-number-generator">PBNify generator</a> offers free previews and printables alongside paid physical kits. The older browser-based tool is linked separately as <a href="https://legacy.pbnify.com/">Classic PBNify</a>. The table below describes the current service.</p>

      <h2>Feature comparison</h2>
${comparisonTable}
      <p class="muted">Last checked <time datetime="2026-10-12">October 12, 2026</time> against PBNify's public pages. “Not advertised” means we found no description of the feature in those pages, not that we tested every workflow. Other kit sellers vary.</p>

      <h2>Where does PBNify process your photo?</h2>
      <p>The current service is not a no-upload tool. Its <a href="https://pbnify.com/privacy">privacy policy</a> says images are sent to third-party cloud computing and machine learning providers to create designs, and may be retained for redownloads and support. This is based on PBNify's published policy, not a network trace of its generator.</p>
      <p>paintbynumbers.build generates, edits and exports locally. Your photo stays on your device; the site also uses analytics and may show home-page advertising. See <a href="/paint-by-numbers-generator-no-upload">how to verify local image processing</a> and our <a href="/privacy">privacy policy</a>.</p>

      <h2>Where paintbynumbers.build stands out</h2>
      <ul>
        <li><strong>True vector SVG export</strong> — scale or edit your template without it going blurry. Send the paths to Cricut, laser-cutting, vinyl, or mural workflows. See our <a href="/photo-to-paint-by-numbers-svg">photo to paint by numbers SVG guide</a>.</li>
        <li><strong>Manual merge and split controls</strong> — <a href="/merge-split-paint-by-numbers-regions">edit individual regions</a> instead of accepting a global smoothing result or starting over.</li>
      </ul>
      <p>Paint matching, browser processing, and direct downloads remain useful supporting capabilities. They are included in the table for completeness, but SVG output and manual region editing are the reasons to choose this editor.</p>

      <h2>When PBNify or a kit might suit you better</h2>
      <p><strong>Current PBNify</strong> offers background removal, crop choices and My Designs for reopening recent designs. It also sells a complete canvas, paint and brush kit if you prefer that to printing your own template and sourcing materials.</p>
      <p><strong>Classic PBNify</strong> is the older browser-based option. Its <a href="https://github.com/daniel-munro/pbnify">original source code is available under the MIT license</a> for reading or self-hosting. That open-source description does not apply to the relaunched kit service. The current service advertises emailed printables; that delivery method should not be attributed to Classic.</p>
      <p>But if you want true vector output and direct control over the generated regions, this editor is built for that workflow.</p>
      <p class="muted">Sources checked: <a href="https://pbnify.com/">PBNify features and file delivery</a>, <a href="https://pbnify.com/paint-by-number-generator">generator</a>, <a href="https://pbnify.com/faq">FAQ (including Saved Designs)</a>, <a href="https://pbnify.com/privacy">privacy policy</a>, and <a href="https://github.com/daniel-munro/pbnify">Classic source repository</a>.</p>
${relatedGuidesBlock('paint-by-numbers-vs-pbnify')}
      <a class="cta" href="/">Create and edit your SVG template →</a>`;

const comparisonStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Paint by Numbers Generator Comparison',
      item: `${SITE}/paint-by-numbers-vs-pbnify`,
    },
  ],
};

// ---- Page: No-upload / offline generator ------------------------------------

const noUploadBody = `
      <h1>No-upload paint by numbers: how to verify it yourself</h1>
      <p class="lead">Check what happens to your photo with tools already built into your browser. Inspect outgoing requests while you generate and edit a template, then try the same workflow offline. These checks let you verify local processing for yourself.</p>

      <h2>Check 1 &mdash; watch the network while it works</h2>
      <ol>
        <li>Open your browser's developer tools (<strong>F12</strong>, or <strong>&#8984;&#8997;I</strong> on a Mac) and choose the <strong>Network</strong> tab.</li>
        <li>Go to <a href="/">the editor</a>, let it finish loading, then clear the request list.</li>
        <li>Load a photo and click Generate. Merge a few regions. Export the SVG.</li>
        <li>Keep <strong>All</strong> request types visible. Inspect each request's URL, query parameters, and <strong>Payload</strong> (request body), including analytics requests. Look for image data, file attachments, or encoded copies of the photo.</li>
      </ol>
      <p>The expected result is <strong>no outgoing request containing your image</strong>. The Network Size column measures downloaded response data; small responses or an empty Fetch/XHR filter do not prove that nothing was uploaded. Inspect the outgoing data across all request types.</p>
      <p>Static scripts or worker files may load when a feature is first used. Google Analytics may send page views and usage events. When home-page advertising is enabled, Google AdSense and its partners may also make advertising, measurement, and consent-related requests. Those requests are separate from image processing; inspect their contents instead of expecting an empty request list.</p>

      <h2>Check 2 — turn your network off</h2>
      <ol>
        <li>Load the editor, generate one template and export it once, so every part of the app has loaded.</li>
        <li>Switch your network off — <strong>Network &rarr; Offline</strong> in developer tools, or just turn off Wi-Fi.</li>
        <li>Load a different photo and generate again. Merge some regions. Export the SVG.</li>
      </ol>
      <p>Generating, editing and exporting should still work. This demonstrates that those steps can run locally. Offline operation alone does not establish what a page sends while connected, so use it together with the request inspection above.</p>

      <h2>Expected network requests, and what they are for</h2>
      <p>Use this list to understand the services used by the app. Exact hosts can vary with analytics and advertising configuration; check the requests your browser actually sends. The app does not include your photo in these requests.</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">What it is for</th>
            <th scope="col">Sees your photo</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">paintbynumbers.build</th>
            <td>The page itself, plus JavaScript, worker files, CSS, and icons. Some static files may load when a feature is first used.</td>
            <td class="no">No</td>
          </tr>
          <tr>
            <th scope="row">fonts.googleapis.com, fonts.gstatic.com</th>
            <td>Web fonts.</td>
            <td class="no">No</td>
          </tr>
          <tr>
            <th scope="row">googletagmanager.com; google-analytics.com and its subdomains</th>
            <td>Google Analytics scripts and collection requests for page views and usage events, such as generation and export actions. The app does not attach photos or image data to those events.</td>
            <td class="no">No</td>
          </tr>
          <tr>
            <th scope="row">googlesyndication.com, doubleclick.net, and advertising or consent partners</th>
            <td>When enabled, Google AdSense loads a home-page ad and may use cookies and device information for ad delivery and measurement. The ad placement is removed when you start a project. Removing it does not unload scripts already executed or erase cookies. Hosts vary by the ad and consent configuration.</td>
            <td class="no">The app does not send image data</td>
          </tr>
          <tr>
            <th scope="row">amazon.com</th>
            <td>Only if you click a paint-set link. These are affiliate links; nothing loads from Amazon unless you choose to follow one.</td>
            <td class="no">No</td>
          </tr>
        </tbody>
      </table>
      <p>Local image processing coexists with usage analytics and optional home-page advertising. See our <a href="/privacy">privacy policy</a> for cookies and advertising choices. Verify the requests during the workflow you use.</p>

      <h2>What actually happens to your photo</h2>
      <ul>
        <li>Your browser's file picker hands the page a local file reference. Nothing is transferred anywhere.</li>
        <li>The file is decoded into a canvas and read as raw pixel data, in your tab's memory.</li>
        <li>Palette reduction, region detection, contour tracing, and number placement run in Web Workers — background threads inside your own browser, on your own processor.</li>
        <li>Merging and splitting regions recomputes the affected outlines locally.</li>
        <li>The SVG, PDF, and PNG files are assembled in the page and handed straight to your browser's download mechanism.</li>
      </ul>
      <p>After you choose an image, the editor automatically saves one local project, including the original image, edited template and recent undo history, in this browser's IndexedDB. The home screen lets you resume it, download a project-file backup or delete it. Clearing this site's data can also remove the local project. You can turn off "Remember this project on this device" to stop new saves; use "Delete saved project" to remove an existing copy. Exported images and project files remain wherever you saved them on your device.</p>

      <h2>Why this is worth checking at all</h2>
      <p>A photo can contain personal details about your family, pets or home. Checking where processing happens helps you choose a tool based on observed behavior. These checks describe the workflow you inspected; they are not a guarantee about every version or every possible action on a site.</p>

      <p>The processing model is the floor, not the reason to use this editor. The reasons are <a href="/merge-split-paint-by-numbers-regions">manual control over individual regions</a> and <a href="/photo-to-paint-by-numbers-svg">true vector SVG export</a>. See the full <a href="/paint-by-numbers-vs-pbnify">paint by numbers generator comparison</a>.</p>
${relatedGuidesBlock('paint-by-numbers-generator-no-upload')}
      <a class="cta" href="/">Create an editable SVG template &rarr;</a>`;

const noUploadStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'No-Upload Paint by Numbers Generator',
      item: `${SITE}/paint-by-numbers-generator-no-upload`,
    },
  ],
};

// ---- Page: Photo to paint by numbers SVG -------------------------------------

const svgBody = `
      <h1>Photo to paint by numbers SVG for Cricut, lasers, and murals</h1>
      <p class="lead">Turn a photo into a paint-by-numbers template, refine individual regions with manual merge and split controls, then export a true vector <strong>SVG</strong> instead of a flat raster image.</p>

      <h2>Why SVG beats a flat PDF or PNG</h2>
      <ul>
        <li><strong>Scales without blurring</strong> — print your template at poster size or shrink it to a postcard, and every outline and number stays crisp.</li>
        <li><strong>Editable</strong> — open the SVG in Illustrator, Inkscape, or any vector editor to tweak regions, colours, or labels after export.</li>
        <li><strong>Great for laser/vinyl cutters and Cricut</strong> — vector paths are exactly what cutting machines expect.</li>
        <li><strong>Small file size</strong> — region outlines are just paths and numbers, not pixels.</li>
      </ul>

      <h2>How to export your template as SVG</h2>
      <ol>
        <li>Upload your photo and generate the numbered regions.</li>
        <li>Adjust the palette and detail level until you're happy with the regions.</li>
        <li>Merge unwanted fragments or split broad regions in the Refine step.</li>
        <li>Open the export panel and choose <strong>SVG</strong> (PDF and PNG are also available).</li>
      </ol>

      <p>Raster-first paint-by-numbers tools cannot preserve editable paths at mural or cutting-machine scale. See the full breakdown in our <a href="/paint-by-numbers-vs-pbnify">generator comparison</a>.</p>
${relatedGuidesBlock('photo-to-paint-by-numbers-svg')}
      <a class="cta" href="/">Create your paint by numbers SVG →</a>`;

const svgStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Photo to Paint by Numbers SVG',
      item: `${SITE}/photo-to-paint-by-numbers-svg`,
    },
  ],
};

// ---- Page: Merge & split regions ---------------------------------------------

const mergeSplitBody = `
      <h1>Manual merge &amp; split controls for paint-by-numbers regions</h1>
      <p class="lead">Auto-generated colour regions aren't always exactly what you want. <strong>Merge</strong> small or unwanted regions, <strong>split</strong> areas that are too broad, then preserve those edits in a true vector SVG.</p>

      <h2>Why region editing matters</h2>
      <p>Automatic processing sometimes leaves tiny flecks of colour in a smooth area, or lumps two visually distinct areas into one region. Most generators give you a detail slider and nothing else: you either accept the automatic result or start over with different settings. Region editing lets you fix it directly instead.</p>
      <p class="muted">To be accurate about it: we are not the only tool that can merge segments &mdash; Mimi Panda has a segment editor too, though it processes on a server and is paid beyond a couple of conversions a week. What we have not found anywhere else is <strong>splitting</strong> a region, and free, unlimited region editing that runs on your own machine. Checked September 2026.</p>

      <h2>How to merge regions</h2>
      <ol>
        <li>Generate your template, then switch to the <strong>Merge</strong> tool in the Refine step.</li>
        <li>Click two adjacent regions to select them.</li>
        <li>Confirm the merge — the regions combine into one, and the colour count updates.</li>
      </ol>

      <h2>How to split a region</h2>
      <ol>
        <li>Switch to the <strong>Split</strong> tool.</li>
        <li>Click a region that's too large or contains more than one colour you'd like to separate.</li>
        <li>The tool analyses the region's colour variance and proposes a split.</li>
      </ol>

      <p>Pair region editing with a <a href="/photo-to-paint-by-numbers-svg">vector SVG export</a> so your edits stay crisp at any print size.</p>
${relatedGuidesBlock('merge-split-paint-by-numbers-regions')}
      <a class="cta" href="/">Try the region editor →</a>`;

const mergeSplitStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Merge & Split Paint by Numbers Regions',
      item: `${SITE}/merge-split-paint-by-numbers-regions`,
    },
  ],
};

const privacyBody = `
      <h1>Privacy policy</h1>
      <p class="muted">Last updated: October 9, 2026</p>
      <p class="lead">Paint by Numbers processes your images in your browser. This policy explains local project storage and the separate network services used to deliver the site, measure usage, and support home-page advertising.</p>

      <h2>Your images and saved projects</h2>
      <p>The app reads and processes selected images on your device; it does not upload your images or project files to our server or attach them to analytics or advertising requests. Image processing, editing, and exports run locally.</p>
      <p>When you remember a project, the app saves the source image, settings, generated template, and recent undo history in this browser's IndexedDB. You can stop new saves with "Remember this project on this device" and remove the saved copy with "Delete saved project" on the home page. Clearing this site's browser data also removes local storage. Downloaded exports and backups remain wherever you saved them. The app also stores preferences, such as your display theme, locally.</p>

      <h2>Site delivery and usage analytics</h2>
      <p>Loading the site, its files, and web fonts makes network requests. The services handling those requests receive connection information such as your IP address and browser headers.</p>
      <p>When Google Analytics is enabled, it measures page views, image type and dimensions, file size, editor tools and settings, processing times and stages, Paint Mode milestones, project actions, exports, and affiliate link views and clicks. Google may receive browser and device information and use cookies or similar storage. The app keeps photos, filenames, project contents, and individual painting gestures out of its usage events. Learn more about <a href="https://policies.google.com/technologies/partner-sites">Google's use of information from partner sites</a> and the <a href="https://tools.google.com/dlpage/gaoptout">Google Analytics opt-out browser add-on</a>.</p>

      <h2>Home-page advertising</h2>
      <p>The home page may display Google AdSense ads when advertising is enabled. Ad placements are removed when you begin opening an image or saved project; the creator has no ad placements. Removing a placement does not erase advertising cookies or unload scripts already executed during the visit.</p>
      <p>Third-party advertising vendors, including Google, may use cookies to select ads based on earlier visits to this site and other websites. Google and its partners may use those cookies and device information to personalize, deliver, and measure advertising. Other participating ad networks may also use cookies. See <a href="https://policies.google.com/technologies/ads">Google's advertising information</a>; the consent message, where presented, identifies participating advertising partners and their policies.</p>

      <h2>Your advertising and cookie choices</h2>
      <p>You can manage Google's personalized advertising in <a href="https://myadcenter.google.com/">My Ad Center</a> and opt out of participating third-party personalized advertising through <a href="https://optout.aboutads.info/">YourAdChoices</a>. These choices do not necessarily remove ads. Where a consent message is presented, use it to accept, decline, or manage the available purposes and partners.</p>
      <p>Your browser settings also let you block or delete cookies and site data. Clearing site data may remove your saved project and preferences as well as consent choices, so download a project backup first if you want to keep it.</p>

      <h2>Affiliate links and other websites</h2>
      <p>Paint-set links may be Amazon affiliate links, and we may earn a commission from qualifying purchases. Following a link opens another website, whose privacy policy applies there. The app does not send your image with these links.</p>

      <h2>Questions and updates</h2>
      <p>This site is maintained by Phil Denoncourt III. You can reach the maintainer through <a href="https://www.linkedin.com/in/phildenoncourt/">his LinkedIn profile</a>. We update this page when the site's privacy practices change.</p>
      <p>For a practical check of local processing, see <a href="/paint-by-numbers-generator-no-upload">how to inspect requests and generate a template offline</a>.</p>`;

export const PAGES = [
  {
    slug: 'privacy',
    title: 'Privacy Policy | Paint by Numbers',
    description: 'How Paint by Numbers handles local images and projects, analytics, home-page advertising, cookies, and privacy choices.',
    bodyHtml: privacyBody,
    structuredData: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Privacy policy', url: `${SITE}/privacy` },
  },
  {
    slug: 'paint-by-numbers-vs-pbnify',
    title: 'PBNify Alternative with SVG Export & Manual Region Editing',
    description:
      'Compare paintbynumbers.build with current PBNify and Classic: SVG export, region editing, photo processing, background removal, saved designs and kits.',
    bodyHtml: comparisonBody,
    structuredData: comparisonStructuredData,
  },
  {
    slug: 'paint-by-numbers-generator-no-upload',
    title: 'No-Upload Paint by Numbers Generator — And How to Verify It',
    description:
      'Verify local paint by numbers processing: inspect outgoing request payloads, generate a template offline, and understand analytics and locally saved sessions.',
    bodyHtml: noUploadBody,
    structuredData: noUploadStructuredData,
  },
  {
    slug: 'photo-to-paint-by-numbers-svg',
    title: 'Photo to Paint by Numbers SVG for Cricut, Lasers & Murals',
    description:
      'Create an editable paint-by-numbers SVG for Cricut, laser cutting, vinyl, murals, and oversized prints, with manual region refinement before export.',
    bodyHtml: svgBody,
    structuredData: svgStructuredData,
  },
  {
    slug: 'merge-split-paint-by-numbers-regions',
    title: 'Manual Merge & Split Controls for Paint by Numbers Regions',
    description:
      'Fine-tune individual paint-by-numbers regions with manual merge and split controls, then preserve the edited result in a true vector SVG.',
    bodyHtml: mergeSplitBody,
    structuredData: mergeSplitStructuredData,
  },
];

async function main() {
  for (const page of PAGES) {
    const html = layout(page);
    const dir = path.join(distDir, page.slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'), html, 'utf8');
    console.log(`Built content page: /${page.slug}`);
  }
}

const isMain = path.resolve(process.argv[1] ?? '') === __filename;
if (isMain) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
