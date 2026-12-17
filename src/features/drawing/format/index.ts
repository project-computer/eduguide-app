export {
  COORDINATE_SYSTEMS,
  FORMAT_VERSION,
  type CoordinateSystem,
  type DocumentMetadata,
  type DrawingDocument,
  type ImageElement,
  type JsonValue,
  type PagePoint,
  type PageSize,
  type ParseFailureCode,
  type ParseResult,
  type Stroke,
  type TextElement,
  type TiltSample,
  type UnknownFields,
} from './types';

export { parseDocument, serializeDocument } from './serialize';
