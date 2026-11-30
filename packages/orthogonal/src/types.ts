/** Configuration for a single image channel/layer */
export interface ChannelConfig {
  /** Layer name in neuroglancer state */
  name: string
  /** Whether the channel is currently visible */
  visible: boolean
  /** CSS color string for the channel (e.g. "#ff0000") */
  color: string
  /** Opacity 0-1 */
  opacity: number
}

/** What the image's OME-Zarr metadata says about it, for the info section of the side panel */
export interface ImageInfo {
  /** Image name from the multiscales metadata (usually the source file name), or null */
  name: string | null
  /** Full-resolution size along each axis present, by axis name (x, y, z, c, t) */
  size: Partial<Record<'x' | 'y' | 'z' | 'c' | 't', number>>
  /** Array data type, e.g. "uint16" or "float32", or null when unknown */
  dataType: string | null
  /**
   * Full-resolution voxel size along each spatial axis, in `unit`. Null when the
   * file doesn't record a physical size (see readImageInfo for how that's decided).
   */
  voxelSize: Partial<Record<'x' | 'y' | 'z', number>> | null
  /** OME unit name of the spatial axes, e.g. "micrometer" */
  unit: string | null
}

/** Props accepted by OrthogonalViewer */
export interface OrthogonalViewerProps {
  /** OME-Zarr source URL */
  source: string
  /** Initial layout mode */
  layout?: LayoutMode
}

/** Layout modes for the neuroglancer viewer */
export type LayoutMode = '4panel' | '3d' | 'xy' | 'xz' | 'yz'

/** Subset of neuroglancer state JSON we track in Vue */
export interface ViewerState {
  /** Current crosshair position [x, y, z] */
  position: [number, number, number]
  /** Detected channels from layers */
  channels: ChannelConfig[]
  /** Current layout mode */
  layout: LayoutMode
}

/** Neuroglancer serialized state (opaque JSON) */
export type NeuroglancerStateJSON = Record<string, unknown>

/** Events emitted by OrthogonalViewer */
export interface OrthogonalViewerEmits {
  (e: 'ready'): void
  (e: 'error', error: Error): void
  (e: 'state-change', state: ViewerState): void
}
