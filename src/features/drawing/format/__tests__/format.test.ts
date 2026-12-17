import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { parseDocument, serializeDocument } from '../serialize';
import type { DrawingDocument, ParseResult } from '../types';

type MutableRecord = { [key: string]: unknown };

const readFixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../__fixtures__/${name}`, import.meta.url), 'utf8'));

const requireDocument = (result: ParseResult): DrawingDocument => {
  if (!result.ok) {
    assert.fail(`expected a valid document, got ${result.code}: ${result.message}`);
  }
  return result.document;
};

const requireFailure = (result: ParseResult): Extract<ParseResult, { ok: false }> => {
  if (result.ok) {
    assert.fail('expected parsing to fail');
  }
  return result;
};

const parseFixture = (name: string): DrawingDocument => requireDocument(parseDocument(readFixture(name)));

const validStroke = (overrides: MutableRecord = {}): MutableRecord => ({
  id: 'stroke-1',
  points: [
    { x: 0, y: 0 },
    { x: 4, y: 6 },
  ],
  tool: 'pen',
  color: '#000000',
  width: 2,
  opacity: 1,
  ...overrides,
});

const validDocument = (overrides: MutableRecord = {}): MutableRecord => ({
  format_version: 1,
  page_id: 'page-1',
  coordinate_system: 'points-top-left',
  page_size: { width: 100, height: 200 },
  strokes: [validStroke()],
  ...overrides,
});

const normalizePortable = (document: DrawingDocument): unknown => ({
  page_id: document.page_id,
  coordinate_system: document.coordinate_system,
  page_size: { width: document.page_size.width, height: document.page_size.height },
  strokes: document.strokes.map((stroke) => ({
    id: stroke.id,
    points: stroke.points.map((point) => ({ x: point.x, y: point.y })),
    tool: stroke.tool,
    color: stroke.color,
    width: stroke.width,
    opacity: stroke.opacity,
  })),
  text_elements: document.text_elements.map((element) => ({
    id: element.id,
    x: element.x,
    y: element.y,
    text: element.text,
    font_size: element.font_size,
    color: element.color,
  })),
  image_elements: document.image_elements.map((element) => ({
    id: element.id,
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    mime_type: element.mime_type,
    data: element.data,
  })),
  metadata: {
    title: document.metadata.title,
    created_at: document.metadata.created_at,
    app_version: document.metadata.app_version,
  },
});

describe('parseDocument', () => {
  it('parses the iOS fixture with pressure, tilt and unknown fields', () => {
    const document = parseFixture('ios-page.json');
    assert.equal(document.format_version, 1);
    assert.equal(document.page_id, 'page-fractions-001');
    assert.equal(document.strokes.length, 2);
    assert.deepEqual(document.strokes[0].pressure, [0.32, 0.47, 0.51, 0.38]);
    assert.equal(document.strokes[0].tilt?.length, 4);
    assert.equal(document.strokes[0].timestamp, '2026-02-03T09:15:00.000Z');
    assert.equal(document.metadata.platform, 'ios');
    assert.deepEqual(document.extra, {
      native_recovery: { engine: 'pencilkit', asset: 'page-fractions-001.plist' },
    });
    assert.deepEqual(document.strokes[0].extra, { native_stroke_id: 'PKStroke-42' });
  });

  it('parses the Android fixture where pressure and tilt are only partly available', () => {
    const document = parseFixture('android-page.json');
    assert.equal(document.strokes[0].pressure?.length, 4);
    assert.equal(document.strokes[0].tilt, undefined);
    assert.equal(document.strokes[1].pressure, undefined);
    assert.equal(document.strokes[1].tilt, undefined);
    assert.equal(document.strokes[1].timestamp, undefined);
  });

  it('accepts JSON text as well as parsed values', () => {
    const text = JSON.stringify(validDocument());
    const document = requireDocument(parseDocument(text));
    assert.equal(document.page_id, 'page-1');
  });

  it('defaults missing collections and metadata', () => {
    const document = requireDocument(parseDocument(validDocument()));
    assert.deepEqual(document.text_elements, []);
    assert.deepEqual(document.image_elements, []);
    assert.deepEqual(document.metadata, {});
  });

  it('accepts strokes without pressure, tilt or timestamp and never fabricates them', () => {
    const document = requireDocument(parseDocument(validDocument()));
    const stroke = document.strokes[0];
    assert.equal(stroke.pressure, undefined);
    assert.equal(stroke.tilt, undefined);
    assert.equal(stroke.timestamp, undefined);
    const serialized = serializeDocument(document);
    assert.equal(serialized.includes('"pressure"'), false);
    assert.equal(serialized.includes('"tilt"'), false);
    assert.equal(serialized.includes('"timestamp"'), false);
  });

  it('accepts unknown tool names so newer tools degrade instead of failing', () => {
    const document = requireDocument(
      parseDocument(validDocument({ strokes: [validStroke({ tool: 'crayon' })] })),
    );
    assert.equal(document.strokes[0].tool, 'crayon');
  });

  it('accepts null tilt samples for points without tilt data', () => {
    const document = requireDocument(
      parseDocument(
        validDocument({
          strokes: [
            validStroke({
              tilt: [null, { altitude: 45, azimuth: 180 }],
            }),
          ],
        }),
      ),
    );
    assert.deepEqual(document.strokes[0].tilt, [null, { altitude: 45, azimuth: 180 }]);
  });

  it('rejects a document from a newer format version without interpreting it', () => {
    const failure = requireFailure(parseDocument(readFixture('future-version.json')));
    assert.equal(failure.code, 'UNSUPPORTED_VERSION');
    assert.match(failure.message, /format_version/);
  });

  it('rejects a newer version before validating anything else', () => {
    const failure = requireFailure(parseDocument({ format_version: 2, page_id: 5 }));
    assert.equal(failure.code, 'UNSUPPORTED_VERSION');
  });

  it('rejects format_version values that are not integers >= 1', () => {
    for (const version of [0, -1, 1.5, '1', null]) {
      const failure = requireFailure(parseDocument(validDocument({ format_version: version })));
      assert.equal(failure.code, 'INVALID_DOCUMENT', `version: ${String(version)}`);
      assert.match(failure.message, /format_version/);
    }
    const document = validDocument();
    delete document.format_version;
    const failure = requireFailure(parseDocument(document));
    assert.match(failure.message, /format_version/);
  });

  it('rejects an empty page_id', () => {
    const failure = requireFailure(parseDocument(validDocument({ page_id: '' })));
    assert.equal(failure.code, 'INVALID_DOCUMENT');
    assert.match(failure.message, /page_id/);
  });

  it('rejects page sizes that are not finite and positive', () => {
    for (const pageSize of [
      { width: 0, height: 200 },
      { width: 100, height: -5 },
      { width: Number.POSITIVE_INFINITY, height: 200 },
      { width: 100 },
    ]) {
      const failure = requireFailure(parseDocument(validDocument({ page_size: pageSize })));
      assert.equal(failure.code, 'INVALID_DOCUMENT');
      assert.match(failure.message, /page_size/);
    }
  });

  it('rejects an unknown coordinate system instead of guessing coordinates', () => {
    const failure = requireFailure(
      parseDocument(validDocument({ coordinate_system: 'polar-bottom-right' })),
    );
    assert.equal(failure.code, 'INVALID_DOCUMENT');
    assert.match(failure.message, /coordinate_system/);
  });

  it('rejects non-array stroke, text and image collections', () => {
    for (const overrides of [
      { strokes: 'nope' },
      { text_elements: {} },
      { image_elements: 3 },
    ]) {
      const failure = requireFailure(parseDocument(validDocument(overrides)));
      assert.equal(failure.code, 'INVALID_DOCUMENT');
      assert.match(failure.message, /expected an array/);
    }
  });

  it('names the failing stroke field in the message', () => {
    const negativeWidth = requireFailure(
      parseDocument(validDocument({ strokes: [validStroke({ width: -1 })] })),
    );
    assert.match(negativeWidth.message, /strokes\[0\]\.width/);

    const badOpacity = requireFailure(
      parseDocument(validDocument({ strokes: [validStroke({ opacity: 1.5 })] })),
    );
    assert.match(badOpacity.message, /strokes\[0\]\.opacity/);

    const badTool = requireFailure(
      parseDocument(validDocument({ strokes: [validStroke({ tool: 42 })] })),
    );
    assert.match(badTool.message, /strokes\[0\]\.tool/);
  });

  it('names the failing point path for non-finite coordinates', () => {
    const failure = requireFailure(
      parseDocument(
        validDocument({
          strokes: [
            validStroke({
              points: [
                { x: 0, y: 0 },
                { x: Number.NaN, y: 1 },
              ],
            }),
          ],
        }),
      ),
    );
    assert.equal(failure.code, 'INVALID_DOCUMENT');
    assert.match(failure.message, /strokes\[0\]\.points\[1\]\.x/);
  });

  it('rejects pressure arrays that do not align with the points', () => {
    const failure = requireFailure(
      parseDocument(validDocument({ strokes: [validStroke({ pressure: [0.5] })] })),
    );
    assert.match(failure.message, /strokes\[0\]\.pressure/);
  });

  it('rejects pressure samples outside [0, 1]', () => {
    const failure = requireFailure(
      parseDocument(validDocument({ strokes: [validStroke({ pressure: [0.5, 1.2] })] })),
    );
    assert.match(failure.message, /strokes\[0\]\.pressure\[1\]/);
  });

  it('rejects tilt samples with out-of-range angles', () => {
    const failure = requireFailure(
      parseDocument(
        validDocument({
          strokes: [validStroke({ tilt: [{ altitude: 91, azimuth: 0 }, null] })],
        }),
      ),
    );
    assert.match(failure.message, /strokes\[0\]\.tilt\[0\]\.altitude/);
  });

  it('rejects timestamps that are not ISO 8601', () => {
    for (const timestamp of ['yesterday', '2026-02-03', '2026-13-45T99:00:00Z']) {
      const failure = requireFailure(
        parseDocument(validDocument({ strokes: [validStroke({ timestamp })] })),
      );
      assert.match(failure.message, /strokes\[0\]\.timestamp/, timestamp);
    }
  });

  it('rejects invalid JSON text', () => {
    const failure = requireFailure(parseDocument('{ "format_version": 1,'));
    assert.equal(failure.code, 'INVALID_DOCUMENT');
    assert.match(failure.message, /invalid JSON/);
  });

  it('rejects values that are not documents', () => {
    for (const input of [null, 42, [], 'null', '"text"', true]) {
      const failure = requireFailure(parseDocument(input));
      assert.equal(failure.code, 'INVALID_DOCUMENT');
    }
  });
});

describe('unknown fields', () => {
  it('preserves document-level unknown fields through parse -> serialize -> parse', () => {
    const document = parseFixture('unknown-fields.json');
    assert.deepEqual(document.extra, { x_experiment: { name: 'handwriting-v2', enabled: true } });

    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.deepEqual(reparsed.extra, document.extra);
  });

  it('preserves per-stroke unknown fields through parse -> serialize -> parse', () => {
    const document = parseFixture('unknown-fields.json');
    assert.deepEqual(document.strokes[0].extra, { x_pressure_curve: 'linear' });

    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.deepEqual(reparsed.strokes[0].extra, { x_pressure_curve: 'linear' });
  });

  it('preserves unknown fields on metadata, points, text and image elements', () => {
    const document = parseFixture('unknown-fields.json');
    assert.deepEqual(document.metadata.extra, { x_ocr_language: 'en' });
    assert.deepEqual(document.strokes[0].points[0].extra, { x_hold_ms: 12 });
    assert.deepEqual(document.text_elements[0].extra, { x_font_family: 'Chalkboard SE' });
    assert.deepEqual(document.image_elements[0].extra, { x_alt_text: 'a small dot' });

    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.deepEqual(reparsed.metadata.extra, document.metadata.extra);
    assert.deepEqual(reparsed.strokes[0].points[0].extra, { x_hold_ms: 12 });
    assert.deepEqual(reparsed.text_elements[0].extra, { x_font_family: 'Chalkboard SE' });
    assert.deepEqual(reparsed.image_elements[0].extra, { x_alt_text: 'a small dot' });
  });

  it('never emits the extra bag as a literal key', () => {
    const document = parseFixture('unknown-fields.json');
    const wire = JSON.parse(serializeDocument(document)) as MutableRecord;
    assert.equal('extra' in wire, false);
    assert.equal('x_experiment' in wire, true);
  });

  it('lets known fields win over colliding unknown fields', () => {
    const document = parseFixture('ios-page.json');
    document.extra = { ...document.extra, page_id: 'hijacked', format_version: 99 };
    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.equal(reparsed.page_id, 'page-fractions-001');
    assert.equal(reparsed.format_version, 1);
  });
});

describe('serializeDocument', () => {
  it('round-trips the iOS fixture', () => {
    const document = parseFixture('ios-page.json');
    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.deepEqual(reparsed, document);
  });

  it('round-trips the Android fixture', () => {
    const document = parseFixture('android-page.json');
    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.deepEqual(reparsed, document);
  });

  it('round-trips the unknown-fields fixture', () => {
    const document = parseFixture('unknown-fields.json');
    const reparsed = requireDocument(parseDocument(serializeDocument(document)));
    assert.deepEqual(reparsed, document);
  });

  it('produces stable output for the same document', () => {
    const document = parseFixture('ios-page.json');
    const first = serializeDocument(document);
    const second = serializeDocument(document);
    assert.equal(first, second);
    assert.equal(serializeDocument(requireDocument(parseDocument(first))), first);
  });

  it('writes object keys in sorted order', () => {
    const wire = JSON.parse(serializeDocument(parseFixture('unknown-fields.json'))) as MutableRecord;
    const keys = Object.keys(wire);
    assert.deepEqual(keys, [...keys].sort());
  });

  it('normalizes the iOS and Android fixtures to the same portable content', () => {
    const ios = parseFixture('ios-page.json');
    const android = parseFixture('android-page.json');
    assert.notDeepEqual(ios, android);
    assert.deepEqual(normalizePortable(ios), normalizePortable(android));
  });

  it('refuses to serialize an invalid document', () => {
    const document = parseFixture('ios-page.json');
    document.strokes[0].width = -1;
    assert.throws(() => serializeDocument(document), /strokes\[0\]\.width/);
  });
});
