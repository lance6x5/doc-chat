/**
 * A short sample book so a first-time visitor can try Folio before adding
 * their own files. It is written for Folio, goes through the normal
 * ingestion path like any Markdown file, and can be deleted in the Library.
 */
export const SAMPLE_NAME = 'Sample - Caring for paperbacks.md';

export const SAMPLE_QUESTIONS = ['How should I store paperbacks?', 'How do I fix a loose page?', 'Why do old pages turn yellow?'];

export const SAMPLE_TEXT = `# Caring for paperbacks

A short guide to keeping cheap books readable for a long time.

## Storing paperbacks

Keep paperbacks upright on the shelf, packed closely enough that they support each other but loosely enough that you can take one out without pulling on the top of the spine. Books lying at an angle slowly warp. Very tall stacks of books lying flat crush the ones at the bottom.

The best place is a dry room at an even temperature, away from radiators, damp outside walls and direct sunlight. Aim for a relative humidity between 40 and 55 per cent. Sunlight fades the coloured bands on a cover within a single summer.

## Why pages turn yellow

Most mass-market paperbacks were printed on paper made from ground wood pulp. That pulp contains lignin, which reacts with light and air and makes the paper acidic. The acid turns the pages yellow, then brown, and finally makes them brittle. Heat and humidity speed this up, so a cool, dark, dry shelf slows it down. Yellowing cannot be reversed at home.

## Reading without breaking the spine

Open a new paperback a few pages at a time from the front and from the back, pressing the pages gently towards the spine. This loosens the glue evenly. Folding the book back on itself cracks the glue in one place, and pages near the crack will start to come loose.

## Fixing a loose page

Use a thin line of acid-free PVA glue, not sticky tape. Spread the glue along the inner edge of the loose page, about two millimetres wide, slide the page back into place and close the book. Put a sheet of waxed paper on each side of the page so it does not stick to its neighbours, then leave the book under a light weight overnight. Sticky tape yellows within a few years and leaves a stain that cannot be removed.

## Cleaning covers

Wipe a laminated cover with a barely damp cloth and dry it at once. Remove dust from the top edge of the pages with a soft brush, brushing away from the spine. A soft white eraser lifts pencil marks from the pages; never use an ink eraser.
`;

/** The sample as a File, ready for the normal ingestion queue. */
export function sampleFile() {
  return new File([SAMPLE_TEXT], SAMPLE_NAME, { type: 'text/markdown', lastModified: Date.UTC(2026, 11, 11) });
}

export const isSampleDoc = (doc) => doc?.name === SAMPLE_NAME;
