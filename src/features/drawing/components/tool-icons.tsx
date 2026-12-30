import Svg, { Path } from 'react-native-svg';

export type ToolIconName =
  | 'pen'
  | 'eraser'
  | 'undo'
  | 'redo'
  | 'check'
  | 'cloudOff'
  | 'chevronLeft'
  | 'chevronRight'
  | 'close';

/** Stroke paths on a 24x24 grid, matching the web client's Phosphor icons. */
const PATHS: Record<ToolIconName, readonly string[]> = {
  pen: ['M4 20l4-1 11-11-3-3L5 16z', 'M14 6l3 3'],
  eraser: ['M7 20h11', 'M5 15l9-9 5 5-6 6H8z'],
  undo: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  redo: ['M15 14l5-5-5-5', 'M20 9H10a6 6 0 0 0 0 12h3'],
  check: ['M20 6L9 17l-5-5'],
  cloudOff: ['M4 4l16 16', 'M7 18h9a4 4 0 0 0 .8-7.9A6 6 0 0 0 6.3 8.6 4.5 4.5 0 0 0 7 18z'],
  chevronLeft: ['M15 18l-6-6 6-6'],
  chevronRight: ['M9 18l6-6-6-6'],
  close: ['M18 6L6 18', 'M6 6l12 12'],
};

export function ToolIcon({
  name,
  color,
  size = 22,
}: {
  name: ToolIconName;
  color: string;
  size?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round">
      {PATHS[name].map((d, index) => (
        <Path key={index} d={d} />
      ))}
    </Svg>
  );
}
