import {
  COORDINATE_SYSTEMS,
  FORMAT_VERSION,
  type CoordinateSystem,
  type DocumentMetadata,
  type DrawingDocument,
  type ImageElement,
  type JsonValue,
  type PagePoint,
  type PageSize,
  type ParseResult,
  type Stroke,
  type TextElement,
  type TiltSample,
  type UnknownFields,
} from './types';

/**
 * Raised while validating a document. Kept internal: callers see ParseResult
 * or an Error from serializeDocument instead.
 */
class DocumentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentValidationError';
  }
}

const fail = (path: string, message: string): never => {
  throw new DocumentValidationError(`${path}: ${message}`);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const requireRecord = (value: unknown, path: string): Record<string, unknown> =>
  isRecord(value) ? value : fail(path, 'expected an object');

const requireArray = (value: unknown, path: string): unknown[] =>
  Array.isArray(value) ? value : fail(path, 'expected an array');

const requireString = (value: unknown, path: string): string =>
  typeof value === 'string' ? value : fail(path, 'expected a string');

const requireNonEmptyString = (value: unknown, path: string): string => {
  const text = requireString(value, path);
  return text.length > 0 ? text : fail(path, 'expected a non-empty string');
};

const requireFiniteNumber = (value: unknown, path: string): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? value
    : fail(path, 'expected a finite number');

const requirePositiveNumber = (value: unknown, path: string): number => {
  const number = requireFiniteNumber(value, path);
  return number > 0 ? number : fail(path, 'expected a number greater than 0');
};

const requireNonNegativeNumber = (value: unknown, path: string): number => {
  const number = requireFiniteNumber(value, path);
  return number >= 0 ? number : fail(path, 'expected a number greater than or equal to 0');
};

const requireUnitInterval = (value: unknown, path: string): number => {
  const number = requireFiniteNumber(value, path);
  return number >= 0 && number <= 1 ? number : fail(path, 'expected a number between 0 and 1');
};

const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const requireIsoTimestamp = (value: unknown, path: string): string => {
  const text = requireString(value, path);
  if (!ISO_TIMESTAMP.test(text) || Number.isNaN(Date.parse(text))) {
    fail(path, 'expected an ISO 8601 timestamp');
  }
  return text;
};

const optionalString = (value: unknown, path: string): string | undefined =>
  value === undefined ? undefined : requireString(value, path);

const optionalIsoTimestamp = (value: unknown, path: string): string | undefined =>
  value === undefined ? undefined : requireIsoTimestamp(value, path);

const optionalPositiveNumber = (value: unknown, path: string): number | undefined =>
  value === undefined ? undefined : requirePositiveNumber(value, path);

const optionalFiniteNumber = (value: unknown, path: string): number | undefined =>
  value === undefined ? undefined : requireFiniteNumber(value, path);

const optionalUnitInterval = (value: unknown, path: string): number | undefined =>
  value === undefined ? undefined : requireUnitInterval(value, path);

const optionalStringArray = (value: unknown, path: string): string[] | undefined => {
  if (value === undefined) {
    return undefined;
  }
  return requireArray(value, path).map((entry, index) => requireString(entry, `${path}[${index}]`));
};

const DOCUMENT_FIELDS: ReadonlySet<string> = new Set([
  'format_version',
  'page_id',
  'coordinate_system',
  'page_size',
  'strokes',
  'text_elements',
  'image_elements',
  'metadata',
]);

const POINT_FIELDS: ReadonlySet<string> = new Set(['x', 'y']);

const STROKE_FIELDS: ReadonlySet<string> = new Set([
  'id',
  'points',
  'tool',
  'color',
  'width',
  'opacity',
  'pressure',
  'tilt',
  'timestamp',
]);

const TEXT_ELEMENT_FIELDS: ReadonlySet<string> = new Set([
  'id',
  'x',
  'y',
  'text',
  'font_size',
  'color',
  'width',
  'height',
  'rotation',
  'opacity',
]);

const IMAGE_ELEMENT_FIELDS: ReadonlySet<string> = new Set([
  'id',
  'x',
  'y',
  'width',
  'height',
  'mime_type',
  'data',
  'rotation',
  'opacity',
]);

const METADATA_FIELDS: ReadonlySet<string> = new Set([
  'title',
  'created_at',
  'updated_at',
  'platform',
  'app_version',
  'device',
  'tags',
]);

const collectUnknownFields = (
  source: Record<string, unknown>,
  known: ReadonlySet<string>,
): UnknownFields => {
  const extra: UnknownFields = {};
  for (const key of Object.keys(source)) {
    if (!known.has(key)) {
      extra[key] = source[key];
    }
  }
  return extra;
};

const extraProperty = (extra: UnknownFields): { extra?: UnknownFields } =>
  Object.keys(extra).length > 0 ? { extra } : {};

const parsePoint = (input: unknown, path: string): PagePoint => {
  const record = requireRecord(input, path);
  const extra = collectUnknownFields(record, POINT_FIELDS);
  return {
    x: requireFiniteNumber(record.x, `${path}.x`),
    y: requireFiniteNumber(record.y, `${path}.y`),
    ...extraProperty(extra),
  };
};

const parseTiltSample = (input: unknown, path: string): TiltSample => {
  const record = requireRecord(input, path);
  const altitude = requireFiniteNumber(record.altitude, `${path}.altitude`);
  if (altitude < 0 || altitude > 90) {
    fail(`${path}.altitude`, 'expected an angle between 0 and 90 degrees');
  }
  const azimuth = requireFiniteNumber(record.azimuth, `${path}.azimuth`);
  if (azimuth < 0 || azimuth >= 360) {
    fail(`${path}.azimuth`, 'expected an angle in [0, 360) degrees');
  }
  return { altitude, azimuth };
};

const parsePressure = (
  input: unknown,
  path: string,
  pointCount: number,
): number[] | undefined => {
  if (input === undefined) {
    return undefined;
  }
  const samples = requireArray(input, path);
  if (samples.length !== pointCount) {
    fail(path, `expected ${pointCount} samples, one per point`);
  }
  return samples.map((sample, index) => requireUnitInterval(sample, `${path}[${index}]`));
};

const parseTilt = (
  input: unknown,
  path: string,
  pointCount: number,
): Array<TiltSample | null> | undefined => {
  if (input === undefined) {
    return undefined;
  }
  const samples = requireArray(input, path);
  if (samples.length !== pointCount) {
    fail(path, `expected ${pointCount} samples, one per point`);
  }
  return samples.map((sample, index) =>
    sample === null ? null : parseTiltSample(sample, `${path}[${index}]`),
  );
};

const parseStroke = (input: unknown, path: string): Stroke => {
  const record = requireRecord(input, path);
  const points = requireArray(record.points, `${path}.points`).map((point, index) =>
    parsePoint(point, `${path}.points[${index}]`),
  );
  const pressure = parsePressure(record.pressure, `${path}.pressure`, points.length);
  const tilt = parseTilt(record.tilt, `${path}.tilt`, points.length);
  const timestamp = optionalIsoTimestamp(record.timestamp, `${path}.timestamp`);
  return {
    id: requireNonEmptyString(record.id, `${path}.id`),
    points,
    tool: requireNonEmptyString(record.tool, `${path}.tool`),
    color: requireNonEmptyString(record.color, `${path}.color`),
    width: requireNonNegativeNumber(record.width, `${path}.width`),
    opacity: requireUnitInterval(record.opacity, `${path}.opacity`),
    ...(pressure === undefined ? {} : { pressure }),
    ...(tilt === undefined ? {} : { tilt }),
    ...(timestamp === undefined ? {} : { timestamp }),
    ...extraProperty(collectUnknownFields(record, STROKE_FIELDS)),
  };
};

const parseTextElement = (input: unknown, path: string): TextElement => {
  const record = requireRecord(input, path);
  const fontSize = optionalPositiveNumber(record.font_size, `${path}.font_size`);
  const color = optionalString(record.color, `${path}.color`);
  const width = optionalPositiveNumber(record.width, `${path}.width`);
  const height = optionalPositiveNumber(record.height, `${path}.height`);
  const rotation = optionalFiniteNumber(record.rotation, `${path}.rotation`);
  const opacity = optionalUnitInterval(record.opacity, `${path}.opacity`);
  return {
    id: requireNonEmptyString(record.id, `${path}.id`),
    x: requireFiniteNumber(record.x, `${path}.x`),
    y: requireFiniteNumber(record.y, `${path}.y`),
    text: requireString(record.text, `${path}.text`),
    ...(fontSize === undefined ? {} : { font_size: fontSize }),
    ...(color === undefined ? {} : { color }),
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    ...(rotation === undefined ? {} : { rotation }),
    ...(opacity === undefined ? {} : { opacity }),
    ...extraProperty(collectUnknownFields(record, TEXT_ELEMENT_FIELDS)),
  };
};

const parseImageElement = (input: unknown, path: string): ImageElement => {
  const record = requireRecord(input, path);
  const rotation = optionalFiniteNumber(record.rotation, `${path}.rotation`);
  const opacity = optionalUnitInterval(record.opacity, `${path}.opacity`);
  return {
    id: requireNonEmptyString(record.id, `${path}.id`),
    x: requireFiniteNumber(record.x, `${path}.x`),
    y: requireFiniteNumber(record.y, `${path}.y`),
    width: requirePositiveNumber(record.width, `${path}.width`),
    height: requirePositiveNumber(record.height, `${path}.height`),
    mime_type: requireNonEmptyString(record.mime_type, `${path}.mime_type`),
    data: requireString(record.data, `${path}.data`),
    ...(rotation === undefined ? {} : { rotation }),
    ...(opacity === undefined ? {} : { opacity }),
    ...extraProperty(collectUnknownFields(record, IMAGE_ELEMENT_FIELDS)),
  };
};

const parseMetadata = (input: unknown, path: string): DocumentMetadata => {
  if (input === undefined) {
    return {};
  }
  const record = requireRecord(input, path);
  const title = optionalString(record.title, `${path}.title`);
  const createdAt = optionalIsoTimestamp(record.created_at, `${path}.created_at`);
  const updatedAt = optionalIsoTimestamp(record.updated_at, `${path}.updated_at`);
  const platform = optionalString(record.platform, `${path}.platform`);
  const appVersion = optionalString(record.app_version, `${path}.app_version`);
  const device = optionalString(record.device, `${path}.device`);
  const tags = optionalStringArray(record.tags, `${path}.tags`);
  return {
    ...(title === undefined ? {} : { title }),
    ...(createdAt === undefined ? {} : { created_at: createdAt }),
    ...(updatedAt === undefined ? {} : { updated_at: updatedAt }),
    ...(platform === undefined ? {} : { platform }),
    ...(appVersion === undefined ? {} : { app_version: appVersion }),
    ...(device === undefined ? {} : { device }),
    ...(tags === undefined ? {} : { tags }),
    ...extraProperty(collectUnknownFields(record, METADATA_FIELDS)),
  };
};

const parsePageSize = (input: unknown, path: string): PageSize => {
  const record = requireRecord(input, path);
  return {
    width: requirePositiveNumber(record.width, `${path}.width`),
    height: requirePositiveNumber(record.height, `${path}.height`),
  };
};

const parseCoordinateSystem = (input: unknown, path: string): CoordinateSystem => {
  const value = requireString(input, path);
  const known = COORDINATE_SYSTEMS.find((candidate) => candidate === value);
  return (
    known ??
    fail(
      path,
      `unsupported coordinate system "${value}" (expected one of: ${COORDINATE_SYSTEMS.join(', ')})`,
    )
  );
};

const parseFormatVersion = (value: unknown): number => {
  const version = requireFiniteNumber(value, 'format_version');
  if (!Number.isInteger(version) || version < 1) {
    fail('format_version', 'expected an integer greater than or equal to 1');
  }
  return version;
};

const parseDocumentV1 = (record: Record<string, unknown>): DrawingDocument => {
  const strokes = requireArray(record.strokes, 'strokes').map((stroke, index) =>
    parseStroke(stroke, `strokes[${index}]`),
  );
  const textElements =
    record.text_elements === undefined
      ? []
      : requireArray(record.text_elements, 'text_elements').map((element, index) =>
          parseTextElement(element, `text_elements[${index}]`),
        );
  const imageElements =
    record.image_elements === undefined
      ? []
      : requireArray(record.image_elements, 'image_elements').map((element, index) =>
          parseImageElement(element, `image_elements[${index}]`),
        );
  return {
    format_version: FORMAT_VERSION,
    page_id: requireNonEmptyString(record.page_id, 'page_id'),
    coordinate_system: parseCoordinateSystem(record.coordinate_system, 'coordinate_system'),
    page_size: parsePageSize(record.page_size, 'page_size'),
    strokes,
    text_elements: textElements,
    image_elements: imageElements,
    metadata: parseMetadata(record.metadata, 'metadata'),
    ...extraProperty(collectUnknownFields(record, DOCUMENT_FIELDS)),
  };
};

/**
 * Reads a drawing document from JSON text or an already-parsed value.
 * Never partially interprets a document written by a newer format version.
 */
export const parseDocument = (input: unknown): ParseResult => {
  let value = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, code: 'INVALID_DOCUMENT', message: 'document: invalid JSON' };
    }
  }

  try {
    const record = requireRecord(value, 'document');
    const version = parseFormatVersion(record.format_version);
    if (version > FORMAT_VERSION) {
      return {
        ok: false,
        code: 'UNSUPPORTED_VERSION',
        message: `format_version: ${version} is newer than the supported version ${FORMAT_VERSION}`,
      };
    }
    return { ok: true, document: parseDocumentV1(record) };
  } catch (error) {
    if (error instanceof DocumentValidationError) {
      return { ok: false, code: 'INVALID_DOCUMENT', message: error.message };
    }
    throw error;
  }
};

const toWirePoint = (point: PagePoint): Record<string, unknown> => ({
  ...point.extra,
  x: point.x,
  y: point.y,
});

const toWireTiltSample = (sample: TiltSample): Record<string, unknown> => ({
  altitude: sample.altitude,
  azimuth: sample.azimuth,
});

const toWireStroke = (stroke: Stroke): Record<string, unknown> => ({
  ...stroke.extra,
  id: stroke.id,
  points: stroke.points.map(toWirePoint),
  tool: stroke.tool,
  color: stroke.color,
  width: stroke.width,
  opacity: stroke.opacity,
  ...(stroke.pressure === undefined ? {} : { pressure: [...stroke.pressure] }),
  ...(stroke.tilt === undefined
    ? {}
    : {
        tilt: stroke.tilt.map((sample) => (sample === null ? null : toWireTiltSample(sample))),
      }),
  ...(stroke.timestamp === undefined ? {} : { timestamp: stroke.timestamp }),
});

const toWireTextElement = (element: TextElement): Record<string, unknown> => ({
  ...element.extra,
  id: element.id,
  x: element.x,
  y: element.y,
  text: element.text,
  ...(element.font_size === undefined ? {} : { font_size: element.font_size }),
  ...(element.color === undefined ? {} : { color: element.color }),
  ...(element.width === undefined ? {} : { width: element.width }),
  ...(element.height === undefined ? {} : { height: element.height }),
  ...(element.rotation === undefined ? {} : { rotation: element.rotation }),
  ...(element.opacity === undefined ? {} : { opacity: element.opacity }),
});

const toWireImageElement = (element: ImageElement): Record<string, unknown> => ({
  ...element.extra,
  id: element.id,
  x: element.x,
  y: element.y,
  width: element.width,
  height: element.height,
  mime_type: element.mime_type,
  data: element.data,
  ...(element.rotation === undefined ? {} : { rotation: element.rotation }),
  ...(element.opacity === undefined ? {} : { opacity: element.opacity }),
});

const toWireMetadata = (metadata: DocumentMetadata): Record<string, unknown> => ({
  ...metadata.extra,
  ...(metadata.title === undefined ? {} : { title: metadata.title }),
  ...(metadata.created_at === undefined ? {} : { created_at: metadata.created_at }),
  ...(metadata.updated_at === undefined ? {} : { updated_at: metadata.updated_at }),
  ...(metadata.platform === undefined ? {} : { platform: metadata.platform }),
  ...(metadata.app_version === undefined ? {} : { app_version: metadata.app_version }),
  ...(metadata.device === undefined ? {} : { device: metadata.device }),
  ...(metadata.tags === undefined ? {} : { tags: [...metadata.tags] }),
});

const toWireDocument = (document: DrawingDocument): Record<string, unknown> => ({
  ...document.extra,
  format_version: document.format_version,
  page_id: document.page_id,
  coordinate_system: document.coordinate_system,
  page_size: { width: document.page_size.width, height: document.page_size.height },
  strokes: document.strokes.map(toWireStroke),
  text_elements: document.text_elements.map(toWireTextElement),
  image_elements: document.image_elements.map(toWireImageElement),
  metadata: toWireMetadata(document.metadata),
});

const canonicalize = (value: unknown): JsonValue => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Cannot serialize a non-finite number');
    }
    return value;
  }
  if (Array.isArray(value)) {
    const entries: unknown[] = value;
    return entries.map((entry) => canonicalize(entry));
  }
  if (isRecord(value)) {
    const result: { [key: string]: JsonValue } = {};
    for (const key of Object.keys(value).sort()) {
      const entry = value[key];
      if (entry === undefined) {
        continue;
      }
      result[key] = canonicalize(entry);
    }
    return result;
  }
  throw new Error(`Cannot serialize a value of type ${typeof value}`);
};

/**
 * Writes the canonical JSON text for a document: object keys sorted at every
 * level, array order preserved, unknown fields spread back at their level.
 * Refuses to emit an invalid document.
 */
export const serializeDocument = (document: DrawingDocument): string => {
  const wire = toWireDocument(document);
  const validation = parseDocument(wire);
  if (!validation.ok) {
    throw new Error(`Cannot serialize an invalid drawing document: ${validation.message}`);
  }
  return JSON.stringify(canonicalize(wire));
};
