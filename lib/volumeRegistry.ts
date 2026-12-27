import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { get, put } from '@vercel/blob'

/**
 * Public gift addresses the Volume page is allowed to know about.
 *
 * The claim secret is never stored here. A private record only hides the gift
 * from the website. The transaction itself stays public on Solana.
 */
export type VolumeRecord = {
  gifts: string[]
  mint: string
  private: boolean
  signatures: string[]
  createdAt: number
}

const BLOB_PATH = 'volume/registry.json'
const LOCAL_PATH = join(process.cwd(), '.data', 'volume-registry.json')

function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
}

export async function readRegistry(): Promise<VolumeRecord[]> {
  if (blobConfigured()) {
    const result = await get(BLOB_PATH, { access: 'private', useCache: false })
    if (!result || result.statusCode !== 200 || !result.stream) return []
    const text = await new Response(result.stream).text()
    return parseRegistry(text)
  }

  try {
    return parseRegistry(await readFile(LOCAL_PATH, 'utf8'))
  } catch {
    return []
  }
}

export async function writeRegistry(records: VolumeRecord[]): Promise<void> {
  const body = JSON.stringify(records)
  if (blobConfigured()) {
    await put(BLOB_PATH, body, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    })
    return
  }

  await mkdir(dirname(LOCAL_PATH), { recursive: true })
  await writeFile(LOCAL_PATH, body)
}

function parseRegistry(text: string): VolumeRecord[] {
  try {
    const value = JSON.parse(text) as unknown
    if (!Array.isArray(value)) return []
    return value.filter(isRecord)
  } catch {
    return []
  }
}

function isRecord(value: unknown): value is VolumeRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as VolumeRecord
  return (
    Array.isArray(record.gifts) &&
    record.gifts.every((gift) => typeof gift === 'string') &&
    typeof record.mint === 'string' &&
    typeof record.private === 'boolean' &&
    Array.isArray(record.signatures) &&
    typeof record.createdAt === 'number'
  )
}
