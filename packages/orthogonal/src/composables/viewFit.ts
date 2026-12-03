/**
 * Zoom so the whole image fits its panels, and the 4-Panel arrangement with XY
 * and 3D on the right.
 *
 * Neuroglancer's own defaults show cross-sections at one voxel per screen pixel,
 * so a large image opens zoomed far in, and a layout change keeps whatever zoom
 * the previous layout had. fitToView picks the zoom from the image's extent and
 * the size of each panel instead.
 */

/** [x, y, z, w] quaternion (gl-matrix order, as neuroglancer stores it). */
type Quat = ArrayLike<number>

/** Space around the image, as a share of the panel. */
const MARGIN = 1.08

/** v rotated by q. */
export function rotate(q: Quat, v: [number, number, number]): [number, number, number] {
  const [x, y, z, w] = [q[0], q[1], q[2], q[3]]
  // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ]
}

/** True when a and b are the same rotation (q and -q are the same rotation). */
function sameOrientation(a: Quat, b: Quat | undefined): boolean {
  if (!b) return false
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
  return Math.abs(Math.abs(dot) - 1) < 1e-6
}

/** Length of a box with the given extents, measured along the unit vector axis. */
function along(axis: [number, number, number], extent: number[]): number {
  return Math.abs(axis[0]) * extent[0] + Math.abs(axis[1]) * extent[1] + Math.abs(axis[2]) * extent[2]
}

/**
 * Cross-section zoom (canonical voxels per screen pixel) at which the image fits
 * every slice panel. Each panel is centered on the crosshair, so the extent that
 * must fit is twice the larger distance from the crosshair to either edge: the
 * whole image stays in view without moving the crosshair (which would change the
 * slices shown in the other panels).
 *
 * @param halfExtent per display axis, the larger distance from the crosshair to an edge, in canonical voxels
 * @param panels each slice panel's orientation and size in CSS pixels
 */
export function crossSectionFit(
  halfExtent: number[],
  panels: Array<{ orientation: Quat; width: number; height: number }>,
): number | null {
  const extent = halfExtent.map(h => 2 * h)
  let scale = 0
  for (const p of panels) {
    if (p.width < 1 || p.height < 1) continue
    const u = along(rotate(p.orientation, [1, 0, 0]), extent)
    const v = along(rotate(p.orientation, [0, 1, 0]), extent)
    scale = Math.max(scale, u / p.width, v / p.height)
  }
  return scale > 0 && Number.isFinite(scale) ? scale * MARGIN : null
}

/**
 * Neuroglancer's 3D camera: 45° vertical field of view, set back from the crosshair
 * by CAMERA_DISTANCE times the zoom (the zoom being the height of the view at the
 * crosshair).
 */
const CAMERA_DISTANCE = 1 / (2 * Math.tan(Math.PI / 8))

/**
 * 3D zoom (the height of the view at the crosshair, in canonical voxels) at which
 * the image fits the panel as seen from the current 3D orientation. The face of
 * the box nearest the camera looks larger than it is, so the zoom grows by half
 * the box's depth over the camera distance to make room for it.
 */
export function projectionFit(
  halfExtent: number[],
  orientation: Quat,
  width: number,
  height: number,
): number | null {
  if (width < 1 || height < 1) return null
  const extent = halfExtent.map(h => 2 * h)
  const u = along(rotate(orientation, [1, 0, 0]), extent)
  const v = along(rotate(orientation, [0, 1, 0]), extent)
  const halfDepth = along(rotate(orientation, [0, 0, 1]), halfExtent)
  const value = Math.max(v, (u * height) / width) + halfDepth / CAMERA_DISTANCE
  return value > 0 && Number.isFinite(value) ? value * MARGIN : null
}

/**
 * Set the cross-section and 3D zoom so the whole image fits the panels now on
 * screen. Returns false (and changes nothing) when the image bounds or the panels
 * aren't ready yet, so the caller can try again on a later frame.
 */
export function fitToView(viewer: any): boolean {
  const space = viewer?.coordinateSpace?.value
  const info = viewer?.navigationState?.displayDimensionRenderInfo?.value
  const position: Float32Array | undefined = viewer?.position?.value
  const panels: Set<any> | undefined = viewer?.display?.panels
  if (!space?.valid || !info || !position || !panels?.size) return false
  const { lowerBounds, upperBounds } = space.bounds ?? {}
  if (!lowerBounds || !upperBounds) return false

  const { displayDimensionIndices, canonicalVoxelFactors, displayRank } = info
  const halfExtent = [0, 0, 0]
  for (let i = 0; i < Math.min(3, displayRank); i++) {
    const dim = displayDimensionIndices[i]
    const lo = lowerBounds[dim], hi = upperBounds[dim], p = position[dim]
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || !Number.isFinite(p)) return false
    halfExtent[i] = Math.max(hi - p, p - lo, 0) * canonicalVoxelFactors[i]
  }
  if (halfExtent.every(h => h === 0)) return false

  // The slice panels share one zoom. When XY is on screen it decides the zoom (it's
  // the view researchers use almost all the time); otherwise every slice panel must fit.
  const slices: Array<{ orientation: Quat; width: number; height: number }> = []
  const xySlices: typeof slices = []
  const global: Quat | undefined = viewer.navigationState?.pose?.orientation?.orientation
  let perspective: { orientation: Quat; width: number; height: number } | null = null
  for (const panel of panels) {
    const width = panel.element?.clientWidth ?? 0
    const height = panel.element?.clientHeight ?? 0
    if (width < 1 || height < 1) continue
    if (panel.sliceView) {
      const orientation = panel.navigationState?.pose?.orientation?.orientation
      if (orientation) {
        slices.push({ orientation, width, height })
        // XY's panel has the viewer's own orientation; XZ and YZ are rotated from it
        if (sameOrientation(orientation, global)) xySlices.push({ orientation, width, height })
      }
    } else if (panel.sliceViews) {
      const orientation = panel.navigationState?.pose?.orientation?.orientation
      if (orientation) perspective = { orientation, width, height }
    }
  }
  if (!slices.length && !perspective) return false

  const cross = crossSectionFit(halfExtent, xySlices.length ? xySlices : slices)
  if (cross !== null) viewer.crossSectionScale.value = cross
  if (perspective) {
    const proj = projectionFit(halfExtent, perspective.orientation, perspective.width, perspective.height)
    if (proj !== null) viewer.projectionScale.value = proj
  }
  return true
}

/**
 * Call fitToView once the image and the panels are ready: each animation frame,
 * for up to maxFrames. Returns a function that cancels it.
 */
export function fitWhenReady(viewer: any, maxFrames = 600): () => void {
  let id: number | null = null
  let frames = 0
  // Two frames first, so a new layout's panels exist and have their size.
  const step = () => {
    id = null
    frames++
    if (frames >= 2 && fitToView(viewer)) return
    if (frames < maxFrames) id = requestAnimationFrame(step)
  }
  id = requestAnimationFrame(step)
  return () => {
    if (id !== null) cancelAnimationFrame(id)
    id = null
  }
}

/**
 * Replace Neuroglancer's 4-Panel arrangement with one that puts XY and 3D, the
 * views researchers use almost all the time, in the right-hand column next to
 * the controls:
 *
 *   Neuroglancer's 4panel     this one
 *   XY | XZ                   XZ | XY
 *   3D | YZ                   YZ | 3D
 *
 * It keeps the name "4panel", so saved states and the layout buttons work as
 * before. Each row is simply laid out right to left; the panels themselves are
 * Neuroglancer's own.
 */
export async function useXY3DOnRight(): Promise<void> {
  const mod: any = await import('neuroglancer/unstable/data_panel_layout.js')
  const { LAYOUTS, FourPanelLayout } = mod
  if (!LAYOUTS || !FourPanelLayout || LAYOUTS.get('4panel')?.xy3dOnRight) return

  class FourPanelXY3DRightLayout extends FourPanelLayout {
    constructor(container: any, rootElement: HTMLElement, viewer: any, crossSections: any) {
      super(container, rootElement, viewer, crossSections)
      // rootElement > column > [row (XY, XZ), row (3D, YZ)]
      const column = rootElement.firstElementChild as HTMLElement | null
      for (const row of Array.from(column?.children ?? [])) {
        ;(row as HTMLElement).style.flexDirection = 'row-reverse'
      }
    }
  }

  LAYOUTS.set('4panel', {
    xy3dOnRight: true,
    factory: (container: any, element: HTMLElement, viewer: any, crossSections: any) =>
      new FourPanelXY3DRightLayout(container, element, viewer, crossSections),
  })
}
