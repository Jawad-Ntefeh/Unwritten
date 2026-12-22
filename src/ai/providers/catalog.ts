/** Model suggestions shown in the settings (any model id can be typed). */

export const CLOUDFLARE_IMAGE_MODELS = [
  '@cf/black-forest-labs/flux-1-schnell',
  '@cf/black-forest-labs/flux-2-klein-4b',
  '@cf/black-forest-labs/flux-2-dev',
  '@cf/leonardo/lucid-origin',
  '@cf/leonardo/phoenix-1.0',
] as const

export const CLOUDFLARE_TEXT_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/openai/gpt-oss-120b',
  '@cf/meta/llama-3.1-8b-instruct',
] as const
