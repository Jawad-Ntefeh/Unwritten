import { describe, expect, it } from 'vitest'
import { AiError } from '../types'
import {
  base64ToBytes,
  bytesToBase64,
  fromBase64,
  fromBinary,
  fromUrl,
  sniffImageType,
  toDataUrl,
} from './image'
import { fakeFetch, JPEG_BYTES, PNG_BASE64, pngBytes } from './test/helpers'

const meta = { provider: 'test', model: 'm' }
const WEBP = new Uint8Array([
  ...[0x52, 0x49, 0x46, 0x46],
  ...[0x40, 0, 0, 0],
  ...[0x57, 0x45, 0x42, 0x50],
  ...new Array<number>(60).fill(1),
])

const kindOf = async (p: Promise<unknown> | (() => unknown)) => {
  try {
    await (typeof p === 'function' ? p() : p)
  } catch (err) {
    return err instanceof AiError ? err.kind : 'not an AiError'
  }
  return 'no error'
}

describe('image normalisation', () => {
  it('knows png, jpeg and webp by their first bytes', () => {
    expect(sniffImageType(pngBytes())).toBe('image/png')
    expect(sniffImageType(JPEG_BYTES)).toBe('image/jpeg')
    expect(sniffImageType(WEBP)).toBe('image/webp')
    expect(sniffImageType(new TextEncoder().encode('<html>error</html>'))).toBeNull()
  })

  it('round-trips base64', () => {
    expect(bytesToBase64(base64ToBytes(PNG_BASE64))).toBe(PNG_BASE64)
  })

  it('gives the same result from base64, a data: URL, binary and a download', async () => {
    const fromB64 = fromBase64(PNG_BASE64, meta)
    const fromData = fromBase64(`data:image/png;base64,${PNG_BASE64}`, meta)
    const fromBin = await fromBinary(new Blob([pngBytes()]), meta)
    const { fetchFn } = fakeFetch({ bytes: pngBytes(), type: 'image/png' })
    const fromLink = await fromUrl('https://cdn.example/x.png', fetchFn, meta)
    const all = [fromB64, fromData, fromBin, fromLink]
    for (const img of all) {
      expect(img.blob).toBeInstanceOf(Blob)
      expect(img.blob.type).toBe('image/png')
      expect(img.mimeType).toBe('image/png')
      expect(img.bytes).toBe(pngBytes().length)
      expect(img).toMatchObject(meta)
      expect(await toDataUrl(img)).toBe(`data:image/png;base64,${PNG_BASE64}`)
    }
    expect(all.map((i) => i.source)).toEqual(['base64', 'base64', 'binary', 'url'])
  })

  it('trusts the bytes, not the label', async () => {
    const img = fromBase64(`data:image/jpeg;base64,${PNG_BASE64}`, meta)
    expect(img.mimeType).toBe('image/png')
    const webp = await fromBinary(WEBP.buffer, meta)
    expect(webp.mimeType).toBe('image/webp')
  })

  it('rejects anything that is not a picture', async () => {
    expect(await kindOf(() => fromBase64('not base64!!', meta))).toBe('bad-output')
    expect(await kindOf(() => fromBase64(btoa('<html>oops</html>'.repeat(5)), meta))).toBe(
      'bad-output',
    )
    expect(await kindOf(() => fromBase64(42, meta))).toBe('bad-output')
    expect(await kindOf(() => fromBase64('iVBORw0KGgo=', meta))).toBe('bad-output')
    const { fetchFn } = fakeFetch({ status: 404, json: {} })
    expect(await kindOf(fromUrl('https://cdn.example/gone.png', fetchFn, meta))).toBe('other')
    expect(await kindOf(fromUrl('http://insecure.example/x.png', fetchFn, meta))).toBe('bad-output')
  })
})
