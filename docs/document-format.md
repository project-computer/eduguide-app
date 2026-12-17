# Drawing document format, version 1

Status: v1, implemented by `src/features/drawing/format/`.

This document specifies the platform-independent representation of a student's
handwriting page, as required by ADR-0002. iOS, Android and web clients all read
and write this format. The native representation of a page (PencilKit,
Android Ink, and so on) may be kept as a rendering optimization or a recovery
artifact, but it must never be the only copy of the work.

The TypeScript types in `types.ts` are the reference definition. Field names are
snake_case on purpose: they are the interchange contract, not an internal API.

## 1. Encoding

- A document is a single JSON object encoded as UTF-8 text.
- Numbers are IEEE-754 doubles. `NaN`, `Infinity` and `-Infinity` are never
  valid, in any field.
- Strings are Unicode. Consumers must treat `text` and `title` as untrusted
  input when rendering.
- `null` is only meaningful where a field explicitly allows it (tilt samples).

### Canonical serialization

`serializeDocument` writes canonical JSON:

- object keys are sorted lexicographically at every level;
- arrays keep their order (point order is drawing order);
- `undefined` object members are omitted; there are no comments or trailing
  commas;
- two serializations of the same document are byte-identical.

Canonical output makes it possible to compare documents, deduplicate them and
detect corruption without understanding the drawing.

## 2. Coordinate system and units

`coordinate_system` names how every geometry field on the page must be read.
Version 1 defines exactly one value:

| Value             | Meaning                                                              |
| ----------------- | -------------------------------------------------------------------- |
| `points-top-left` | Origin at the top-left corner, +x to the right, +y down, unit = point |

A **page point** is 1/72 inch (a typographic point). `page_size`, stroke
coordinates, widths, element positions and sizes are all in page points.
Adapters convert from touch coordinates (iOS points, Android dp or pixels) into
page points when writing and back when rendering. A renderer may scale the page
to fit the screen, but must not rewrite the stored geometry.

Angles are in degrees: `rotation` is clockwise, tilt `altitude` is measured from
the page plane and `azimuth` is clockwise from the +x axis.

A v1 parser must reject a document whose `coordinate_system` it does not know
(see §10). Interpreting coordinates under the wrong system silently corrupts
the page, which is worse than refusing to open it.

## 3. Document object

```json
{
  "format_version": 1,
  "page_id": "page-fractions-001",
  "coordinate_system": "points-top-left",
  "page_size": { "width": 595, "height": 842 },
  "strokes": [],
  "text_elements": [],
  "image_elements": [],
  "metadata": {}
}
```

| Field               | Type    | Required | Rules                                                        |
| ------------------- | ------- | -------- | ------------------------------------------------------------ |
| `format_version`    | integer | yes      | Integer >= 1. Version 1 is described here.                    |
| `page_id`           | string  | yes      | Non-empty. Stable identifier of the page.                     |
| `coordinate_system` | string  | yes      | Known value from §2.                                          |
| `page_size`         | object  | yes      | See §3.1.                                                     |
| `strokes`           | array   | yes      | Ordered ink strokes, see §4. May be empty.                    |
| `text_elements`     | array   | no       | See §5. Defaults to `[]` when absent.                          |
| `image_elements`    | array   | no       | See §6. Defaults to `[]` when absent.                          |
| `metadata`          | object  | no       | See §7. Defaults to `{}` when absent.                          |

Unknown members at this level are preserved, see §8.

### 3.1 `page_size`

| Field    | Type   | Required | Rules                  |
| -------- | ------ | -------- | ---------------------- |
| `width`  | number | yes      | Finite and greater than 0. |
| `height` | number | yes      | Finite and greater than 0. |

## 4. Strokes

A stroke is one continuous mark from pen-down to pen-up.

```json
{
  "id": "stroke-1",
  "points": [{ "x": 72, "y": 160 }, { "x": 78.5, "y": 148 }],
  "tool": "pen",
  "color": "#1F2933",
  "width": 2.5,
  "opacity": 1,
  "pressure": [0.32, 0.47],
  "tilt": [{ "altitude": 72, "azimuth": 118 }, null],
  "timestamp": "2026-02-03T09:15:00.000Z"
}
```

| Field       | Type             | Required | Rules                                                          |
| ----------- | ---------------- | -------- | -------------------------------------------------------------- |
| `id`        | string           | yes      | Non-empty, unique within the document.                          |
| `points`    | array            | yes      | Ordered samples, see §4.1. May be empty.                        |
| `tool`      | string           | yes      | Non-empty. Known values: `pen`, `pencil`, `marker`, `brush`, `eraser`. Unknown tools are accepted and fall back to `pen` when rendering. |
| `color`     | string           | yes      | Non-empty CSS color, preferably `#RRGGBB` or `#RRGGBBAA`.        |
| `width`     | number           | yes      | Finite and >= 0, in page points. The base width of the stroke.  |
| `opacity`   | number           | yes      | In `[0, 1]`.                                                     |
| `pressure`  | array of number  | no       | See §4.2.                                                       |
| `tilt`      | array            | no       | See §4.3.                                                       |
| `timestamp` | string           | no       | ISO 8601 date-time, e.g. `2026-02-03T09:15:00.000Z`.             |

Unknown members at this level are preserved, see §8.

### 4.1 Points

| Field | Type   | Required | Rules            |
| ----- | ------ | -------- | ---------------- |
| `x`   | number | yes      | Finite.          |
| `y`   | number | yes      | Finite.          |

Unknown members on a point are preserved.

### 4.2 Pressure

`pressure` is a normalized per-sample force, one number per point, in the same
order as `points`: value `i` belongs to `points[i]`. Each value is in `[0, 1]`.
When present, the array length must equal `points.length`.

Pressure is optional metadata for rendering. `width` stays authoritative even
when pressure exists.

### 4.3 Tilt

`tilt` is a per-sample array aligned with `points`. Each entry is either `null`
(no tilt sample for that point) or:

| Field      | Type   | Required | Rules                                  |
| ---------- | ------ | -------- | -------------------------------------- |
| `altitude` | number | yes      | Degrees in `[0, 90]`; 90 is perpendicular to the page. |
| `azimuth`  | number | yes      | Degrees in `[0, 360)`, clockwise from +x. |

When present, the array length must equal `points.length`. Unknown members
inside a tilt sample are not preserved in v1; the sample is rebuilt from the two
known angles.

### 4.4 Timestamps

Timestamps, when present, are ISO 8601 date-time strings with a timezone
(`Z` or an offset). Date-only strings are not valid.

## 5. Text elements

Text added to the page, either typed or produced by recognition.

| Field       | Type   | Required | Rules                                   |
| ----------- | ------ | -------- | --------------------------------------- |
| `id`        | string | yes      | Non-empty, unique within the document.  |
| `x`         | number | yes      | Finite; top-left of the text box in page points. |
| `y`         | number | yes      | Finite; top-left of the text box in page points. |
| `text`      | string | yes      | May be empty. Untrusted when rendered.   |
| `font_size` | number | no       | Finite and > 0, in page points.          |
| `color`     | string | no       | CSS color string.                       |
| `width`     | number | no       | Finite and > 0, in page points.          |
| `height`    | number | no       | Finite and > 0, in page points.          |
| `rotation`  | number | no       | Finite; degrees clockwise.               |
| `opacity`   | number | no       | In `[0, 1]`.                             |

Unknown members are preserved.

## 6. Image elements

Raster content embedded in the page (for example a pasted diagram or a scanned
worksheet fragment).

| Field       | Type   | Required | Rules                                          |
| ----------- | ------ | -------- | ---------------------------------------------- |
| `id`        | string | yes      | Non-empty, unique within the document.         |
| `x`         | number | yes      | Finite; top-left in page points.                |
| `y`         | number | yes      | Finite; top-left in page points.                |
| `width`     | number | yes      | Finite and > 0, in page points.                 |
| `height`    | number | yes      | Finite and > 0, in page points.                 |
| `mime_type` | string | yes      | Non-empty media type, e.g. `image/png`.         |
| `data`      | string | yes      | Base64 payload, no `data:` prefix.              |
| `rotation`  | number | no       | Finite; degrees clockwise.                     |
| `opacity`   | number | no       | In `[0, 1]`.                                   |

Unknown members are preserved.

## 7. Metadata

Descriptive information. Metadata must never change how the page is
interpreted; `platform` in particular is provenance only.

| Field         | Type     | Required | Rules                                     |
| ------------- | -------- | -------- | ----------------------------------------- |
| `title`       | string   | no       | Human-readable page title.                 |
| `created_at`  | string   | no       | ISO 8601 date-time.                        |
| `updated_at`  | string   | no       | ISO 8601 date-time.                        |
| `platform`    | string   | no       | Provenance: `ios`, `android`, `web`, ...   |
| `app_version` | string   | no       | Version of the writing application.        |
| `device`      | string   | no       | Human-readable device description.         |
| `tags`        | string[] | no       | Each entry a string.                       |

Unknown members are preserved.

## 8. Unknown fields

A v1 parser may receive a document written by a later v1-compatible writer that
added fields. Those fields must not be lost:

- The parser keeps unknown members in an `extra` bag on the document, on
  metadata, on each stroke, on each point, and on each text and image element.
- The serializer spreads the bag back at the same level, next to the known
  fields. **Known fields win** if a name ever collides.
- `extra` is an in-memory concept. It must never appear as a literal key in
  serialized JSON.

This lets a newer client's data survive a round trip through an older client,
which is essential when two students' devices run different app versions.

## 9. Versioning

`format_version` is an integer >= 1 and is checked before anything else.

| Situation                            | Behavior                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `format_version` is 1                | Validate against this specification.                                     |
| `format_version` is greater than 1   | Reject with `UNSUPPORTED_VERSION`. Never partially interpret the document. |
| `format_version` is less than 1, fractional, missing or not a number | Reject with `INVALID_DOCUMENT`. |
| `format_version` is a future version but other fields look familiar | Still `UNSUPPORTED_VERSION`. The version decides, not the payload. |

Rules for writers of future versions:

- Older versions are migrated **explicitly** before parsing (a migration step
  per version), never by best-effort field guessing. No migrations exist yet
  because v1 is the first version.
- Adding an optional field that old parsers can ignore does not require a
  version bump, because old parsers preserve unknown fields (§8).
- Changing the meaning of a field, removing a field, or changing validation in
  a way that old data would fail requires a version bump.
- A newer client must not rewrite a document it cannot fully understand: if it
  opens a future-version document it should refuse to edit rather than
  truncate the student's work.

`UNSUPPORTED_VERSION` is distinct from `INVALID_DOCUMENT` so a client can say
"update the app" instead of "this file is broken".

## 10. Degrading pressure and tilt

Not every platform or input device reports the same properties. The rules are:

1. **Absent stays absent.** If the device gives no pressure or tilt, the writer
   omits the field. A parser never invents `0.5` pressure or a perpendicular
   tilt sample.
2. **Per-sample gaps use `null`.** A `tilt` array may contain `null` where the
   point has no sample; the array itself is omitted when no point has one.
3. **Missing data never invalidates a document.** Pressure and tilt are
   rendering hints, not content.
4. **Renderers fall back.** Without pressure, draw with `width`. Without tilt,
   draw a round nib. A `null` tilt sample is treated as perpendicular for that
   point.
5. **Width is authoritative.** Pressure may modulate the rendered thickness,
   but the stored `width` is the documented base and must be preserved.

Typical mapping, for adapters (not part of the wire format):

| Source                  | `pressure`                                   | `tilt`                                              |
| ----------------------- | -------------------------------------------- | --------------------------------------------------- |
| iOS, Apple Pencil       | `UITouch.force / maximumPossibleForce`        | `altitudeAngle`, `azimuthAngle` (radians -> degrees) |
| Android, active stylus  | `MotionEvent` pressure, normalized to `[0, 1]`| `AXIS_TILT` / `AXIS_ORIENTATION` when reported       |
| Finger touch            | omit                                         | omit                                                |
| Web, pointer events     | `PointerEvent.pressure` when the device reports it | omit unless the platform reports tilt          |

The fixtures `ios-page.json` (pressure and tilt) and `android-page.json`
(pressure only, and one stroke with neither) show the same page written with
different sensors.

## 11. Validation

`parseDocument` rejects with `INVALID_DOCUMENT` when:

- the input is not a JSON object, or JSON text is malformed;
- `format_version` is not an integer >= 1;
- `page_id` is missing, not a string or empty;
- `coordinate_system` is missing or unknown;
- `page_size.width` or `page_size.height` is not finite and > 0;
- `strokes`, `text_elements` or `image_elements` is present but not an array;
- a stroke lacks `id`, `points`, `tool`, `color`, `width` or `opacity`, or has a
  non-finite width below 0 or an opacity outside `[0, 1]`;
- a point has a non-finite or missing `x`/`y`;
- `pressure` does not align with `points` or a sample is outside `[0, 1]`;
- a `tilt` sample is malformed or out of range;
- an optional timestamp is not ISO 8601;
- a text or image element has the wrong type for a declared field.

The failure message names the failing path, e.g. `strokes[0].width: expected a
number greater than or equal to 0`, so a bug report can point at the exact
field.

## 12. Fixtures

| File                | Purpose                                                                 |
| ------------------- | ----------------------------------------------------------------------- |
| `ios-page.json`     | Full page written on iOS: pressure, tilt, timestamps, platform extras.   |
| `android-page.json` | The same page written on Android: pressure only on one stroke, no tilt, platform extras. |
| `unknown-fields.json` | Unknown members at document, metadata, stroke, point, text and image level. |
| `future-version.json` | A `format_version: 2` document that v1 parsers must refuse.           |

The iOS and Android fixtures carry the same page content. After dropping
platform-specific extras and optional rendering data they normalize to the same
structure, which is what the "same page on both platforms" test asserts.

## 13. Example

A minimal valid document:

```json
{
  "format_version": 1,
  "page_id": "page-example",
  "coordinate_system": "points-top-left",
  "page_size": { "width": 595, "height": 842 },
  "strokes": [
    {
      "id": "stroke-1",
      "points": [{ "x": 72, "y": 160 }, { "x": 90, "y": 170 }],
      "tool": "pen",
      "color": "#1F2933",
      "width": 2.5,
      "opacity": 1
    }
  ]
}
```

`text_elements`, `image_elements` and `metadata` are omitted here; a parser
defaults them to `[]`, `[]` and `{}`.

## 14. Future work

Open points for later revisions, not decided in v1:

- a migration registry once a version 2 exists;
- maximum document size and limits for embedded base64 images;
- whether large images should be external assets referenced from the document;
- integrity checksums or signatures for documents in transit;
- multi-page bundles (v1 describes exactly one page).
