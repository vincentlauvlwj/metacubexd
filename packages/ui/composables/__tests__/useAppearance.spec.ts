import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { useConfigStore } from '~/stores/config'
import { useAppearance } from '../useAppearance'

it('keeps the selected UI font when toggling Twemoji', () => {
  setActivePinia(createPinia())
  vi.stubGlobal('useConfigStore', useConfigStore)
  const config = useConfigStore()
  const { rootFontFamily } = useAppearance()

  config.enableTwemoji = true
  expect(rootFontFamily.value).toBe('')

  config.fontFamily = "'Fira Sans'"
  expect(rootFontFamily.value).toMatch(/^'Twemoji Mozilla', 'Fira Sans', /)

  config.enableTwemoji = false
  expect(rootFontFamily.value).toMatch(/^'Fira Sans', /)
  expect(rootFontFamily.value).not.toContain('Twemoji')
})
