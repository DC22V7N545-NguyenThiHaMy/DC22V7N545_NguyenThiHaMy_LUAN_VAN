// Geometry of the avatar cropper, in stage units: the square stage is CROP_STAGE wide whatever its size on screen.
export const CROP_STAGE = 260;
export const MAX_ZOOM = 3;

export interface Size { width: number; height: number }
export interface Offset { x: number; y: number }

// At zoom 1 the short side of the photo exactly fills the stage.
export const cropScale = (size: Size, zoom: number) => (CROP_STAGE / Math.min(size.width, size.height)) * zoom;

// The photo always covers the stage: it can never be dragged far enough to show an empty edge.
export function clampOffset(offset: Offset, size: Size, zoom: number): Offset {
  const scale = cropScale(size, zoom);
  return {
    x: Math.min(0, Math.max(CROP_STAGE - size.width * scale, offset.x)),
    y: Math.min(0, Math.max(CROP_STAGE - size.height * scale, offset.y)),
  };
}

export const centredOffset = (size: Size, zoom = 1): Offset => {
  const scale = cropScale(size, zoom);
  return { x: (CROP_STAGE - size.width * scale) / 2, y: (CROP_STAGE - size.height * scale) / 2 };
};

// Zooming keeps whatever is at the centre of the stage where it is.
export function zoomOffset(offset: Offset, size: Size, from: number, to: number): Offset {
  const ratio = cropScale(size, to) / cropScale(size, from);
  const middle = CROP_STAGE / 2;
  return clampOffset({ x: middle - (middle - offset.x) * ratio, y: middle - (middle - offset.y) * ratio }, size, to);
}

// The square of the original photo, in its own pixels, that the stage is showing.
export function cropSource(offset: Offset, size: Size, zoom: number) {
  const scale = cropScale(size, zoom);
  return { x: -offset.x / scale, y: -offset.y / scale, side: CROP_STAGE / scale };
}
