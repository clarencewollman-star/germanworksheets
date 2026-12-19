# Project workflow

- Make and test changes locally. Ask the user before pushing to GitHub; do not push unless explicitly authorized.
- The maintained website is in outputs/. Follow outputs/AGENTS.md.
- Keep the homepage version in outputs/assets/version.js current for each release. Use major.minor.patch: patch for fixes, minor for new features, major for breaking changes. The initial numbered release is 1.0.0.
- After changing any JS/CSS, version, or page asset reference, run `node scripts/stamp-version.cjs` to regenerate content-hashed assets and HTML URLs. CI and Docker builds also run it. Do not edit generated files.

## Worksheet and workbook defaults

- Apply these margins to all new worksheets and workbooks in this project, including standalone PDFs, packet pages and answer keys. Decide the binding edge for each page using its final printed orientation.
- Portrait pages reserve ¾ inch (54 pt) on the left. Landscape pages reserve ¾ inch (54 pt) at the top. Reserve ½ inch (36 pt) on each remaining edge.
- Keep text, handwriting strokes, answer spaces and pictures inside the margins. Handwriting guidelines may extend to ⅓ inch (24 pt) from the side edges.
- Preserve special cutting and folding layouts for flashcards, bingo cards and folded booklets. Follow any specific layout the user requests.
