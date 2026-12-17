/**
 * Wire-format types for the drawing document.
 *
 * Field names are snake_case because they are part of the interchange
 * contract shared by the iOS, Android and web clients. See
 * docs/document-format.md for the full specification.
 */

/** Highest format version this module can read and write. */
export const FORMAT_VERSION = 1;

/** A JSON-safe value. Unknown-field bags only ever contain these. */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

/**
 * Members a newer writer produced that this version does not understand.
 * They are kept verbatim so a later version can still use them.
 */
export type UnknownFields = Record<string, unknown>;

/** Coordinate systems understood by format version 1. */
export const COORDINATE_SYSTEMS = ['points-top-left'] as const;

export type CoordinateSystem = (typeof COORDINATE_SYSTEMS)[number];

/** Page dimensions in page points (1 point = 1/72 inch). */
export interface PageSize {
  width: number;
  height: number;
}

/** A single sample in page space. */
export interface PagePoint {
  x: number;
  y: number;
  /** Unknown members from a newer writer, preserved verbatim. */
  extra?: UnknownFields;
}

/** Stylus tilt for a single sample, in degrees. */
export interface TiltSample {
  /** 0 = flat against the page, 90 = perpendicular to it. */
  altitude: number;
  /** Clockwise rotation from the +x axis, in [0, 360). */
  azimuth: number;
}

export interface Stroke {
  /** Unique within the document. */
  id: string;
  points: PagePoint[];
  /** Known values: pen, pencil, marker, brush, eraser. Unknown tools fall back to pen. */
  tool: string;
  /** CSS color string, e.g. #RRGGBB or #RRGGBBAA. */
  color: string;
  /** Stroke width in page points. */
  width: number;
  /** 0 = transparent, 1 = opaque. */
  opacity: number;
  /** Per-point pressure in [0, 1], aligned with points. Absent when unavailable. */
  pressure?: number[];
  /** Per-point tilt aligned with points; null where a point has no sample. Absent when unavailable. */
  tilt?: Array<TiltSample | null>;
  /** ISO 8601 creation time. */
  timestamp?: string;
  /** Unknown members from a newer writer, preserved verbatim. */
  extra?: UnknownFields;
}

export interface TextElement {
  id: string;
  x: number;
  y: number;
  text: string;
  /** Font size in page points. */
  font_size?: number;
  color?: string;
  width?: number;
  height?: number;
  /** Clockwise rotation in degrees. */
  rotation?: number;
  /** 0 = transparent, 1 = opaque. */
  opacity?: number;
  extra?: UnknownFields;
}

export interface ImageElement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Media type of data, e.g. image/png. */
  mime_type: string;
  /** Base64 payload without a data: prefix. */
  data: string;
  /** Clockwise rotation in degrees. */
  rotation?: number;
  /** 0 = transparent, 1 = opaque. */
  opacity?: number;
  extra?: UnknownFields;
}

/** Document-level information. Never affects how the page is interpreted. */
export interface DocumentMetadata {
  title?: string;
  /** ISO 8601 timestamp. */
  created_at?: string;
  /** ISO 8601 timestamp. */
  updated_at?: string;
  /** Provenance only: ios, android, web, ... */
  platform?: string;
  app_version?: string;
  device?: string;
  tags?: string[];
  extra?: UnknownFields;
}

/**
 * A page of a student's drawing, independent of the platform that wrote it.
 * This is the authoritative copy of the work; native representations are
 * only recovery or rendering artifacts.
 */
export interface DrawingDocument {
  format_version: number;
  page_id: string;
  coordinate_system: CoordinateSystem;
  page_size: PageSize;
  strokes: Stroke[];
  text_elements: TextElement[];
  image_elements: ImageElement[];
  metadata: DocumentMetadata;
  /** Unknown members from a newer writer, preserved verbatim. */
  extra?: UnknownFields;
}

export type ParseFailureCode = 'INVALID_DOCUMENT' | 'UNSUPPORTED_VERSION';

export type ParseResult =
  | { ok: true; document: DrawingDocument }
  | { ok: false; code: ParseFailureCode; message: string };
