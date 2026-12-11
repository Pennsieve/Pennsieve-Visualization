/**
 * useNiiSource — resolves a Pennsieve package to a NiiViewer-ready URL.
 *
 * This composable is meant to live in the consuming app (e.g. pennsieve-app),
 * not in the viz library. It's here as a reference implementation.
 *
 * Usage:
 *   const { url, zarrLevel, needsConversion, fileSizeMB, error, loading } =
 *     useNiiSource({ pkgId, apiUrl, api2Url, getToken })
 *
 * Then bind to NiiViewer:
 *   <NiiViewer v-if="url" :url="url" :zarr-level="zarrLevel" />
 *   <p v-else-if="needsConversion">Run conversion workflow ({{ fileSizeMB }}MB)</p>
 *
 * A zarr view asset is signed by pennsieve-api; the source file comes from
 * download-service (pennsieve-api no longer signs source files), with
 * purpose "view" so opening it isn't counted as a download.
 */
import { ref, onMounted, type Ref } from 'vue'

const MAX_DIRECT_LOAD_BYTES = 200 * 1024 * 1024 // 200 MB

interface NiiSourceOptions {
  pkgId: string
  /** pennsieve-api, e.g. https://api.pennsieve.io */
  apiUrl: string
  /** Services gateway with download-service, e.g. https://api2.pennsieve.io */
  api2Url: string
  /** Function that returns an auth token (or null for public data) */
  getToken: () => Promise<string | null>
}

interface NiiSourceResult {
  url: Ref<string>
  zarrLevel: Ref<number | undefined>
  needsConversion: Ref<boolean>
  fileSizeMB: Ref<number>
  error: Ref<string>
  loading: Ref<boolean>
}

export function useNiiSource(options: NiiSourceOptions): NiiSourceResult {
  const url = ref('')
  const zarrLevel = ref<number | undefined>(undefined)
  const needsConversion = ref(false)
  const fileSizeMB = ref(0)
  const error = ref('')
  const loading = ref(true)

  async function request(endpoint: string, init: RequestInit = {}) {
    const token = await options.getToken()
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    const r = await fetch(endpoint, { ...init, headers })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.json()
  }

  onMounted(async () => {
    try {
      // 1. Look for a zarr view asset first
      const assets = await request(
        `${options.apiUrl}/packages/${options.pkgId}/view`
      )
      const zarrAsset = assets.find((a: any) =>
        (a.content?.name ?? '').toLowerCase().includes('.zarr')
      )

      if (zarrAsset) {
        const fileData = await request(
          `${options.apiUrl}/packages/${options.pkgId}/files/${zarrAsset.content.id}`
        )
        url.value = fileData.url
        zarrLevel.value = 0
        return
      }

      // 2. No zarr — the source file, signed by download-service for the
      //    package's dataset
      const pkg = await request(`${options.apiUrl}/packages/${options.pkgId}`)
      const datasetId: string | undefined = pkg.content?.datasetNodeId
      if (!datasetId) {
        error.value = 'No viewable files found for this package.'
        return
      }

      const fileData = await request(
        `${options.api2Url}/downloads/files/url?dataset_id=${encodeURIComponent(datasetId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ packageId: options.pkgId, purpose: 'view' }),
        }
      )

      // 3. Too large to load in the browser: needs the zarr conversion
      const sizeBytes = Number(fileData.size || 0)
      if (sizeBytes > MAX_DIRECT_LOAD_BYTES) {
        needsConversion.value = true
        fileSizeMB.value = Math.round(sizeBytes / (1024 * 1024))
        return
      }

      url.value = fileData.url
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to resolve NIfTI source.'
    } finally {
      loading.value = false
    }
  })

  return { url, zarrLevel, needsConversion, fileSizeMB, error, loading }
}
