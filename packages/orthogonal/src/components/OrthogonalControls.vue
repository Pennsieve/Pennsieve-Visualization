<template>
  <aside class="ortho-controls" :class="{ 'ortho-controls--collapsed': collapsed }">
    <!-- Collapse / expand. Collapsed, the column shrinks to this strip. -->
    <button
      class="ortho-controls__toggle"
      @click="$emit('toggle-collapsed')"
      :title="collapsed ? 'Show controls' : 'Hide controls'"
      :aria-expanded="!collapsed"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path
          v-if="collapsed"
          d="M9 3L5 7L9 11"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          v-else
          d="M5 3L9 7L5 11"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <span class="ortho-controls__toggle-label">Controls</span>
    </button>

    <div v-if="!collapsed && ready" class="ortho-controls__body">
      <!-- Layout toggles -->
      <div class="ortho-controls__section">
        <div class="ortho-controls__label">Layout</div>
        <div class="ortho-controls__layout-buttons">
          <button
            v-for="mode in layoutModes"
            :key="mode.value"
            :class="['ortho-controls__btn', { 'ortho-controls__btn--active': layout === mode.value }]"
            @click="$emit('set-layout', mode.value)"
            :title="mode.label"
          >
            {{ mode.label }}
          </button>
        </div>
      </div>

      <!-- Brightness -->
      <div class="ortho-controls__section">
        <div class="ortho-controls__label-row">
          <span class="ortho-controls__label">Brightness</span>
          <button
            v-if="brightness !== 0"
            class="ortho-controls__reset"
            @click="$emit('set-brightness', 0)"
            title="Back to the default brightness"
          >
            Reset
          </button>
        </div>
        <input
          class="ortho-controls__slider"
          type="range"
          :min="-BRIGHTNESS_MAX_STOPS"
          :max="BRIGHTNESS_MAX_STOPS"
          step="0.05"
          :value="brightness"
          @input="$emit('set-brightness', Number(($event.target as HTMLInputElement).value))"
          @dblclick="$emit('set-brightness', 0)"
          title="Drag left to darken, right to brighten (double-click to reset)"
        />
      </div>

      <!-- Black level -->
      <div v-if="hasDisplayRange" class="ortho-controls__section">
        <div class="ortho-controls__label-row">
          <span class="ortho-controls__label">Black level</span>
          <button
            v-if="blackLevel !== 0"
            class="ortho-controls__reset"
            @click="$emit('set-black-level', 0)"
            title="Back to the default black level"
          >
            Reset
          </button>
        </div>
        <input
          class="ortho-controls__slider"
          type="range"
          :min="BLACK_LEVEL_MIN"
          :max="BLACK_LEVEL_MAX"
          step="0.01"
          :value="blackLevel"
          @input="$emit('set-black-level', Number(($event.target as HTMLInputElement).value))"
          @dblclick="$emit('set-black-level', 0)"
          title="Drag right to hide more background, left to bring back faint signal (double-click to reset)"
        />
      </div>

      <!-- Channel list -->
      <div v-if="channels.length > 0" class="ortho-controls__section">
        <div class="ortho-controls__label">Channels</div>
        <div class="ortho-controls__channels">
          <label
            v-for="(ch, i) in channels"
            :key="i"
            class="ortho-controls__channel"
            :title="[ch.name, channelDetail(i)].filter(Boolean).join('\n')"
          >
            <input
              type="checkbox"
              :checked="ch.visible"
              @change="$emit('toggle-channel', i, ($event.target as HTMLInputElement).checked)"
            />
            <span
              class="ortho-controls__swatch"
              :style="{ backgroundColor: ch.color }"
            ></span>
            <span class="ortho-controls__channel-text">
              <span class="ortho-controls__channel-name">{{ ch.name }}</span>
              <span v-if="channelDetail(i)" class="ortho-controls__channel-detail">{{ channelDetail(i) }}</span>
            </span>
          </label>
        </div>
      </div>

      <!-- Image metadata -->
      <div v-if="infoRows.length || imageInfo?.name" class="ortho-controls__section">
        <div class="ortho-controls__label">Image</div>
        <div v-if="imageInfo?.name" class="ortho-controls__image-name" :title="imageInfo.name">
          {{ imageInfo.name }}
        </div>
        <div v-if="imageInfo?.nifti?.description" class="ortho-controls__image-desc">
          {{ imageInfo.nifti.description }}
        </div>
        <dl class="ortho-controls__info">
          <template v-for="row in infoRows" :key="row.label">
            <dt :title="row.hint">{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </template>
        </dl>
      </div>

      <!-- Position display -->
      <div class="ortho-controls__section">
        <div class="ortho-controls__label">Position</div>
        <div class="ortho-controls__position">
          <span>X: {{ position[0].toFixed(1) }}</span>
          <span>Y: {{ position[1].toFixed(1) }}</span>
          <span>Z: {{ position[2].toFixed(1) }}</span>
        </div>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ChannelConfig, ImageInfo, LayoutMode } from '../types'
import { BRIGHTNESS_MAX_STOPS, BLACK_LEVEL_MIN, BLACK_LEVEL_MAX } from '../composables/useNeuroglancer'

const props = defineProps<{
  channels: ChannelConfig[]
  position: [number, number, number]
  layout: LayoutMode
  brightness: number
  blackLevel: number
  hasDisplayRange: boolean
  imageInfo: ImageInfo | null
  collapsed: boolean
  /** False while the viewer loads or after an error: the column shows only its toggle */
  ready: boolean
}>()

defineEmits<{
  'toggle-channel': [index: number, visible: boolean]
  'set-layout': [mode: LayoutMode]
  'set-brightness': [stops: number]
  'set-black-level': [share: number]
  'toggle-collapsed': []
}>()

const layoutModes = [
  { value: '4panel' as const, label: '4-Panel' },
  { value: 'xy' as const, label: 'XY' },
  { value: 'xz' as const, label: 'XZ' },
  { value: 'yz' as const, label: 'YZ' },
  { value: '3d' as const, label: '3D' },
]

const UNIT_SYMBOL: Record<string, string> = {
  nanometer: 'nm',
  micrometer: 'µm',
  millimeter: 'mm',
  centimeter: 'cm',
  meter: 'm',
}
const UNIT_METERS: Record<string, number> = {
  nanometer: 1e-9,
  micrometer: 1e-6,
  millimeter: 1e-3,
  centimeter: 1e-2,
  meter: 1,
}

/** 3 significant digits, without trailing zeros: 0.65, 5.08, 124 */
function num(v: number): string {
  return String(Number(v.toPrecision(3)))
}

/** A length in meters in the unit that reads best: µm under 1 mm, mm under 10 cm, else cm. */
function length(meters: number): [number, string] {
  if (meters < 1e-3) return [meters / 1e-6, 'µm']
  if (meters < 0.1) return [meters / 1e-3, 'mm']
  return [meters / 1e-2, 'cm']
}

function bitDepth(dataType: string): string {
  const m = /^(u?int|float)(\d+)$/.exec(dataType)
  if (!m) return dataType
  return m[1] === 'float' ? `${m[2]}-bit float` : `${m[2]}-bit`
}

/**
 * The image facts researchers check first, in order: pixel dimensions, physical
 * resolution, real-world extent, and bit depth. Rows the metadata can't support are
 * left out rather than shown as guesses.
 */
/**
 * Dye and wavelengths for channel i, e.g. "Alexa Fluor 488 · 488/518 nm", from the
 * acquisition metadata. Matched by position, and only when the channel counts agree,
 * so a mismatch shows nothing rather than another channel's dye.
 */
function channelDetail(i: number): string {
  const acq = props.imageInfo?.acquisition?.channels
  if (!acq || acq.length !== props.channels.length) return ''
  const c = acq[i] ?? {}
  const waves = c.excitation_nm && c.emission_nm
    ? `${c.excitation_nm}/${c.emission_nm} nm`
    : c.emission_nm ? `em ${c.emission_nm} nm` : c.excitation_nm ? `ex ${c.excitation_nm} nm` : ''
  return [c.fluor, waves].filter(Boolean).join(' · ')
}

const infoRows = computed(() => {
  const info = props.imageInfo
  if (!info) return []
  const rows: Array<{ label: string; value: string; hint?: string }> = []
  const { x, y, z } = info.size
  const grouped = (n: number) => n.toLocaleString('en-US')

  // How it was imaged, first: what researchers ask about an image before its size
  const acq = info.acquisition
  const obj = acq?.objective
  if (obj && (obj.magnification || obj.numerical_aperture)) {
    rows.push({
      label: 'Objective',
      value: [obj.magnification ? `${obj.magnification}×` : '', obj.numerical_aperture ? `NA ${obj.numerical_aperture}` : '',
        obj.immersion && obj.immersion !== 'Air' ? obj.immersion : ''].filter(Boolean).join(' · '),
      hint: obj.model,
    })
  }
  if (acq?.imaging_mode) rows.push({ label: 'Imaging', value: acq.imaging_mode })

  if (x && y) rows.push({ label: 'Size', value: `${grouped(x)} × ${grouped(y)} px`, hint: 'Width × height at full resolution' })
  if (z && z > 1) rows.push({ label: 'Z slices', value: grouped(z) })

  const vs = info.voxelSize
  const sym = info.unit ? UNIT_SYMBOL[info.unit] ?? info.unit : ''
  if (vs?.x && vs?.y) {
    rows.push({
      label: 'Pixel size',
      value: num(vs.x) === num(vs.y) ? `${num(vs.x)} ${sym}` : `${num(vs.x)} × ${num(vs.y)} ${sym}`,
      hint: info.source?.voxel_size_um
        ? `Not in the file; set at conversion (${info.source.voxel_size_um.from})`
        : 'Physical width × height of one pixel',
    })
  }
  if (vs?.z && z && z > 1) rows.push({ label: 'Z step', value: `${num(vs.z)} ${sym}`, hint: 'Distance between slices' })
  if (info.voxelSizeMissing) {
    rows.push({
      label: 'Voxel size',
      value: 'Not in the file',
      hint: 'The source file records no physical size, so the extent and scale bar are left out',
    })
  }

  const perUnit = info.unit ? UNIT_METERS[info.unit] : undefined
  if (vs?.x && vs?.y && x && y && perUnit) {
    const dims = [x * vs.x, y * vs.y, ...(vs.z && z && z > 1 ? [z * vs.z] : [])].map(d => d * perUnit)
    // One unit for the whole extent, picked from the largest side
    const [, u] = length(Math.max(...dims))
    const scale = { µm: 1e-6, mm: 1e-3, cm: 1e-2 }[u as 'µm' | 'mm' | 'cm']
    rows.push({
      label: 'Extent',
      value: `${dims.map(d => num(d / scale)).join(' × ')} ${u}`,
      hint: z && z > 1 ? 'Physical width × height × depth' : 'Physical width × height',
    })
  }

  if (acq?.microscope) rows.push({ label: 'Microscope', value: acq.microscope })
  if (acq?.detector) rows.push({ label: 'Detector', value: acq.detector })

  // NIfTI header details
  const nii = info.nifti
  if (nii?.coordinate_space) rows.push({ label: 'Space', value: nii.coordinate_space, hint: 'Coordinate space in the NIfTI header' })
  if (nii?.orientation) {
    const { file, output } = nii.orientation
    rows.push({
      label: 'Orientation',
      value: file === output ? output : `${output} (file: ${file})`,
      hint: file === output ? undefined : `Reoriented from ${file} to ${output} when converted`,
    })
  }
  if (nii?.time) {
    const step = nii.time.step ? ` × ${nii.time.step.value} ${nii.time.step.unit}` : ''
    rows.push({
      label: 'Time points',
      value: `${nii.time.points}${step}`,
      hint: nii.time.output ? `Shown as the ${nii.time.output}` : undefined,
    })
  }
  if (nii?.intent) rows.push({ label: 'Intent', value: nii.intent })

  // Bit depth of the source when the converter stored a different type (NIfTI: float32)
  const srcType = info.source?.data_type
  if (srcType && srcType !== info.dataType) {
    rows.push({ label: 'Bit depth', value: bitDepth(srcType), hint: `${srcType} in the file; stored as ${info.dataType ?? 'another type'}` })
  } else if (info.dataType) {
    rows.push({ label: 'Bit depth', value: bitDepth(info.dataType), hint: info.dataType })
  }
  return rows
})
</script>

<style scoped>
.ortho-controls {
  /* Docked column on the right of the viewer; the parent is a flex row. */
  flex: 0 0 208px;
  width: 208px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #141414;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
  color: #e0e0e0;
  font-family: system-ui, sans-serif;
  font-size: 12px;
  box-sizing: border-box;
}

.ortho-controls--collapsed {
  flex-basis: 28px;
  width: 28px;
}

.ortho-controls__body {
  flex: 1;
  min-height: 0;
  /* A long channel list scrolls here, not the page */
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 4px 12px 12px;
}

.ortho-controls__section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ortho-controls__label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #888;
}

.ortho-controls__layout-buttons {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.ortho-controls__btn {
  padding: 4px 8px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 4px;
  color: #ccc;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s;
}

.ortho-controls__btn:hover {
  background: rgba(255, 255, 255, 0.2);
}

.ortho-controls__btn--active {
  background: rgba(100, 160, 255, 0.3);
  border-color: rgba(100, 160, 255, 0.5);
  color: #fff;
}

.ortho-controls__label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ortho-controls__reset {
  padding: 0 4px;
  background: none;
  border: none;
  color: #64a0ff;
  font-size: 10px;
  cursor: pointer;
}

.ortho-controls__reset:hover {
  color: #fff;
}

.ortho-controls__slider {
  width: 100%;
  margin: 0;
  accent-color: #64a0ff;
  cursor: pointer;
}

.ortho-controls__position {
  display: flex;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}

.ortho-controls__channels {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ortho-controls__channel {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  cursor: pointer;
}

.ortho-controls__channel input[type='checkbox'] {
  accent-color: #64a0ff;
  margin: 0;
}

.ortho-controls__swatch {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  flex-shrink: 0;
}

.ortho-controls__channel-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ortho-controls__channel-name,
.ortho-controls__channel-detail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ortho-controls__channel-detail {
  font-size: 10px;
  color: #888;
}

.ortho-controls__image-name {
  color: #ccc;
  overflow-wrap: anywhere;
  line-height: 1.35;
}

.ortho-controls__image-desc {
  color: #999;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.ortho-controls__info {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 8px;
  row-gap: 3px;
  margin: 0;
}

.ortho-controls__info dt {
  color: #888;
  white-space: nowrap;
}

.ortho-controls__info dd {
  margin: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.ortho-controls__toggle {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-shrink: 0;
  padding: 8px 10px;
  background: none;
  border: none;
  color: #aaa;
  font-size: 11px;
  cursor: pointer;
}

.ortho-controls__toggle:hover {
  color: #fff;
}

/* Collapsed: a thin strip with the toggle on top and the label running down it */
.ortho-controls--collapsed .ortho-controls__toggle {
  flex-direction: column;
  justify-content: flex-start;
  padding: 8px 0;
  width: 100%;
  height: 100%;
}

.ortho-controls--collapsed .ortho-controls__toggle-label {
  writing-mode: vertical-rl;
  letter-spacing: 0.5px;
}

.ortho-controls:not(.ortho-controls--collapsed) .ortho-controls__toggle-label {
  display: none;
}
</style>
